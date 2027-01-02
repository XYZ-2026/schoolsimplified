const { ApiError, invalid } = require("../middleware/academic-validation");
const { approvedSource } = require("../../public/js/pdf-source.mjs");

const distinct = values => [...new Set(values.filter(Boolean))];
const options = values => distinct(values).map(name => ({ id: name.toLowerCase(), name }));

function createCatalogService(repo) {
  async function boards() {
    const profiles = await repo.profiles();
    return distinct(profiles.map(p => p.key)).map(id => {
      const group = profiles.filter(p => p.key === id);
      return { id, name: group[0].board, state: group[0].state, profiles: group };
    });
  }

  async function classes(boardId) {
    const profiles = (await repo.profiles()).filter(p => p.key === boardId);
    if (!profiles.length) throw new ApiError(404, "BOARD_NOT_FOUND", "Education board not found.");
    return distinct(profiles.map(p => p.grade)).map(id => ({ id, slug: "class-" + id, name: "Class " + id }));
  }

  async function context({ board, class: grade, stream, medium }) {
    const selected = (await repo.profiles()).filter(p =>
      (!board || p.key === board) && (!grade || p.grade === grade) &&
      (!stream || p.stream === stream) && (!medium || p.medium.toLowerCase() === medium));
    if (!selected.length) invalid("Unknown or incompatible board, class, stream or medium.");
    const byId = new Map(selected.map(p => [p.id, p]));
    return { selected, ids: [...byId.keys()], profile: id => byId.get(id) };
  }

  async function streams(filters) {
    const { selected } = await context(filters);
    return distinct(selected.map(p => p.stream)).map(id => ({ id, name: selected.find(p => p.stream === id).track }));
  }

  async function mediums(filters) {
    return options((await context(filters)).selected.map(p => p.medium));
  }

  async function subjects(filters) {
    const { ids, profile } = await context(filters);
    const rows = await repo.subjects(ids);
    return rows.map(row => ({ ...row, profile: profile(row.profileId) }));
  }

  async function chapters(filters, id) {
    const { ids, profile } = await context(filters);
    const rows = await repo.chapters(ids, filters.subject, id);
    if (id && !rows.length) throw new ApiError(404, "CHAPTER_NOT_FOUND", "Chapter not found for this selection.");
    if (!rows.length) invalid("Subject does not belong to this academic selection.");
    if (distinct(rows.map(r => r.subjectId)).length > 1 || (id && rows.length > 1)) {
      invalid("Ambiguous selection. Specify the complete academic profile or use the full identifier.");
    }
    const types = await repo.types();
    const results = [...rows].sort((a, b) => a.number - b.number).map(row => ({
      ...row, profile: profile(row.profileId), categories: types.filter(t => row.categoryIds.includes(t.id)),
    }));
    return id ? results[0] : results;
  }

  function publicResource(item, profile, summary) {
    if (!item?.published) throw new ApiError(404, "RESOURCE_NOT_FOUND", "The requested resource was not found.");
    const documentUrl = approvedSource(item);
    const record = {
      id: item.id, chapterId: item.chapterId, title: item.title, profileId: item.profileId,
      subject: item.subject, chapter: item.chapter,
      kind: item.kind, type: item.type, difficulty: item.difficulty, format: item.format,
      published: true, documentUrl, access: item.access,
      documentName: documentUrl ? item.document?.filename : undefined,
    };
    if (summary) return record;
    return {
      ...record, path: item.id, chapterPath: item.chapterId, documentAvailable: Boolean(documentUrl),
      profile, subjectId: item.subjectId,
      topicId: item.topicId, topic: item.topic, academicYear: item.academicYear, description: item.description,
      createdAt: item.createdAt, updatedAt: item.updatedAt, publishedAt: item.publishedAt,
    };
  }

  async function resource(id) {
    const item = await repo.resource(id);
    const profile = item && (await repo.profiles()).find(p => p.id === item.profileId);
    return publicResource(item, profile, false);
  }

  async function selection(filters) {
    const scope = await context(filters);
    const { subject, chapter, type } = filters;
    if (type && !(await repo.types()).some(t => t.id === type)) invalid("Unknown resource type.");
    if ((subject || chapter) && !(await repo.chapters(scope.ids, subject, chapter)).length) {
      invalid("Subject or chapter does not belong to this academic selection.");
    }
    return scope;
  }

  async function resources(filters) {
    const { ids, profile } = await selection(filters);
    const { subject, chapter, type, difficulty, academicYear, page = 1, limit = 20, sort = "default" } = filters;
    const { items, total } = await repo.resources({
      profileIds: ids, subject, chapter, type, difficulty, academicYear, sort, offset: (page - 1) * limit, limit,
    });
    return {
      data: items.map(item => publicResource(item, profile(item.profileId), filters.view === "summary")),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  return { boards, classes, streams, mediums, subjects, chapters, resource, resources, selection, publicResource,
    types: () => repo.types(), hasRoute: path => repo.hasRoute(path) };
}

module.exports = { createCatalogService };
