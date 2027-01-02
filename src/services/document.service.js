const { randomUUID } = require("node:crypto");
const { ApiError } = require("../middleware/academic-validation");
const { checkId } = require("../middleware/resource-validation");
const { missing } = require("./document-storage.service");

function editable(item) {
  if (!item) throw missing();
  if (item.status !== "Draft" || item.type === "textbooks") {
    throw new ApiError(409, "DOCUMENT_LOCKED", "Only draft PDF resources can change documents.");
  }
}

function createDocumentService(store, storage, resolve) {
  async function find(id, publicRead = false) {
    const key = publicRead ? id.split("/").at(-1) : id;
    if (publicRead && !/^[a-f0-9-]{36}$/.test(key)) throw missing();
    checkId(key);
    const item = (await store.snapshot()).get(key);
    if (!item || (publicRead && (item.status !== "Published" || item.access !== "Free"))) throw missing();
    if (key !== id && (await resolve(item)).path !== id) throw missing();
    return item;
  }

  async function attach(id, receive, cancelled) {
    editable(await find(id));
    const stage = await storage.stage();
    let old, committed;
    try {
      const file = await receive(stage);
      const { pages, sha256 } = await stage.inspect();
      const saved = await store.transact(id, async item => {
        editable(item);
        if (cancelled()) throw new ApiError(400, "CANCELLED", "Upload cancelled.");
        const uploadedAt = new Date().toISOString();
        const version = (item.documentVersion || 0) + 1;
        const document = { id: randomUUID(), storageId: randomUUID(), resourceId: id,
          filename: file.originalname, size: file.size, mimeType: "application/pdf", pages, sha256, uploadedAt, version };
        const next = { ...item, document, documentVersion: version, documentUrl: null, updatedAt: uploadedAt };
        await resolve(next);
        old = item.document;
        await stage.commit(document.storageId);
        committed = document;
        return next;
      });
      committed = null;
      if (old) await storage.discard(old);
      return (await resolve(saved)).document;
    } catch (error) {
      if (committed) await storage.discard(committed);
      throw error;
    } finally {
      await stage.discard();
    }
  }

  async function detach(id) {
    checkId(id);
    let old;
    await store.transact(id, item => {
      editable(item);
      if (!item.document && !item.documentUrl) throw missing();
      old = item.document;
      const next = { ...item, documentUrl: null, updatedAt: new Date().toISOString() };
      delete next.document;
      return next;
    });
    if (old) await storage.discard(old);
  }

  async function metadata(id) {
    const item = await find(id);
    if (!item.document) throw missing();
    return (await resolve(item)).document;
  }
  async function open(id, publicRead) {
    const item = await find(id, publicRead);
    if (!item.document && !item.documentUrl) throw missing();
    const stream = await storage.open(item.document);
    // Access or attachment may have changed during the integrity check.
    try {
      const current = await find(id, publicRead);
      if (current.document?.id !== item.document?.id || current.documentUrl !== item.documentUrl) throw missing();
      return { ...stream, filename: item.document?.filename || "sample.pdf" };
    } catch (error) {
      await stream.handle.close();
      throw error;
    }
  }
  return { attach, detach, metadata, open };
}

module.exports = { createDocumentService };
