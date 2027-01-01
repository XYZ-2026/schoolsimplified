import { mountLayout } from "./layout.js";
import { icon } from "./icons.js";
import { escapeText, subjectCard } from "./components.js";
import { categoryLinks, subjectImage, statePanel, skeleton, loadingMode } from "./academic-ui.js";
import { notify } from "./toast.js";
import { categories, defaultProfile, profiles, loadCatalog, loadPage, loadProfile } from "./catalog.mjs";
import { showError } from "./services/academic-api.mjs";
import { collection, loadCollection, count, download, library, listenForBookmarks, params, previewLink,
  read, remember, saveButton, select, store, unique } from "./library.js";
import { mountSearch } from "./search.js";
import { enhanceSelects, focusControl } from "./academic-select.js";
import { reader, setupReader } from "./reader.js";

const path = location.pathname.replace(/\/$/, "") || "/";
const titles = { subjects: "Subjects", search: "Search", recent: "Recently viewed", bookmarks: "Bookmarks" };
const title = titles[path.slice(1)] || "Study Resources";
const main = mountLayout(title, "");
if (!path.endsWith("/preview")) main.classList.add("academic");
if (path === "/search") {
  mountSearch(main);
} else {
  main.innerHTML = skeleton(loadingMode(path));
  await init().catch(() => showError(main, icon("warning")));
}

