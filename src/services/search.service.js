const { createIndex, normalize } = require("../utils/search-index");

const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
const order = ["board", "class", "stream", "medium", "subject", "chapter", "type", "difficulty", "year"];

function matchesFilter(row, key, value) {
  return value === undefined || row.values[key] === value
    || (key === "subject" && row.item.subjectId === value)
    || (key === "chapter" && row.item.chapterId === value);
}

// Counts reflect the text query and preceding selectors, so the user can switch branches.
function narrow(index, filters, matches, counts) {
  const buckets = new Map(order.map(key => [key, new Map()]));
  const results = [];
  for (const row of index.rows) {
    const hit = !matches || matches.has(row);
    if (!hit && !counts) continue;
    let accepted = true;
    for (const key of order) {
      const value = row.values[key];
      if (counts && value) {
        const options = buckets.get(key);
        if (!options.has(value)) options.set(value, { value, label: row.labels[key] || value, count: 0 });
        if (hit) options.get(value).count++;
      }
      if (!matchesFilter(row, key, filters[key])) {
        accepted = false;
        break;
      }
    }
    if (accepted && hit) results.push(row);
  }
  const facets = Object.fromEntries([...buckets].map(([key, options]) => [key, [...options.values()]]));
  return { results, facets };
}

function createSearchService(repo, catalog) {
  let pending, revision;
  async function getIndex(filters) {
    await catalog.selection(filters);
    if (!pending || revision !== repo.revision) {
      revision = repo.revision;
      pending = Promise.all([repo.searchRecords(), repo.profiles()])
        .then(([records, profiles]) => createIndex(records, profiles))
        .catch(error => { pending = undefined; throw error; });
    }
    return pending;
  }

  async function search({ q = "", page = 1, limit = 20, sort = "relevance", ...filters }) {
    const index = await getIndex(filters);
    const { matches, rank } = index.match(q);
    const { results, facets } = narrow(index, filters, matches, true);
    const ranked = results.map(row => ({ row, score: sort === "relevance" ? rank(row) : 0 }));
    ranked.sort((a, b) => {
      const left = a.row.item, right = b.row.item;
      const cmp = sort === "relevance" ? b.score - a.score
        : sort === "type" ? collator.compare(left.type, right.type)
        : collator.compare(left.title, right.title) * (sort === "-title" ? -1 : 1);
      return cmp || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
    });
    const total = results.length;
    const start = (page - 1) * limit;
    return {
      data: ranked.slice(start, start + limit).map(({ row }) => catalog.publicResource(row.item, row.profile, false)),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      filters: { q, ...filters, sort }, facets,
    };
  }

  async function suggestions({ q, limit = 6, ...filters }) {
    const index = await getIndex(filters);
    const query = normalize(q);
    if (!query) return [];
    const { results } = narrow(index, filters, index.match(q).matches, false);
    const options = new Map();
    for (const row of results) {
      for (const label of row.suggestions) {
        if (!label) continue;
        const key = normalize(label);
        if (options.has(key) || !(" " + key).includes(" " + query)) continue;
        options.set(key, { label, prefix: key.startsWith(query) });
      }
    }
    return [...options.values()].sort((a, b) => b.prefix - a.prefix
      || a.label.length - b.label.length || collator.compare(a.label, b.label))
      .slice(0, limit).map(option => option.label);
  }

  return { search, suggestions };
}

module.exports = { createSearchService };
