import { mountLayout } from "/js/layout.js";
import { notify } from "/js/toast.js";
import { enhanceSelects } from "/js/academic-select.js";
import { request, statuses, actions, transitions, escapeText } from "./records.js";
import { analytics, overview } from "./analytics.js";
import { table } from "./table.js";
import { editor, metadata } from "./editor.js";

const nav = [
  ["dashboard", "Overview", "/admin"], ["book", "Resources", "/admin/resources"],
  ["upload", "Upload resource", "/admin/resources/new"], ["chart", "Analytics", "/admin/analytics"],
];
const main = mountLayout("Resource admin", "", { adminNav: nav });
main.innerHTML = `<p class="notice"><strong>Local development</strong> Managed resources only · No authentication</p><div role="status" class="feedback"></div><div id="workspace" class="stack" tabindex="-1"></div>
  <dialog id="review" aria-labelledby="review-title"></dialog>`;
const root = main.querySelector("#workspace");
const dialog = main.querySelector("#review");

function showDialog(content, onConfirm, action) {
  dialog.innerHTML = `<div class="stack">
    ${content}
    <div class="row">
      <button class="button secondary" autofocus>${onConfirm ? "Cancel" : "Close"}</button>
      ${onConfirm ? `<button class="button" data-confirm>${action}</button>` : ""}
    </div></div>`;
  dialog.querySelector("h2").id = "review-title";
  if (!onConfirm) {
    dialog.querySelector("button").removeAttribute("autofocus");
    dialog.querySelector("h2").tabIndex = -1;
    dialog.querySelector("h2").setAttribute("autofocus", "");
  }
  dialog.querySelector("button").onclick = () => dialog.close();
  if (onConfirm) dialog.querySelector("[data-confirm]").onclick = () => {
    dialog.close();
    onConfirm();
  };
  dialog.showModal();
  dialog.scrollTop = 0;
}

const feedback = main.querySelector(".feedback");
let busy = false;
async function run(operation) {
  if (busy) return;
  busy = true;
  feedback.textContent = "";
  root.inert = true;
  root.setAttribute("aria-busy", "true");
  try {
    await operation();
  } catch (error) {
    feedback.textContent = error.message;
    notify(error.message, "warning");
  } finally {
    root.inert = false;
    root.removeAttribute("aria-busy");
    busy = false;
  }
}

function advance(item, done, back = false) {
  const index = statuses.indexOf(item.status);
  const action = back ? "Return to draft" : actions[index];
  const endpoint = back ? "return-to-draft" : transitions[index];
  const apply = () => run(async () => {
    const { data } = await request("/" + item.id + "/" + endpoint, "POST", {});
    notify(data.title + " · " + data.status);
    await done(data);
  });
  if (index === 0 || back) return apply();
  showDialog(`<h2>${action} resource?</h2><p>${escapeText(item.title)}</p>
    <p>${index === 1 ? "Students will see this resource in the local catalogue." : "Students will no longer see this resource."}</p>`,
    apply, action);
}

function highlight() {
  const path = location.pathname.replace(/\/$/, "");
  const target = /\/(edit|preview)$/.test(path) ? "/admin/resources" : path;
  for (const link of document.querySelectorAll("#sidebar a, .bottom a")) {
    if (link.pathname === target) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}

function edit(item) {
  if (item) history.replaceState(null, "", "/admin/resources/" + item.id + "/edit");
  highlight();
  editor(root, item, { edit, run, advance, showDialog });
  document.title = root.querySelector("h1").textContent + " | Resource admin";
}

async function render() {
  highlight();
  const path = location.pathname.replace(/\/$/, "");
  const match = path.match(/^\/admin\/resources\/([a-z0-9-]+)\/(edit|preview)$/);
  root.innerHTML = '<p role="status">Loading resources…</p>';
  try {
    if (path === "/admin") root.innerHTML = overview((await request("?limit=1")).totals);
    else if (path === "/admin/analytics") analytics(root, (await request("?status=Published&limit=10")).data);
    else if (path === "/admin/resources") table(root, advance);
    else if (path === "/admin/resources/new") {
      await request("?limit=1");
      edit(null);
    } else {
      const { data } = await request("/" + match[1]);
      if (match[2] === "edit") edit(data);
      else root.innerHTML = `<h1>Resource preview</h1><section class="card stack">${metadata(data)}</section>
        <div class="row"><a class="button secondary" href="/admin/resources">Back to resources</a>
          <a class="button" href="/admin/resources/${data.id}/edit">Manage resource</a></div>`;
    }
    enhanceSelects(root);
  } catch (error) {
    root.innerHTML = `<h1>Resources unavailable</h1><p role="alert">${escapeText(error.message)}</p>
      <div class="row"><button class="button">Retry</button><a href="/admin/resources">Back to resources</a></div>`;
    root.querySelector("button").onclick = render;
  }
  document.title = root.querySelector("h1").textContent + " | Resource admin";
}
window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
render();
