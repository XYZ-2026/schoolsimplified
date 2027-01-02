import { stat } from "./shared.js";
import { statuses, escapeText } from "./records.js";
import { select } from "/js/library.js";

export function overview(totals) {
  return `<h1>Overview</h1><div class="stats">${statuses.map((status, index) =>
    stat(status, totals[status], ["edit", "recent", "book", "archive"][index])).join("")}</div>
    <section class="card stack"><h2>Resource workflow</h2>
      <p>Start with a draft, submit it for review, then publish it to the local catalogue. Archive published resources to remove them from discovery.</p>
      <div class="row"><a class="button" href="/admin/resources/new">Upload resource</a>
      <a class="button secondary" href="/admin/resources">Manage resources</a>
      <a class="button secondary" href="/admin/analytics">Resource analytics</a></div></section>`;
}

function bars(title, entries, unit) {
  const max = Math.max(...entries.map(([, value]) => value));
  return `<section class="card stack"><h2>${title}</h2>${entries.map(([label, value]) =>
    `<label class="meter"><span class="heading">${escapeText(label)}<strong>${value.toLocaleString("en-US")} ${unit}</strong></span>
    <progress value="${value}" max="${max}"></progress></label>`).join("")}</section>`;
}

// Fixed illustrative counts, independent of page visits, searches and editor actions.


export function analytics(root, items) {
  const sample = items.map((r, i) => ({ ...r, views: [650 - i * 39, 2410 - i * 155], downloads: [104 - i * 6, 378 - i * 23] }));
  root.innerHTML = `<div class="heading"><h1>Resource analytics</h1>${select("Date range", "range", ["Last 7 days", "Last 30 days"], "Last 7 days")}</div>
    <p class="muted">Illustrative counts only. No activity is tracked.</p><div id="charts" class="stack"></div>`;
  const range = root.querySelector("select");
  function draw() {
    const index = range.selectedIndex;
    const sum = key => sample.reduce((total, r) => total + r[key][index], 0).toLocaleString("en-US");
    const subjects = new Map();
    for (const item of sample) subjects.set(item.subject, (subjects.get(item.subject) || 0) + item.views[index]);
    root.querySelector("#charts").innerHTML = `<div class="grid">
      ${stat("Resource views", sum("views"), "eye")}${stat("Downloads", sum("downloads"), "download")}</div>
      <div class="panels">
        ${bars("Popular subjects", [...subjects].sort((a, b) => b[1] - a[1]).slice(0, 5), "views")}
        ${bars("Most viewed resources", sample.slice(0, 5).map(r => [r.title, r.views[index]]), "views")}
        ${bars("Common search terms", ["trigonometry", "motion", "organic chemistry", "matrices"].map((term, i) =>
          [term, (index ? 810 : 214) - i * (index ? 144 : 36)]), "searches")}
      </div>`;
  }
  range.onchange = draw;
  draw();
}
