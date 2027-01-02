import { search } from "./components.js";
import { skeleton, statePanel } from "./academic-ui.js";
import { icon } from "./icons.js";
import { count, row, listenForBookmarks } from "./library.js";
import { academicAPI } from "./services/academic-api.mjs";
import { attachSuggestions } from "./suggestions.js";
import { enhanceSelects, focusControl } from "./academic-select.js";

const fields = {
  board: "Board", class: "Class", stream: "Stream", medium: "Medium", subject: "Subject",
  chapter: "Chapter", type: "Resource type", difficulty: "Difficulty", year: "Academic year",
};
const keys = Object.keys(fields);

// Earlier shared links used display labels and grade=Class+10.
function readURL() {
  const params = new URLSearchParams(location.search);
  function convert(key, fn) {
    if (params.getAll(key).length === 1) params.set(key, fn(params.get(key)));
  }
  if (!params.has("class") && params.getAll("grade").length === 1) {
    params.set("class", params.get("grade").replace(/^class /i, ""));
    params.delete("grade");
  }
  convert("class", value => value.replace(/^class-/, ""));
  convert("board", value => value.toLowerCase().replace(/^maharashtra /, "maharashtra/"));
  convert("stream", value => value === "Arts / Humanities" ? "arts" : value.toLowerCase());
  convert("medium", value => value.toLowerCase());
  for (const key of ["subject", "chapter"]) {
    convert(key, value => value.startsWith("/") ? value : value.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
  }
  convert("sort", value => value === "default" ? "relevance" : value);
  return params;
}

function button(label, action, style = "button secondary") {
  const node = document.createElement("button");
  node.type = "button";
  node.className = style;
  node.textContent = label;
  node.onclick = action;
  return node;
}

export function mountSearch(main) {
  document.querySelector(".topbar .search").remove();
  document.querySelector(".topbar .mobile-search").remove();
  document.querySelector(".topbar .dropdown").classList.add("push-right");
  document.title = "Search resources | School Simplified";
  main.innerHTML = `<div class="heading"><h1>Search resources</h1><a href="/search">Clear all</a></div>
    <p class="sample-note">Sample catalogue · Demonstration resources use a shared study guide.</p>
    <section class="stack search-tools">
      ${search()}
      <button type="button" class="button secondary open-filters" aria-haspopup="dialog" aria-controls="filter-sheet" disabled>${icon("filter")} Filters</button>
      <details ${matchMedia("(min-width: 768px)").matches ? "open" : ""}>
        <summary>Filters</summary><div class="filters"></div>
      </details>
      <dialog id="filter-sheet" aria-labelledby="sheet-title">
        <div class="heading"><h2 id="sheet-title">Filters</h2>
          <button class="icon-button" aria-label="Close filters" autofocus>${icon("close")}</button></div>
        <div class="sheet-body"></div>
        <p role="status"></p>
        <div class="sheet-footer"><button class="button secondary" data-clear>Clear filters</button>
          <button class="button" data-apply>Apply filters</button></div>
      </dialog>
      <div class="row chips" hidden></div>
    </section>
    <section class="stack search-results" aria-label="Search results" tabindex="-1"></section>`;
  const form = main.querySelector("form");
  const input = form.elements.q;
  const controls = main.querySelector(".filters");
  const chips = main.querySelector(".chips");
  const results = main.querySelector(".search-results");
  const drawer = main.querySelector("#filter-sheet");
  const opener = main.querySelector(".open-filters");
  const apply = drawer.querySelector("[data-apply]");
  const status = drawer.querySelector("[role=status]");
  const desktop = main.querySelector("details");
  const wide = matchMedia("(min-width: 768px)");
  let applied, draft, preview;
  let state = readURL(), timer, pending;
  const dismiss = attachSuggestions(form, () => state);
  listenForBookmarks(() => {});
  if (location.hash === "#q") input.focus();

  function clearAcademic(params) {
    for (const key of [...keys, "page"]) params.delete(key);
  }

  opener.onclick = () => {
    dismiss();
    draft = new URLSearchParams(state);
    drawer.querySelector(".sheet-body").append(controls);
    status.textContent = count(applied.pagination.total);
    apply.disabled = false;
    drawer.showModal();
    drawer.querySelector(".sheet-body").scrollTop = 0;
  };
  drawer.querySelector(".icon-button").onclick = () => drawer.close();
  drawer.onclose = () => {
    if (drawer.open) return;
    preview?.abort();
    draft = null;
    desktop.append(controls);
    renderFilters(applied);
    enhanceSelects(controls);
    if (!wide.matches) opener.focus({ preventScroll: true });
  };
  wide.addEventListener("change", () => {
    if (drawer.open) drawer.close();
    desktop.open = wide.matches;
  });
  drawer.querySelector("[data-clear]").onclick = () => {
    clearAcademic(draft);
    previewFilters();
  };
  apply.onclick = () => {
    const params = draft;
    drawer.close();
    navigate(params, "drawer");
  };

  async function previewFilters(focus) {
    preview?.abort();
    preview = new AbortController();
    const { signal } = preview;
    apply.disabled = true;
    status.textContent = "Updating filters…";
    const query = new URLSearchParams(draft);
    query.set("limit", "1");
    query.delete("page");
    try {
      const response = await academicAPI.search(query, signal);
      if (signal.aborted || !drawer.open) return;
      renderFilters(response, true);
      enhanceSelects(controls);
      status.textContent = count(response.pagination.total);
      apply.disabled = false;
      if (focus) focusControl(controls.querySelector("select[name=" + focus + "]"));
    } catch {
      if (!signal.aborted) {
        status.textContent = "Could not update filters. ";
        status.append(button("Retry", () => previewFilters(focus), "clear-filters"));
      }
    }
  }

  function change(key, value) {
    const params = new URLSearchParams(drawer.open ? draft : state);
    if (value && key in fields) {
      for (const dependent of keys.slice(keys.indexOf(key) + 1)) params.delete(dependent);
    }
    if (key !== "page") params.delete("page");
    if (value) params.set(key, value);
    else params.delete(key);
    if (drawer.open) {
      draft = params;
      return previewFilters(key);
    }
    if (key !== "q" && input.value !== (state.get("q") || "")) {
      if (input.value.trim()) params.set("q", input.value.trim());
      else params.delete("q");
    }
    navigate(params, key);
  }

  function navigate(params, focus) {
    clearTimeout(timer);
    state = params;
    const target = "/search" + (params.size ? "?" + params : "");
    if (location.pathname + location.search !== target) history.pushState(null, "", target);
    load(focus);
  }

  function renderFilters({ facets, filters }, previewOnly = false) {
    controls.replaceChildren();
    if (!previewOnly) chips.replaceChildren();
    for (const key of keys) {
      const options = facets[key];
      const selected = String(filters[key] ?? "");
      if (!selected && (!options.length || (key === "medium" && options.length === 1))) continue;
      const label = document.createElement("label");
      label.className = "field";
      label.textContent = fields[key];
      const select = document.createElement("select");
      select.name = key;
      select.add(new Option("All", ""));
      for (const option of options) select.add(new Option(option.label + " (" + option.count + ")", option.value));
      if (selected) {
        const match = options.find(o => String(o.value) === selected);
        if (!match) select.add(new Option(selected, selected));
        select.value = selected;
        const chip = button((match?.label || selected) + " ×", () => change(key, ""), "filter-chip");
        chip.setAttribute("aria-label", "Remove " + fields[key]);
        if (!previewOnly) chips.append(chip);
      }
      label.append(select);
      controls.append(label);
    }
    if (previewOnly) return;
    chips.hidden = !chips.childElementCount;
    opener.lastChild.textContent = " Filters" + (chips.hidden ? "" : " (" + chips.childElementCount + ")");
    if (!chips.hidden) {
      main.querySelector("summary").textContent = "Filters (" + chips.childElementCount + ")";
      chips.append(button("Clear filters", () => {
        const params = new URLSearchParams(state);
        clearAcademic(params);
        navigate(params);
      }, "clear-filters"));
    } else main.querySelector("summary").textContent = "Filters";
  }

  function render({ data, pagination, filters }) {
    const { page, totalPages, total } = pagination;
    results.innerHTML = `<div class="heading"><h2 role="status">${count(total)}</h2>
      <label class="field">Sort by<select name="sort">
        <option value="relevance">Relevance</option><option value="title">Title A–Z</option>
        <option value="-title">Title Z–A</option><option value="type">Resource type</option>
      </select></label></div>`;
    results.querySelector("select").value = filters.sort;
    // The same catalogue-owned cards as discovery, in the exact order of this server page.
    if (data.length) {
      results.insertAdjacentHTML("beforeend", `<div class="results"><div class="card resource-list">${data.map(row).join("")}</div></div>`);
    } else {
      results.insertAdjacentHTML("beforeend", statePanel("search", total ? "No results on this page" : "No matching resources",
        total ? "Return to the start of the results." : "Try fewer keywords or remove a filter to broaden your search.",
        total ? "First page" : "Reset search"));
      results.querySelector(".state-panel button").onclick = () => {
        if (total) return change("page", "");
        input.value = "";
        navigate(new URLSearchParams());
        input.focus();
      };
    }
    if (data.length && totalPages > 1) {
      const nav = document.createElement("nav");
      nav.className = "row pagination";
      nav.setAttribute("aria-label", "Results pages");
      const prev = button("Previous", () => change("page", page - 1));
      const next = button("Next", () => change("page", page + 1));
      prev.disabled = page === 1;
      next.disabled = page === totalPages;
      nav.append(prev, "Page " + page + " of " + totalPages, next);
      results.append(nav);
    }
  }

  async function load(focus) {
    pending?.abort();
    pending = new AbortController();
    const { signal } = pending;
    opener.disabled = true;
    if (!applied) controls.innerHTML = skeleton("filters");
    results.innerHTML = skeleton("search");
    try {
      const response = await academicAPI.search(state, signal);
      if (signal.aborted) return;
      applied = response;
      renderFilters(response);
      render(response);
      enhanceSelects(main);
      if (focus === "page") {
        results.focus({ preventScroll: true });
        results.scrollIntoView({ block: "start" });
      } else if (keys.includes(focus) || focus === "sort") {
        focusControl(main.querySelector("select[name=" + focus + "]"));
      }
    } catch (error) {
      if (signal.aborted) return;
      const invalid = error.status === 400;
      if (!applied) controls.replaceChildren();
      results.innerHTML = `<div class="stack card state-panel" role="alert"><span>${icon("warning")}</span><h2></h2><p></p><div class="row"></div></div>`;
      results.querySelector("h2").textContent = invalid ? "Check your search" : "Search unavailable";
      results.querySelector("p").textContent = invalid ? error.message : "Check your connection and try again.";
      results.querySelector(".row").append(invalid
        ? button("Reset search", () => { input.value = ""; navigate(new URLSearchParams()); })
        : button("Retry", () => load()));
    } finally {
      if (!signal.aborted) {
        opener.disabled = !applied;
        if (focus === "drawer" && !wide.matches) opener.focus({ preventScroll: true });
      }
    }
  }

  function submit() {
    change("q", input.value.trim());
  }
  input.addEventListener("input", event => {
    clearTimeout(timer);
    pending?.abort();
    if (results.querySelector(".skeleton")) {
      if (applied) {
        render(applied);
        enhanceSelects(results);
      } else {
        controls.replaceChildren();
        results.replaceChildren();
      }
    }
    opener.disabled = true;
    if (!event.isComposing) timer = setTimeout(submit, 300);
  });
  form.addEventListener("submit", event => { event.preventDefault(); submit(); });
  main.addEventListener("change", event => {
    if (event.target.matches("select")) change(event.target.name, event.target.value);
  });
  function restore() {
    if (drawer.open) drawer.close();
    clearTimeout(timer);
    dismiss();
    state = readURL();
    input.value = state.get("q") || "";
    load();
  }
  window.addEventListener("popstate", restore);
  window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
  restore();
}
