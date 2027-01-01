import { icon } from "./icons.js";

export function escapeText(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

export function dropdown(label, actions, name) {
  return `<div class="dropdown">
    <button class="trigger" aria-label="${name}" aria-expanded="false">${label}${icon("down")}</button>
    <div class="options" hidden>${actions}</div>
  </div>`;
}

export function breadcrumbs(title) {
  return `<nav class="crumbs" aria-label="Breadcrumb">
    <a href="/" aria-label="Home">${icon("home")}</a>${icon("next")}
    <strong aria-current="page">${escapeText(title)}</strong></nav>`;
}

export function search() {
  return `<form class="search" role="search" action="/search">
    <button aria-label="Submit search">${icon("search")}</button>
    <input type="search" name="q" aria-label="Search resources" placeholder="Search resources…">
  </form>`;
}

export function subjectCard(name, chapters, art, path, count, illustration) {
  const tag = path ? "a" : "button";
  const image = ["math", "physics", "chemistry", "book"].includes(art)
    ? `<img src="/assets/images/${art}.svg" alt="">` : icon(art);
  return `<${tag} class="card subject" ${path ? `href="${path}"` : `data-future="${name} chapters"`}>
    <strong>${name}</strong><small>${chapters} chapters</small>
    ${count == null ? "" : `<small>${count} resources</small>`}
    <div class="subject-art">${illustration || image}</div><span>Explore ${icon("arrow")}</span></${tag}>`;
}

export function bookmark(title, saved, path = "") {
  return `<button class="icon-button save" data-path="${path}" aria-pressed="${saved}" aria-label="Bookmark ${escapeText(title)}">${icon("bookmark")}</button>`;
}

export function resourceCard({ title, subject, type, size, saved, path, format = "PDF", metadata, actions = "" }) {
  const tag = path ? "a" : "button";
  return `<article class="resource">
    <${tag} class="resource-main" ${path ? `href="${path}"` : 'data-future="PDF viewer"'}>
      <span class="pdf">${format}</span>
      <span class="resource-copy"><strong>${escapeText(title)}</strong>
        <small>${metadata || subject}</small><span class="resource-type">${type}</span></span>
    </${tag}>
    ${actions || `<small class="size">${size} MB</small>`}
    ${bookmark(title, saved, path)}
  </article>`;
}

export function tabs(labels, id) {
  return `<div class="tabs" role="tablist" aria-label="${id}">
    ${labels.map((label, i) => `<button role="tab" id="${id}-${i}" aria-controls="${id}"
      aria-selected="${i === 0}" tabindex="${i ? -1 : 0}">${label}</button>`).join("")}
  </div>`;
}

export function empty(message) {
  return `<p class="empty" role="status">${icon("bookmark")}${message}</p>`;
}

export function activateComponents(root) {
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-labelledby", "dialog-title");
  dialog.innerHTML = `<form method="dialog" class="stack">
    <h2 id="dialog-title"></h2><p></p><button class="button" autofocus>Close</button></form>`;
  root.append(dialog);

  function closeMenus(except) {
    root.querySelectorAll('.trigger[aria-expanded="true"]').forEach(button => {
      if (button === except) return;
      button.setAttribute("aria-expanded", "false");
      button.nextElementSibling.hidden = true;
    });
  }

  document.addEventListener("focusin", event => {
    closeMenus(event.target.closest(".dropdown")?.querySelector(".trigger"));
  });
  document.addEventListener("click", event => {
    const trigger = event.target.closest(".trigger");
    const action = event.target.closest("[data-future]");
    if (action) {
      action.closest(".dropdown")?.querySelector(".trigger").focus();
      dialog.querySelector("h2").textContent = action.dataset.future;
      dialog.querySelector("p").textContent = "Coming soon. This feature is unavailable in the layout preview.";
      dialog.showModal();
    }
    closeMenus(trigger);
    if (trigger) {
      const options = trigger.nextElementSibling;
      options.hidden = !options.hidden;
      trigger.setAttribute("aria-expanded", String(!options.hidden));
      if (!options.hidden) {
        const bottom = root.querySelector(".bottom");
        const available = window.innerHeight - (bottom?.offsetHeight || 0);
        const rect = trigger.getBoundingClientRect();
        options.classList.toggle("above", rect.bottom + options.offsetHeight + 8 > available
          && rect.top > available - rect.bottom);
      }
    }

    const tab = event.target.closest('[role="tab"]');
    if (tab) {
      for (const item of tab.parentElement.children) {
        item.tabIndex = item === tab ? 0 : -1;
        item.setAttribute("aria-selected", String(item === tab));
      }
      const panel = document.getElementById(tab.getAttribute("aria-controls"));
      panel.setAttribute("aria-labelledby", tab.id);
      panel.dispatchEvent(new CustomEvent("tabchange", { detail: tab.id }));
    }
    const save = event.target.closest(".save");
    if (save) {
      save.setAttribute("aria-pressed", String(save.getAttribute("aria-pressed") !== "true"));
      save.dispatchEvent(new Event("bookmarkchange", { bubbles: true }));
    }
  });

  root.addEventListener("keydown", event => {
    const trigger = event.target.closest(".dropdown")?.querySelector(".trigger");
    if (event.key === "Escape" && trigger) {
      closeMenus();
      trigger.focus();
    }
    if (!event.target.matches('[role="tab"]')) return;
    const list = [...event.target.parentElement.children];
    const i = list.indexOf(event.target);
    const index = { ArrowLeft: (i + list.length - 1) % list.length,
      ArrowRight: (i + 1) % list.length, Home: 0, End: list.length - 1 }[event.key];
    if (index === undefined) return;
    event.preventDefault();
    list[index].focus();
    list[index].click();
  });
}
