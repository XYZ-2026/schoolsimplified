import { academicAPI as api } from "./services/academic-api.mjs";

// Compatibility view for the existing UI. Only the server defines academic records.
export const profiles = [];
export const categories = Object.create(null);
export let defaultProfile;
const byProfile = new Map();
const byResource = new Map();

export async function loadCatalog() {
  if (profiles.length) return;
  const [boards, types] = await Promise.all([api.boards(), api.types()]);
  for (const board of boards) {
    for (const profile of board.profiles) {
      profiles.push(profile);
      byProfile.set(profile.id, profile);
    }
  }
  for (const type of types) categories[type.id] = type.name;
  defaultProfile = profiles.find(profile => profile.default) || profiles[0];
}

function filters(profile) {
  return { board: profile.key, class: profile.grade, medium: profile.medium,
    ...(profile.stream ? { stream: profile.stream } : {}) };
}

function asResource(item) {
  const resource = { ...item, profile: byProfile.get(item.profileId) };
  byResource.set(item.id, resource);
  return resource;
}

export function cachedResource(path) {
  return byResource.get(path);
}

export async function loadSaved(paths) {
  const pending = [...new Set(paths)].filter(id => !byResource.has(id));
  for (let i = 0; i < pending.length; i += 6) {
    await Promise.all(pending.slice(i, i + 6).map(async id => {
      try {
        asResource(await api.resource(id));
      } catch (error) {
        if (![400, 404].includes(error.status)) throw error;
      }
    }));
  }
}

export async function loadProfile(profile, withItems = false) {
  const query = filters(profile);
  const [subjects, items] = await Promise.all([
    api.subjects(query), withItems ? api.summaries(query) : [],
  ]);
  profile.subjects = subjects.map(subject => ({ ...subject, path: subject.id }));
  if (withItems) profile.items = items.map(asResource);
}

export async function loadPage(path, selected) {
  if (["/", "/index.html", "/subjects"].includes(path)) {
    const page = path === "/subjects" ? "subjects" : "home";
    await loadProfile(selected, page === "home");
    return { page, profile: selected };
  }
  if (["/bookmarks", "/recent"].includes(path)) return { page: path.slice(1) };

  // Prefer the longest match because medium-specific paths extend the English default.
  const profile = profiles.filter(p => path === p.path || path.startsWith(p.path + "/"))
    .sort((a, b) => b.path.length - a.path.length)[0];
  if (!profile) throw new Error("Unknown profile");
  if (path === profile.path) {
    await loadProfile(profile);
    return { page: "subjects", profile };
  }
  const parts = path.slice(profile.path.length + 1).split("/");
  if (parts.length >= 4) {
    const viewer = parts.length === 5 && parts.at(-1) === "preview";
    const resource = asResource(await api.resource(viewer ? path.slice(0, -8) : path));
    return { page: viewer ? "viewer" : "detail", resource, profile,
      subject: { name: resource.subject, path: resource.subjectId },
      chapter: { name: resource.chapter, path: resource.chapterId } };
  }

  const [subjectSlug, chapterSlug, kind] = parts;
  const subjectId = profile.path + "/" + subjectSlug;
  if (!chapterSlug) {
    const [subjects, chapters] = await Promise.all([
      api.subjects(filters(profile)), api.chapters({ subject: subjectId }),
    ]);
    const subject = subjects.find(s => s.id === subjectId);
    return { page: "subject", profile,
      subject: { ...subject, path: subjectId, chapters: chapters.map(c => ({ ...c, path: c.id })) } };
  }
  const chapterId = subjectId + "/" + chapterSlug;
  const [chapter, items] = await Promise.all([api.chapter(chapterId), api.summaries({ chapter: chapterId })]);
  return { page: kind ? "category" : "chapter", profile, kind,
    subject: { name: items[0]?.subject || subjectSlug, path: subjectId },
    chapter: { ...chapter, path: chapter.id, items: items.map(asResource) } };
}

// The editor keeps only the placement options, grouped by curriculum identifiers.
export async function loadEditorOptions(withChapters) {
  const [subjects, items] = await Promise.all([api.subjects(), withChapters ? api.summaries() : []]);
  for (const profile of profiles) {
    profile.subjects = subjects.filter(s => s.profileId === profile.id).map(subject => {
      const chapters = new Map();
      for (const item of items) {
        if (item.profileId === profile.id && item.subject === subject.name) {
          chapters.set(item.chapterId, { id: item.chapterId, name: item.chapter });
        }
      }
      return { ...subject, chapters: [...chapters.values()] };
    });
  }
}
