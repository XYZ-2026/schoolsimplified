import { mkdir, lstat, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import validation from "../middleware/academic-validation.js";

const unavailable = () => new validation.ApiError(503, "STORAGE_UNAVAILABLE",
  "Resource storage is unavailable. Check the local data file and restart.");

// One process owns the directory. Transactions include the read and state checks.
export function createResourceStore(directory, validateStored) {
  const file = join(directory, "resources.json");
  let rows, revision = 0;
  async function load() {
    try {
      await mkdir(directory, { recursive: true });
      if (!(await lstat(directory)).isDirectory()) throw unavailable();
      let info;
      try { info = await lstat(file); }
      catch (error) {
        if (error.code !== "ENOENT") throw error;
        rows = new Map();
        return;
      }
      if (!info.isFile()) throw unavailable();
      const payload = JSON.parse(await readFile(file, "utf8"));
      if (payload?.version !== 1 || !Array.isArray(payload.resources)) throw unavailable();
      const restored = new Map();
      for (const item of payload.resources) {
        await validateStored(item);
        if (restored.has(item.id)) throw unavailable();
        restored.set(item.id, item);
      }
      rows = restored;
    } catch {
      // Never replace unreadable or invalid data with an empty store.
      console.error("Development resource storage unavailable. Check resources.json before restarting.");
    }
  }
  const ready = load();
  let queue = ready;
  async function snapshot() {
    await ready;
    if (!rows) throw unavailable();
    return rows;
  }
  function transact(id, change) {
    const task = queue.then(async () => {
      const previous = await snapshot();
      const next = new Map(previous);
      const item = await change(previous.get(id));
      next.set(item.id, item);
      const temp = join(directory, randomUUID() + ".tmp");
      try {
        await writeFile(temp, JSON.stringify({ version: 1, resources: [...next.values()] }, null, 2),
          { flag: "wx", flush: true, mode: 0o600 });
        await rename(temp, file);
      } catch {
        await unlink(temp).catch(() => {});
        throw unavailable();
      }
      rows = next;
      if (item.status === "Published" || previous.get(id)?.status === "Published") revision++;
      return item;
    });
    queue = task.catch(() => {});
    return task;
  }
  return { snapshot, transact, get revision() { return revision; } };
}
