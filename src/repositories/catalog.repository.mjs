// Local adapter. Flatten the seed graph once so HTTP responses never contain back references.
import { profiles as seed, resources, drafts, routes, categories, defaultProfile } from "../data/catalog.mjs";

const profiles = seed.map(({ subjects, items, ...profile }) => ({
  ...profile, id: profile.path, default: profile.path === defaultProfile.path,
}));
const types = Object.entries(categories).map(([id, name]) => ({ id, name }));
const slug = path => path.split("/").at(-1);
const subjects = [];
const chapters = [];
for (const profile of seed) {
  for (const subject of profile.subjects) {
    subjects.push({
      id: subject.path, profileId: profile.path, slug: slug(subject.path), name: subject.name,
      art: subject.art, chapterCount: subject.chapters.length, resourceCount: subject.items.length,
    });
    for (const chapter of subject.chapters) {
      chapters.push({
        id: chapter.path, profileId: profile.path, subjectId: subject.path, slug: slug(chapter.path),
        name: chapter.name, number: chapter.number, resourceCount: chapter.items.length, topics: [],
        categoryIds: [...new Set(chapter.items.map(item => item.kind))],
      });
    }
  }
}

function flatten(item) {
  return {
    id: item.path, title: item.title, profileId: item.profile.path,
    subjectId: item.chapterPath.slice(0, item.chapterPath.lastIndexOf("/")), subject: item.subject,
    chapterId: item.chapterPath, chapter: item.chapter, kind: item.kind, type: item.type,
    difficulty: item.difficulty ?? null, format: item.format, documentUrl: item.documentUrl,
    published: item.published, archived: item.archived, status: item.status,
    academicYear: item.profile.academicYear, topicId: item.topicId ?? null, topic: item.topic,
    description: `Sample ${item.type.toLowerCase()} for ${item.chapter} in ${item.subject}.`,
    createdAt: null, updatedAt: null, publishedAt: null,
  };
}

const records = new Map([...resources, ...drafts].map(item => [item.path, flatten(item)]));
const published = [...records.values()].filter(item => item.published && !item.archived);

function matches(rows, profileIds, subject, chapter) {
  const allowed = new Set(profileIds);
  return rows.filter(row => allowed.has(row.profileId)
    && (!subject || matchesId(row.subjectId || row.id, subject))
    && (!chapter || matchesId(row.chapterId || row.id, chapter)));
}
function matchesId(id, value) {
  return value === id || value === slug(id);
}

// Rebuild a derived view only when the committed public set changes.
function project(items) {
  const extra = new Map();
  const paths = new Set();
  const counts = new Map();
  const kinds = new Map();
  for (const item of items) {
    const category = item.chapterId + "/" + item.type;
    paths.add(category);
    paths.add(item.path);
    if (item.format === "PDF" && item.access === "Free") paths.add(item.path + "/preview");
    for (const id of [item.subjectId, item.chapterId]) counts.set(id, (counts.get(id) || 0) + 1);
    if (!kinds.has(item.chapterId)) kinds.set(item.chapterId, new Set());
    kinds.get(item.chapterId).add(item.type);
    const documentUrl = item.document ? "/api/v1/resources/" + item.id + "/document" : item.documentUrl;
    extra.set(item.path, { ...item, documentUrl, id: item.path, kind: item.type, type: item.category,
      topicId: null, published: true, archived: false, status: "published" });
  }
  function update(row) {
    if (!counts.has(row.id)) return row;
    const result = { ...row, resourceCount: row.resourceCount + counts.get(row.id) };
    if (row.categoryIds) result.categoryIds = [...new Set([...row.categoryIds, ...kinds.get(row.id)])];
    return result;
  }
  return { extra, paths, items: published.concat([...extra.values()]),
    subjects: subjects.map(update), chapters: chapters.map(update) };
}

export function createCatalogRepository(store, resolve) {
  const original = project([]);
  let revision, pending;
  function view() {
    if (!store) return original;
    if (revision !== store.revision) {
      revision = store.revision;
      pending = store.snapshot().then(rows => Promise.all([...rows.values()]
        .filter(item => item.status === "Published").map(resolve))).then(project)
        .catch(error => {
          if (error.code === "STORAGE_UNAVAILABLE") return original;
          throw error;
        });
    }
    return pending;
  }
  return {
    get revision() { return store?.revision; },
    async searchRecords() { return (await view()).items; },
    async profiles() { return profiles; },
    async types() { return types; },
    async hasRoute(path) { return routes.has(path) || (await view()).paths.has(path); },
    async subjects(profileIds, subject) { return matches((await view()).subjects, profileIds, subject); },
    async chapters(profileIds, subject, chapter) { return matches((await view()).chapters, profileIds, subject, chapter); },
    async resource(id) {
      const item = records.get(id) || (await view()).extra.get(id);
      return item?.published ? item : null;
    },
    async resources({ profileIds, subject, chapter, type, difficulty, academicYear, sort, offset, limit }) {
      const result = matches((await view()).items, profileIds, subject, chapter).filter(item =>
        (!type || item.kind === type) && (!difficulty || item.difficulty === difficulty)
        && (!academicYear || item.academicYear === academicYear));
      if (sort !== "default") {
        const key = sort.replace(/^-/, "");
        const direction = sort.startsWith("-") ? -1 : 1;
        result.sort((a, b) => direction * a[key].localeCompare(b[key], "en") || a.id.localeCompare(b.id, "en"));
      }
      return { items: result.slice(offset, offset + limit), total: result.length };
    },
  };
}
export const repository = createCatalogRepository();
