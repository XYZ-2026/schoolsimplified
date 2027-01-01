import { mkdir, lstat, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import validation from "../middleware/academic-validation.js";

const unavailable = () => new validation.ApiError(503, "PROFILE_STORAGE_UNAVAILABLE", "Student profile storage is unavailable.");
const key = (project, uid) => JSON.stringify([project, uid]);

// One server process owns this development directory.
export function createStudentProfileRepository(directory, validateStored) {
  const file = join(directory, "student-profiles.json");
  let rows;
  const ready = (async () => {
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
      if (payload?.version !== 1 || !Array.isArray(payload.profiles)) throw unavailable();
      const restored = new Map();
      for (const record of payload.profiles) {
        await validateStored(record);
        const id = key(record.projectId, record.uid);
        if (restored.has(id)) throw unavailable();
        restored.set(id, record);
      }
      rows = restored;
    } catch {
      console.error("Student profile storage unavailable. Preserve the file and restore a valid backup.");
    }
  })();
  let queue = ready;
  async function snapshot() {
    await ready;
    if (!rows) throw unavailable();
    return rows;
  }
  async function get(project, uid) {
    return (await snapshot()).get(key(project, uid)) || null;
  }
  function transact(project, uid, update) {
    const task = queue.then(async () => {
      const current = await snapshot();
      const id = key(project, uid);
      const next = new Map(current);
      const record = await update(current.get(id));
      next.set(id, record);
      const temp = join(directory, randomUUID() + ".tmp");
      try {
        await writeFile(temp, JSON.stringify({ version: 1, profiles: [...next.values()] }, null, 2),
          { flag: "wx", flush: true, mode: 0o600 });
        await rename(temp, file);
      } catch {
        await unlink(temp).catch(() => {});
        throw unavailable();
      }
      rows = next;
      return record;
    });
    queue = task.catch(() => {});
    return task;
  }
  return { get, transact };
}
