const { ApiError } = require("./academic-validation");
const { samplePDF } = require("../../public/js/pdf-source.mjs");

const { safeName } = require("./upload-validation");
const statuses = ["Draft", "In review", "Published", "Archived"];
const fields = ["title", "description", "profileId", "subjectId", "chapterId", "topic",
  "type", "difficulty", "year", "access", "documentUrl"];
const system = ["id", "status", "createdAt", "updatedAt", "publishedAt", "document", "documentVersion"];

function reject(message) { throw new ApiError(400, "INVALID_RESOURCE", message); }
function checkId(id) {
  if (typeof id !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)) reject("Invalid resource ID.");
}
function checkFields(body, allowed = fields, required = true) {
  if (!body || typeof body !== "object" || Array.isArray(body)
    || (required && !Object.keys(body).length) || Object.keys(body).some(key => !allowed.includes(key))) {
    reject("Expected a JSON object containing only permitted fields.");
  }
}

function documentMetadata(item, pdf) {
  const doc = item.document;
  if (item.documentVersion !== undefined && (!Number.isSafeInteger(item.documentVersion) || item.documentVersion < 1)) {
    reject("Invalid document version.");
  }
  if (doc === undefined) return;
  checkFields(doc, ["id", "storageId", "resourceId", "filename", "size", "mimeType", "pages", "sha256", "uploadedAt", "version"]);
  checkId(doc.id);
  checkId(doc.storageId);
  if (!pdf || item.documentUrl !== null || doc.resourceId !== item.id || !item.documentVersion ||
      doc.version !== item.documentVersion || doc.mimeType !== "application/pdf" ||
      !Number.isSafeInteger(doc.size) || doc.size < 1 || !Number.isSafeInteger(doc.pages) || doc.pages < 1 ||
      typeof doc.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(doc.sha256) ||
      typeof doc.uploadedAt !== "string" || !Number.isFinite(Date.parse(doc.uploadedAt)) ||
      safeName(doc.filename) !== doc.filename) reject("Invalid document metadata.");
  const { storageId, ...metadata } = doc;
  return metadata;
}

function createValidator(catalog) {
  // Resolve labels from the existing curriculum, including chapters with no published resources.
  const curriculum = Promise.all([catalog.profiles(), catalog.types()]).then(async ([profiles, types]) => {
    const ids = profiles.map(p => p.id);
    const map = list => new Map(list.map(entry => [entry.id, entry]));
    return { profiles: map(profiles), types: map(types), subjects: map(await catalog.subjects(ids)),
      chapters: map(await catalog.chapters(ids)) };
  });

  async function validate(item) {
    checkFields(item, [...fields, ...system]);
    checkId(item.id);
    for (const [key, max] of [["title", 120], ["description", 1000], ["topic", 120]]) {
      const value = item[key];
      if (typeof value !== "string" || value.length > max || (key !== "topic" && !value.trim())
        || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)
        || (key !== "description" && /[\r\n\t]/.test(value))) reject("Invalid " + key + ".");
    }
    if (!["Free", "Paid"].includes(item.access)) reject("Invalid access type.");
    if (![null, "Easy", "Intermediate", "Advanced"].includes(item.difficulty)) reject("Invalid difficulty.");
    if (!Number.isInteger(item.year) || item.year < 1000 || item.year > 9999) reject("Invalid syllabus year.");
    const { profiles, types, subjects, chapters } = await curriculum;
    const profile = profiles.get(item.profileId);
    const subject = subjects.get(item.subjectId);
    const chapter = chapters.get(item.chapterId);
    const type = types.get(item.type);
    if (!profile || !subject || !chapter || subject.profileId !== profile.id || chapter.subjectId !== subject.id) {
      reject("Select a valid academic profile, subject and chapter.");
    }
    if (!type || (item.type === "ncert" && profile.key !== "cbse")) reject("Invalid resource type for this board.");
    const pdf = item.type !== "textbooks";
    if (item.documentUrl !== null && (!pdf || item.documentUrl !== samplePDF)) reject("Only the approved sample PDF is supported.");
    const document = documentMetadata(item, pdf);
    const released = ["Published", "Archived"].includes(item.status);
    if (released && pdf && !item.documentUrl && !document) reject("Attach an approved PDF before publishing.");
    if (!statuses.includes(item.status)) reject("Invalid publication status.");
    const timestamps = [item.createdAt, item.updatedAt];
    if (released) timestamps.push(item.publishedAt);
    for (const date of timestamps) {
      if (typeof date !== "string" || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString() !== date) {
        reject("Invalid timestamp.");
      }
    }
    if ((!released && item.publishedAt !== null) || item.updatedAt < item.createdAt
      || (released && (item.publishedAt < item.createdAt || item.publishedAt > item.updatedAt))) reject("Invalid timeline.");
    return { ...item, document, board: profile.board, grade: profile.grade, medium: profile.medium, track: profile.track || "",
      stream: profile.stream, subject: subject.name, chapter: chapter.name, category: type.name,
      format: pdf ? "PDF" : "Link", path: chapter.id + "/" + item.type + "/" + item.id,
      academicYear: item.year + "-" + String(item.year + 1).slice(-2) };
  }
  return validate;
}
module.exports = { checkFields, checkId, createValidator, statuses };
