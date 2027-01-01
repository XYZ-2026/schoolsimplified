function normalize(text = "") {
  return String(text ?? "").normalize("NFKC").toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
}

const slug = id => id.split("/").at(-1);

function indexRow(item, profile) {
  const topic = item.topic?.name ?? item.topic;
  const fields = [item.title, item.chapter, topic, item.subject, item.description, item.type,
    profile.board, "Class " + profile.grade, profile.track, profile.medium, item.academicYear, item.difficulty]
    .map(normalize);
  const tokens = fields.map(field => field.split(" "));
  const values = {
    board: profile.key, class: profile.grade, stream: profile.stream, medium: profile.medium.toLowerCase(),
    subject: slug(item.subjectId), chapter: slug(item.chapterId), type: item.kind,
    difficulty: item.difficulty, year: item.academicYear,
  };
  const labels = {
    board: profile.board, class: "Class " + profile.grade, stream: profile.track, medium: profile.medium,
    subject: item.subject, chapter: item.chapter, type: item.type,
  };
  return { item, profile, fields, tokens, values, labels, suggestions: [item.chapter, topic, item.subject, item.title, item.type] };
}

// Each tier outweighs every possible combination of lower tiers for a 120-character query.
function score(row, phrase, words) {
  if (!phrase) return 0;
  const { fields, tokens } = row;
  const hits = indices => words.filter(word => indices.some(i => tokens[i].some(t => t.startsWith(word)))).length;
  const full = fields.some(field => (" " + field + " ").includes(" " + phrase + " "));
  return Number(fields[0] === phrase) * 2 ** 36 + Number(full) * 2 ** 32
    + hits([0]) * 2 ** 24 + hits([1, 2]) * 2 ** 16 + hits([3]) * 256 + hits([4, 5]);
}

function createIndex(records, profiles) {
  const byId = new Map(profiles.map(p => [p.id, p]));
  const postings = new Map();
  const rows = [];
  for (const item of records) {
    if (item.published !== true || item.archived || (item.status && item.status !== "published")) continue;
    const row = indexRow(item, byId.get(item.profileId));
    rows.push(row);
    for (const token of new Set(row.tokens.flat())) {
      if (!token) continue;
      if (!postings.has(token)) postings.set(token, []);
      postings.get(token).push(row);
    }
  }

  function match(q) {
    const phrase = normalize(q);
    const words = phrase ? [...new Set(phrase.split(" "))] : [];
    let matches;
    for (const word of words) {
      const next = new Set();
      for (const [token, entries] of postings) {
        if (token.startsWith(word)) {
          for (const row of entries) if (!matches || matches.has(row)) next.add(row);
        }
      }
      matches = next;
      if (!matches.size) break;
    }
    if (!phrase && q) matches = new Set();
    return { matches, rank: row => score(row, phrase, words) };
  }
  return { rows, match };
}

module.exports = { createIndex, normalize };