async function init() {
  await loadCatalog();
  const findProfile = value => profiles.find(p => p.path === value);
  let profile = findProfile(params.get("profile")) || findProfile(read("profile")) || defaultProfile;
  const route = await loadPage(path, profile);
  const { page, subject, chapter, resource, kind } = route;
  profile = route.profile || profile;
  if (page === "recent" || page === "bookmarks") await loadCollection(page);
  if (resource) remember(resource);

  function profileControls() {
    let matches = profiles;
    return `<section class="filters academic-profile" aria-label="Academic profile">${[
      ["board", "Board"], ["grade", "Class"], ["track", "Stream"], ["medium", "Medium"],
    ].map(([key, label]) => {
      const values = unique(matches.map(p => p[key]));
      matches = matches.filter(p => p[key] === profile[key]);
      if (!values.length || (key === "medium" && values.length === 1)) return "";
      return select(label, key, values.map(v => [v, key === "grade" ? "Class " + v : v]), profile[key]);
    }).join("")}</section>`;
  }

  function subjects() {
    if (!profile.subjects.length) return statePanel("subjects", "No subjects available",
      "Choose a different class or board to find study material.", "Choose a profile", "/");
    return `<section class="stack" id="subjects">
      <div class="heading"><h2>Browse subjects</h2>
        ${page === "home" ? `<a class="row" href="${profile.path}">All subjects ${icon("arrow")}</a>` : ""}
      </div>
      <div class="grid subjects">${profile.subjects.map((s, index) =>
        subjectCard(s.name, s.chapterCount, s.art, s.path, s.resourceCount, subjectImage(s.name, index > 0))).join("")}</div>
    </section>`;
  }

  function heading(text, ancestors = []) {
    return `<div class="stack academic-heading ${page === "subject" ? "subject-intro" : ""}">
      <nav class="trail row" aria-label="Academic path">
        <a href="/">Study resources</a>
        ${ancestors.map(([href, name]) => `${icon("next")}<a href="${href}" title="${name}">${name}</a>`).join("")}
      </nav>
      <h1>${text}</h1>
      <p class="row muted">${icon("cap")} ${profile.label}</p>
      ${page === "subject" ? `<strong class="subject-totals">${subject.chapterCount} chapters · ${count(subject.resourceCount)}</strong>
        ${subjectImage(subject.name)}` : ""}
    </div>`;
  }

  function chapters() {
    return `<section class="stack">
      <div class="heading"><h2>Chapters</h2>
        <label class="search chapter-search"><input type="search" name="chapterQuery" aria-label="Search chapters" placeholder="Search chapters…"></label>
      </div>
      <ol class="chapter-sequence">
        ${subject.chapters.map(c => `<li data-chapter-id="${c.id}" value="${c.number}">
          <span class="number" aria-hidden="true">${String(c.number).padStart(2, "0")}</span>
          <div><a href="${c.path}" class="chapter">
            <strong>${c.name}</strong><span>Open chapter ${icon("arrow")}</span>
          </a>
          <small>${count(c.resourceCount)}</small>
          ${c.categories.length ? `<details><summary>${c.categories.length} resource types</summary>
            <nav class="chapter-types row" aria-label="${c.name} resources">${categoryLinks(c.path, c.categories)}</nav>
          </details>` : ""}
          </div>
        </li>`).join("")}
      </ol>
      <div hidden id="no-chapters">${statePanel("search", "No matching chapters", "Try a shorter chapter name.", "Clear search")}</div>
    </section>`;
  }

  function detail(item) {
    const values = [
      ["Board", profile.board], ["Class", profile.grade], ["Stream", profile.track], ["Medium", profile.medium],
      ["Subject", item.subject], ["Chapter", item.chapter], ["Category", item.type],
      ["Difficulty", item.difficulty], ["Format", item.format], ["Access", item.access], ["Topic", escapeText(item.topic)],
    ];
    return `<section class="card stack resource-details">
      <h2>Resource details</h2>
      ${item.createdAt ? `<p>${escapeText(item.description)}</p>` : ""}
      <dl class="grid">${values.filter(([, value]) => value).map(([label, value]) =>
        `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>
      <div class="row">
        ${item.access === "Paid" ? previewLink(item) : item.format === "PDF" ? previewLink(item) + download(item) : '<a href="/assets/sample.pdf">Open sample link (study guide PDF)</a>'}
        ${saveButton(item)}
        <button class="button secondary" data-copy>${icon("copy")} Copy link</button>
      </div>
    </section>`;
  }

  function content() {
    if (page === "recent" || page === "bookmarks") {
      const items = collection(page);
      return `<h1>${title}</h1>` + (items.length ? library(items)
        : page === "recent" ? statePanel("recent", "No recent resources", "Resources you open on this device will appear here.", "Explore resources", "/")
          : statePanel("bookmark", "No bookmarks yet", "Use the bookmark icon on a resource to save it on this device.", "Browse resources", "/"));
    }
    if (page === "home" || page === "index.html" || page === "subjects") {
      return `<div class="academic-intro"><header class="academic-banner">
        <h1>${page === "subjects" ? "Subjects" : "Study resources"}</h1>
        <p>${profile.label}</p>
        <small>Sample catalogue · Demonstration resources use a shared study guide.</small>
      </header>${profileControls()}</div>` + subjects() + (page === "home" ? library(profile.items) : "");
    }
    if (page === "viewer") return reader(resource);
    const trail = [[profile.path, "Subjects"]];
    if (chapter) trail.push([subject.path, subject.name]);
    if (kind || resource) trail.push([chapter.path, chapter.name]);
    if (resource) trail.push([chapter.path + "/" + resource.kind, resource.type]);
    const name = resource?.title || categories[kind] || chapter?.name || subject.name;
    return heading(escapeText(name), trail) + (resource ? detail(resource) : chapter
      ? library(chapter.items, kind, chapter.path) : chapters());
  }

  function render() {
    if (route.profile || page === "home" || page === "subjects") store("profile", profile.path);
    main.innerHTML = content();
    enhanceSelects(main);
    if (page !== "viewer" && !main.querySelector(".academic-banner")) {
      const note = document.createElement("p");
      note.className = "sample-note";
      note.textContent = "Sample catalogue · Demonstration resources use a shared study guide.";
      if (resource?.documentName) note.textContent = resource.documentName;
      if (page === "subject") note.textContent = "Sample chapters in illustrative order. This is not an official syllabus.";
      const heading = main.querySelector("h1");
      (heading.closest(".heading") || heading).after(note);
    }
    document.title = main.querySelector("h1").textContent + " | School Simplified";
    for (const input of document.querySelectorAll("input[name=q]")) input.value = params.get("q") || "";
    if (page === "viewer") setupReader(main, resource);
  }

  function update(focus) {
    const query = params.toString();
    history.replaceState(null, "", location.pathname + (query ? "?" + query : ""));
    render();
    focusControl(main.querySelector(focus));
  }

  main.addEventListener("change", async event => {
    const { name, value } = event.target;
    if (!event.target.matches("select")) return;
    params.delete("limit");
    if (["board", "grade", "track", "medium"].includes(name)) {
      const keys = ["board", "grade", "track", "medium"];
      const previous = keys.slice(0, keys.indexOf(name));
      const valid = profiles.filter(p => previous.every(k => p[k] === profile[k]) && String(p[name]) === value);
      profile = valid.find(p => p.grade === profile.grade && p.stream === profile.stream && p.medium === profile.medium)
        || valid.find(p => p.grade === profile.grade) || valid[0];
      if (page === "subjects") return location.assign(profile.path);
      params.set("profile", profile.path);
      params.delete("type");
      main.innerHTML = skeleton("discovery");
      try {
        await loadProfile(profile, true);
      } catch {
        return showError(main, icon("warning"));
      }
      return update(`select[name="${name}"]`);
    } else if (chapter && name === "type") {
      const sort = params.get("sort");
      return location.assign(chapter.path + (value ? "/" + value : "") + (sort ? "?sort=" + encodeURIComponent(sort) : ""));
    }
    if (value) params.set(name, value);
    else params.delete(name);
    update(`select[name="${name}"]`);
  });

  main.addEventListener("input", event => {
    if (event.target.name !== "chapterQuery") return;
    const term = event.target.value.trim().toLowerCase();
    for (const row of main.querySelectorAll(".chapter-sequence li")) {
      row.hidden = !row.querySelector("strong").textContent.toLowerCase().includes(term);
    }
    main.querySelector("#no-chapters").hidden = !!main.querySelector(".chapter-sequence li:not([hidden])");
  });

  main.addEventListener("click", async event => {
    if (event.target.closest("#no-chapters button")) {
      const input = main.querySelector("[name=chapterQuery]");
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
    }
    if (event.target.closest("[data-copy]")) {
      try {
        await navigator.clipboard.writeText(new URL(resource.path, location.origin).href);
        notify("Link copied", "copy");
      } catch {
        notify("Could not copy the link. Copy the address from your browser.", "warning");
      }
    }
    if (!event.target.closest("[data-more]")) return;
    const shown = main.querySelectorAll(".resource").length;
    params.set("limit", shown + 8);
    update("[data-more]");
    main.querySelectorAll(".resource-main")[shown]?.focus();
  });

  listenForBookmarks(() => {
    if (page === "bookmarks") update(".save");
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) location.reload();
  });
  render();
}
