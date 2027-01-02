import { authService, initialUser } from "./services/auth.mjs";
import { escapeText, bookmark, empty, resourceCard } from "./components.js";
import { icon } from "./icons.js";
import { categoryLinks, statePanel } from "./academic-ui.js";
import { notify } from "./toast.js";
import { cachedResource, categories, loadSaved } from "./catalog.mjs";
import { approvedSource, filename } from "./pdf-source.mjs";

export const params = new URLSearchParams(location.search);
export const unique = values => [...new Set(values.filter(Boolean))];

const prefix = authService.scope(initialUser);
export function store(key, value) {
  try { localStorage.setItem(prefix + key, JSON.stringify(value)); return true; }
  catch { return false; }
}

export function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(prefix + key)) ?? fallback; }
  catch { return fallback; }
}

function savedList(key) {
  const paths = read(key, []);
  return Array.isArray(paths) ? paths.filter(path => typeof path === "string"
    && path.length <= 240 && /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)+$/.test(path)) : [];
}

const bookmarks = new Set(savedList("bookmarks"));
const recent = savedList("recent");

export function remember(item) {
  const paths = [item.path, ...recent.filter(path => path !== item.path)].slice(0, 30);
  store("recent", paths);
  const times = read("viewedAt", {});
  store("viewedAt", Object.fromEntries(paths.map(path => [path, path === item.path ? Date.now() : times?.[path]])));
}

export function loadCollection(key) {
  return loadSaved(key === "recent" ? recent : bookmarks);
}

export function collection(key) {
  return [...(key === "recent" ? recent : bookmarks)].map(cachedResource).filter(Boolean);
}

export function listenForBookmarks(onChange) {
  document.addEventListener("click", event => {
    const link = event.target.closest("a[download][href]");
    if (link && !event.defaultPrevented && link.getAttribute("aria-disabled") !== "true") {
      notify("Download requested", "download");
    }
  });
  document.addEventListener("bookmarkchange", event => {
    const button = event.target;
    const path = button.dataset.path;
    if (!path) return;
    const adding = button.getAttribute("aria-pressed") === "true";
    const next = new Set(bookmarks);
    if (adding) next.add(path);
    else next.delete(path);
    if (!store("bookmarks", [...next])) {
      button.setAttribute("aria-pressed", String(bookmarks.has(path)));
      notify("Could not save bookmarks on this device.", "warning");
      return;
    }
    if (adding) bookmarks.add(path);
    else bookmarks.delete(path);
    notify(adding ? "Resource bookmarked" : "Bookmark removed", adding ? "bookmark" : "check");
    onChange();
  });
}

export function saveButton(item) {
  return bookmark(item.title, bookmarks.has(item.path), item.path);
}

export function download(item) {
  const source = approvedSource(item);
  if (!source) return "";
  const label = item.documentName ? "Download PDF" : "Download sample PDF";
  return `<a class="icon-button" href="${source}" download="${escapeText(item.documentName || filename(item.title))}" title="${label}" aria-label="${label}">${icon("download")}</a>`;
}

export function previewLink(item) {
  if (item.access === "Paid") return '<small>Paid · Access unavailable</small>';
  const pdf = item.format === "PDF";
  return `<a class="button secondary" href="${item.path}${pdf ? "/preview" : ""}">${pdf ? "Preview" : "View link"}</a>`;
}

export function select(label, key, entries, selected, all = "", required = false) {
  const options = all ? [["", all], ...entries] : entries;
  return `<label class="field">${label}<select name="${key}" ${required ? "required" : ""}>${options.map(entry => {
    const [value, text] = Array.isArray(entry) ? entry : [entry, entry];
    return `<option value="${value}" ${String(value) === String(selected) ? "selected" : ""}>${text}</option>`;
  }).join("")}</select></label>`;
}

export function categorySelect(items, chosen, all = "All categories") {
  return select("Resource type", "type", unique(items.map(r => r.kind)).map(k => [k, categories[k]]), chosen, all);
}

export function row(item) {
  const metadata = [item.profile.label, item.subject, item.title.includes(item.chapter) ? "" : item.chapter, item.difficulty].filter(Boolean).join(" · ");
  const actions = `<div class="row actions">${previewLink(item)}${download(item)}</div>`;
  return resourceCard({ ...item, metadata, actions, saved: bookmarks.has(item.path) });
}

export function list(items, grouped = false) {
  if (!items.length) return empty("No resources found. Try a different selection.");
  const sorted = [...items];
  const sort = params.get("sort");
  if (sort === "title") sorted.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "type") sorted.sort((a, b) => a.type.localeCompare(b.type));
  const limit = Math.max(8, Number(params.get("limit")) || 8);
  const visible = sorted.slice(0, limit);
  const groups = new Map();
  for (const item of visible) {
    const key = grouped ? item.profile.label + " · " + item.subject : "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const markup = [...groups].map(([name, members]) => `
    ${name ? `<h3>${name}</h3>` : ""}
    <div class="card resource-list">${members.map(row).join("")}</div>`).join("");
  return `<div class="stack results">${markup}
    ${sorted.length > visible.length ? `<button class="button secondary" data-more>Show more (${sorted.length - visible.length} remaining)</button>` : ""}
  </div>`;
}

export function sortSelect() {
  return select("Sort by", "sort", [["default", "Default order"], ["title", "Title A–Z"], ["type", "Resource type"]], params.get("sort"));
}

export function count(n) {
  return `${n} resource${n === 1 ? "" : "s"}`;
}

export function library(items, kind = "", chapterPath = "") {
  const current = kind || params.get("type");
  const matching = current ? items.filter(item => item.kind === current) : items;
  const types = unique(items.map(item => item.kind)).map(id => ({
    id, name: categories[id], total: items.filter(item => item.kind === id).length,
  }));
  const hub = chapterPath && !kind && types.length;
  return `<section class="stack library">
    ${hub ? `<div class="heading"><h2>Resource types</h2><a href="#listing">All resources ↓</a></div>
      <nav class="categories" aria-label="Chapter categories">${categoryLinks(chapterPath, types)}</nav>` : ""}
    <div id="listing" class="heading ${matching.length > 6 ? "sticky-controls" : ""}">
      <h2>${count(matching.length)}</h2>
      <div class="row controls">${categorySelect(items, current, "All resources")}${sortSelect()}</div>
    </div>
    ${matching.length ? list(matching) : statePanel("book", "No resources available",
      current ? "Try another resource type or view the complete list." : "Choose another subject to find published material.",
      current ? "View all resources" : "Browse subjects", current ? (chapterPath || location.pathname) : "/subjects")}
  </section>`;
}
