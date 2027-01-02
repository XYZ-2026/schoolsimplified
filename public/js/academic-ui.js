import { icon } from "./icons.js";

const art = new Map(Object.entries({
  Mathematics: "math", Physics: "physics", Chemistry: "chemistry", English: "book",
  ...Object.fromEntries(["Science", "Biology", "Computer Science", "Accountancy", "Business Studies",
    "Economics", "Commerce", "History", "Geography", "Political Science", "Sociology", "Psychology",
    "Hindi", "Marathi"].map(name => [name, "subjects/" + name.toLowerCase().replaceAll(" ", "-")])),
}));

export function subjectImage(name, lazy = false) {
  const file = art.get(name) || "subjects/generic";
  return `<img src="/assets/images/${file}.svg" alt="" width="160" height="150" decoding="async" ${lazy ? 'loading="lazy"' : ""}>`;
}

const categoryIcons = {
  notes: "book", ncert: "study", questions: "question", "past-papers": "recent",
  "sample-papers": "tests", worksheets: "edit", formulas: "formula", "question-banks": "subjects",
  revision: "revision", textbooks: "external", "mind-maps": "nodes", "lab-manuals": "flask", "answer-keys": "key",
};

export function categoryLinks(path, types) {
  return types.map(({ id, name, total }) => `<a href="${path}/${id}">
    ${icon(categoryIcons[id] || "book")}<span>${name}</span>
    ${total == null ? "" : `<b>${total}<span class="visually-hidden"> ${total === 1 ? "resource" : "resources"}</span></b>`}</a>`).join("");
}

export function statePanel(symbol, title, description, action, href) {
  return `<div class="state-panel"><span>${icon(symbol)}</span>
    <h3>${title}</h3><p>${description}</p>
    ${href ? `<a class="button" href="${href}">${action}</a>` : `<button type="button" class="button">${action}</button>`}
  </div>`;
}

const blocks = (n, style) => `<div class="ghosts ${style}">${"<i></i>".repeat(n)}</div>`;
export function skeleton(mode) {
  const filters = blocks(2, "ghost-filters");
  const rows = blocks(4, "ghost-rows");
  const layouts = {
    subjects: blocks(1, "ghost-banner") + filters + blocks(3, "ghost-cards"),
    discovery: blocks(1, "ghost-banner") + filters + blocks(3, "ghost-cards") + rows,
    chapters: blocks(1, "ghost-banner") + blocks(3, "ghost-chapters"),
    hub: blocks(1, "ghost-banner") + blocks(6, "ghost-kinds") + rows,
    resources: blocks(1, "ghost-banner") + rows,
    search: blocks(1, "ghost-sort") + rows,
    filters: blocks(8, "ghost-filters"),
  };
  return `<div class="skeleton" role="status"><span class="visually-hidden">Loading ${mode}…</span>
    <div aria-hidden="true">${layouts[mode]}</div></div>`;
}

export function loadingMode(path) {
  if (["/", "/index.html"].includes(path)) return "discovery";
  if (path === "/subjects") return "subjects";
  const match = path.match(/\/class-(\d+)(?:\/(.*))?$/);
  if (!match) return "resources";
  const parts = match[2]?.split("/") || [];
  if (Number(match[1]) >= 11) parts.shift();
  if (parts[0] === "marathi") parts.shift();
  const depth = parts.length;
  return ["subjects", "chapters", "hub"][depth] || "resources";
}
