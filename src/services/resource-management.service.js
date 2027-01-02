const { randomUUID } = require("node:crypto");
const { ApiError, invalid } = require("../middleware/academic-validation");
const { checkFields, checkId, statuses } = require("../middleware/resource-validation");

const transitions = {
  "submit-review": ["Draft", "In review"],
  "return-to-draft": ["In review", "Draft"],
  publish: ["In review", "Published"],
  archive: ["Published", "Archived"],
};
function requireRecord(item) {
  if (!item) throw new ApiError(404, "RESOURCE_NOT_FOUND", "Resource not found.");
  return item;
}
function conflict() { throw new ApiError(409, "INVALID_STATE", "Action unavailable in this state. Refresh the resource."); }

function createManagementService(store, validate, catalog, storage) {
  async function list({ page = 1, limit = 20, q = "", sort = "-updatedAt", ...filters }) {
    if (filters.status && !statuses.includes(filters.status)) invalid("Invalid status.");
    if (filters.type && !(await catalog.types()).some(t => t.id === filters.type)) invalid("Invalid resource type.");
    if (filters.board && !(await catalog.profiles()).some(p => p.board === filters.board)) invalid("Invalid board.");
    if (filters.subject) {
      const profiles = await catalog.profiles();
      if (!(await catalog.subjects(profiles.map(p => p.id), filters.subject)).length) invalid("Invalid subject.");
    }
    const snapshot = await store.snapshot();
    const rows = await Promise.all([...snapshot.values()].map(validate));
    const totals = Object.fromEntries(statuses.map(status => [status, rows.filter(r => r.status === status).length]));
    const matches = rows.filter(row => Object.entries(filters).every(([key, value]) =>
      key === "subject" ? row.subjectId === value || row.subjectId.split("/").at(-1) === value : row[key] === value)
      && [row.title, row.description, row.topic, row.subject, row.chapter, row.category, row.board]
        .join(" ").toLowerCase().includes(q.toLowerCase()));
    const key = sort.replace(/^-/, "");
    const direction = sort.startsWith("-") ? -1 : 1;
    matches.sort((a, b) => direction * a[key].localeCompare(b[key], "en") || a.id.localeCompare(b.id));
    return { data: matches.slice((page - 1) * limit, page * limit), totals,
      pagination: { page, limit, total: matches.length, totalPages: Math.ceil(matches.length / limit) } };
  }

  async function get(id) {
    checkId(id);
    return validate(requireRecord((await store.snapshot()).get(id)));
  }

  async function write(id, body, action) {
    if (id) checkId(id);
    checkFields(body, action ? [] : undefined, !action);
    const saved = await store.transact(id, async previous => {
      const now = new Date().toISOString();
      const prior = id ? requireRecord(previous) : { id: randomUUID(), status: "Draft", createdAt: now,
        publishedAt: null, documentUrl: null, topic: "", difficulty: null, access: "Free" };
      const next = { ...prior, ...body, updatedAt: now };
      if (action) {
        const [from, to] = transitions[action];
        if (prior.status !== from) conflict();
        next.status = to;
        if (to === "Published") next.publishedAt = now;
      } else {
        if (["Archived", "In review"].includes(prior.status)) conflict();
        if (prior.status === "Published" && ["profileId", "subjectId", "chapterId", "type"].some(k => next[k] !== prior[k])) {
          throw new ApiError(409, "FIXED_PATH", "Published placement and category are fixed to preserve links.");
        }
        for (const key of ["title", "description", "topic"]) if (typeof next[key] === "string") next[key] = next[key].trim();
      }
      await validate(next);
      if (action === "publish") await storage.confirm(next);
      return next;
    });
    return validate(saved);
  }
  return { get, list, write };
}

module.exports = { createManagementService, transitions };
