const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");
const { Worker } = require("node:worker_threads");
const { ApiError } = require("../middleware/academic-validation");
const { checkId } = require("../middleware/resource-validation");

const invalid = () => new ApiError(400, "INVALID_PDF",
  "Choose a valid, unencrypted PDF without scripts, XFA or attachments.");
const missing = () => new ApiError(404, "DOCUMENT_NOT_FOUND", "Document unavailable.");

function inspect(file) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, "../utils/pdf-check.mjs"), {
      workerData: file, resourceLimits: { maxOldGenerationSizeMb: 256 },
    });
    const timer = setTimeout(() => {
      worker.terminate();
      reject(invalid());
    }, 30000);
    let result;
    worker.once("message", value => { result = value; });
    worker.once("error", () => reject(new ApiError(503, "PARSER_UNAVAILABLE", "Unable to validate this PDF.")));
    worker.once("exit", code => {
      clearTimeout(timer);
      if (code === 0 && result) resolve(result);
      else reject(invalid());
    });
  });
}

async function ensure(directory) {
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  if (!(await fs.lstat(directory)).isDirectory()) throw new Error("Unsafe storage directory");
}

function createDocumentStorage(directory) {
  const temporary = path.join(directory, "temporary");
  const uploads = path.join(directory, "uploads");
  const sample = path.join(__dirname, "../../public/assets/sample.pdf");
  function location(storageId) {
    checkId(storageId);
    return path.join(uploads, storageId + ".pdf");
  }
  async function remove(file) {
    try { await fs.unlink(file); }
    catch (error) {
      if (error.code !== "ENOENT") console.error("Document cleanup failed. Check local storage.");
    }
  }
  async function stage() {
    await ensure(directory);
    await Promise.all([ensure(temporary), ensure(uploads)]);
    const name = randomUUID() + ".part";
    const file = path.join(temporary, name);
    return { directory: temporary, name, inspect: () => inspect(file),
      commit: storageId => fs.rename(file, location(storageId)), discard: () => remove(file) };
  }

  async function open(document) {
    let handle;
    try {
      if (document && !(await fs.lstat(uploads)).isDirectory()) throw missing();
      const file = document ? location(document.storageId) : sample;
      const info = await fs.lstat(file);
      if (!info.isFile() || info.nlink !== 1 || !info.size) throw missing();
      handle = await fs.open(file, "r");
      const stat = await handle.stat();
      if (info.ino !== stat.ino || info.dev !== stat.dev || !stat.isFile()) throw missing();
      if (document) {
        if (stat.size !== document.size) throw missing();
        const hash = createHash("sha256");
        for await (const chunk of handle.createReadStream({ autoClose: false })) hash.update(chunk);
        if (hash.digest("hex") !== document.sha256) throw missing();
      }
      return { handle, size: stat.size };
    } catch {
      await handle?.close();
      throw missing();
    }
  }
  async function confirm(item) {
    if (item.type === "textbooks") return;
    try {
      const { handle } = await open(item.document);
      await handle.close();
    } catch {
      throw new ApiError(409, "DOCUMENT_UNAVAILABLE", "The PDF is missing or damaged. Return to draft and replace it.");
    }
  }
  return { stage, open, confirm, discard: document => remove(location(document.storageId)) };
}

module.exports = { createDocumentStorage, missing };
