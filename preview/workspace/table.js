import { categories, profiles } from "/js/catalog.mjs";
import { enhanceSelects } from "/js/academic-select.js";
import { empty } from "/js/components.js";
import { icon } from "/js/icons.js";
import { count, select, unique } from "/js/library.js";
import { actions, badge, date, escapeText, request, statuses, types } from "./records.js";

const limit = 7;
const filters = { q: "", board: "", status: "", type: "", subject: "", sort: "Newest first", page: 1 };

function controls() {
  return `<div class="filter-bar">
    <label class="field">Search resources<input type="search" name="q" maxlength="120" placeholder="Title or chapter" value="${escapeText(filters.q)}"></label>
    <button class="button secondary toggle-filters" aria-controls="filter-options" aria-expanded="false">${icon("filter")} Filters</button>
    <div id="filter-options">
    ${select("Board", "board", unique(profiles.map(r => r.board)).sort(), filters.board, "All boards")}
    ${select("Subject", "subject", [...new Map(profiles.flatMap(p => p.subjects.map(s => [s.slug, s.name])))].sort(), filters.subject, "All subjects")}
    ${select("Type", "type", types, filters.type, "All types")}
    ${select("Status", "status", statuses, filters.status, "All statuses")}
    ${select("Sort by", "sort", ["Newest first", "Oldest first", "Title A–Z", "Title Z–A"], filters.sort)}
    </div></div>`;
}

function row(record) {
  const { id, title, status } = record;
  const base = "/admin/resources/" + id;
  const action = actions[statuses.indexOf(status)];
  return `<tr>
    <td><a href="${base}/edit">${escapeText(title)}</a><small>${categories[record.type]}</small></td>
    <td data-label="Board">${record.board}<small>Class ${record.grade}</small></td>
    <td data-label="Subject">${record.subject}<small>${record.chapter}</small></td>
    <td data-label="Status">${badge(status)}</td>
    <td data-label="Updated">${date(record.updatedAt)}</td>
    <td data-label="Actions"><div class="row">
      <a class="icon-button" href="${base}/preview" title="Preview" aria-label="Preview ${escapeText(title)}">${icon("eye")}</a>
      <a class="icon-button" href="${base}/edit" title="Edit" aria-label="Edit ${escapeText(title)}">${icon("edit")}</a>
      ${action ? `<button class="icon-button" data-advance="${id}" title="${action}" aria-label="${action} ${escapeText(title)}">${icon(status === "Published" ? "archive" : "upload")}</button>` : ""}
    </div></td>
  </tr>`;
}

export function table(root, advance) {
  root.innerHTML = `<div class="heading"><h1>Resources</h1><a class="button" href="/admin/resources/new">${icon("upload")} Upload resource</a></div>
    ${controls()}<div id="data"></div>`;
  const data = root.querySelector("#data");
  const toggle = root.querySelector(".toggle-filters");
  toggle.onclick = () => toggle.setAttribute("aria-expanded", String(toggle.getAttribute("aria-expanded") !== "true"));
  enhanceSelects(root);
  let records = [], version = 0, timer;
  async function refresh(focus = false) {
    const current = ++version;
    const active = ["board", "subject", "type", "status"].filter(key => filters[key]).length;
    toggle.innerHTML = icon("filter") + " Filters" + (active ? " (" + active + ")" : "");
    const sort = { "Newest first": "-updatedAt", "Oldest first": "updatedAt", "Title A–Z": "title", "Title Z–A": "-title" };
    const query = new URLSearchParams({ limit, ...filters, sort: sort[filters.sort] });
    for (const key of Object.keys(filters)) if (!filters[key]) query.delete(key);
    data.innerHTML = '<p role="status">Loading resources…</p>';
    let result;
    try {
      result = await request("?" + query);
    } catch (error) {
      if (current !== version) return;
      data.innerHTML = `<p role="alert">${escapeText(error.message)}</p><button class="button secondary" data-retry>Retry</button>`;
      return;
    }
    if (current !== version) return;
    records = result.data;
    const { total, totalPages: pages } = result.pagination;
    if (filters.page > (pages || 1)) {
      filters.page = pages || 1;
      return refresh();
    }
    const start = (filters.page - 1) * limit;
    data.innerHTML = `<div class="heading"><strong role="status">${count(total)}</strong>
      <button class="reset">Clear filters</button></div>
      ${!total ? empty("No matching resources. Clear filters or create a draft.") : `
      <table aria-label="Managed resources">
        <thead><tr><th>Resource / Type</th><th>Board / Class</th><th>Subject / Chapter</th><th>Status</th><th>Updated</th><th>Actions</th></tr></thead>
        <tbody>${records.map(row).join("")}</tbody>
      </table>
      <nav aria-label="Pagination" class="heading paging">
        <small>${start + 1}–${Math.min(total, start + limit)} of ${total}</small>
        <div class="row"><button class="button secondary" data-page="-1" ${filters.page === 1 ? "disabled" : ""}>Previous</button>
        <span>${filters.page} / ${pages}</span>
        <button class="button secondary" data-page="1" ${filters.page === pages ? "disabled" : ""}>Next</button></div>
      </nav>`}`;
    if (focus) {
      data.querySelector("table")?.scrollIntoView({ block: "start" });
      data.querySelector(".paging button:enabled")?.focus({ preventScroll: true });
    }
  }
  refresh();
  root.querySelector(".filter-bar").oninput = event => {
    filters[event.target.name] = event.target.value;
    filters.page = 1;
    clearTimeout(timer);
    version++;
    timer = setTimeout(refresh, event.target.name === "q" ? 200 : 0);
  };
  data.onclick = event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("data-retry")) return refresh();
    if (button.matches(".reset")) {
      clearTimeout(timer);
      Object.assign(filters, { q: "", board: "", subject: "", type: "", status: "", sort: "Newest first", page: 1 });
      table(root, advance);
      root.querySelector("input").focus();
    } else if (button.dataset.page) {
      filters.page += Number(button.dataset.page);
      refresh(true);
    } else if (button.dataset.advance) {
      advance(records.find(r => r.id === button.dataset.advance), () => refresh());
    }
  };
}
