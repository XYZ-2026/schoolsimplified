import { icon } from "./icons.js";
import { attachSuggestions } from "./suggestions.js";
import { authService, initialUser } from "./services/auth.mjs";
import { notify } from "./toast.js";
import { escapeText, activateComponents, breadcrumbs, dropdown, search } from "./components.js";

export const brand = '<a class="brand" href="/">School <span>Simplified</span></a>';

function navigationFeedback(app) {
  const tip = document.createElement("div");
  tip.role = "tooltip";
  tip.id = "side-tip";
  tip.hidden = true;
  app.append(tip);
  const sidebar = app.querySelector("#sidebar");
  function hide() {
    tip.hidden = true;
    sidebar.querySelector("[aria-describedby=side-tip]")?.removeAttribute("aria-describedby");
  }
  function display(event) {
    const link = event.target.closest("nav > [aria-label]");
    if (!link || !app.classList.contains("compact")) return;
    hide();
    tip.textContent = link.getAttribute("aria-label");
    link.setAttribute("aria-describedby", tip.id);
    tip.hidden = false;
    const rect = link.getBoundingClientRect();
    tip.style.top = Math.max(8, Math.min(innerHeight - tip.offsetHeight - 8, rect.top + (rect.height - tip.offsetHeight) / 2)) + "px";
  }
  sidebar.addEventListener("focusin", display);
  sidebar.addEventListener("pointerover", display);
  sidebar.addEventListener("pointerout", hide);
  sidebar.addEventListener("focusout", hide);
  sidebar.addEventListener("scroll", hide);
  window.addEventListener("resize", hide);
  app.querySelector(".collapse").addEventListener("click", hide);
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K";
  const form = app.querySelector(".topbar .search");
  if (form) {
    const hint = document.createElement("kbd");
    hint.textContent = shortcut;
    hint.setAttribute("aria-hidden", "true");
    form.append(hint);
    form.elements.q.setAttribute("aria-keyshortcuts", "Control+k Meta+k");
  }
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") hide();
    if (!form || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k" ||
      event.altKey || event.shiftKey || document.querySelector("dialog[open]") || document.fullscreenElement) return;
    event.preventDefault();
    hide();
    const field = app.querySelector("main .search-tools input[name=q]") || form.elements.q;
    if (!field.offsetWidth) return location.assign("/search#q");
    field.focus();
    field.select();
  });
}
const study = ["study", "Study Resources", "/"];
const primary = [
  ["dashboard", "Dashboard", "/dashboard"], study, ["subjects", "Subjects", "/subjects"],
  ["bookmark", "Bookmarks", "/bookmarks"], ["recent", "Recently Viewed", "/recent"],
];
const account = [["profile", "Profile", "/profile"],
  ["settings", "Settings", "/settings"]];
const guestLinks = [
  ["profile", "Log in", "/login"], ["book", "Sign up", "/signup"],
  ["settings", "Forgot password", "/forgot-password"],
];
const mobile = [["home", "Home", "/"], ["study", "Study", "/subjects"],
  ["tests", "Tests"], account[0]];

function link([key, label, href]) {
  const content = icon(key) + `<span>${label}</span>`;
  return href
    ? `<a href="${href}" title="${label}" aria-label="${label}">${content}</a>`
    : `<button data-future="${label}" title="${label} (coming soon)" aria-label="${label} (coming soon)">
        ${content}${key === "tests" ? "<small>Soon</small>" : ""}</button>`;
}

export function avatarFor(user) {
  const name = user.displayName?.trim() || user.email || "Student";
  const initials = name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase();
  return `<span class="avatar">${escapeText(initials)}</span>`;
}

export function mountLayout(title, content, { adminNav } = {}) {
  const user = !adminNav && initialUser;
  const menu = user ? [primary[0], ...account, ...primary.slice(3)] : [...guestLinks, ...primary.slice(3)];
  menu.push(["book", "School overview", "/home"]);
  const logout = user ? `<button data-logout>${icon("arrow")}<span>Log out</span></button>` : "";
  const app = document.getElementById("app");
  app.innerHTML = `<a class="skip" href="#main">Skip to content</a>
    <aside id="sidebar">
      ${brand}
      <nav aria-label="Main">${(adminNav || (user ? primary : primary.slice(1))).map(link).join("")}</nav>
      <nav aria-label="Account">${(adminNav ? [["study", "Student site", "/"]] : user ? account : guestLinks.slice(0, 2)).map(link).join("")}${logout}</nav>
    </aside>
    <header class="topbar">
      ${brand}
      <button class="icon-button collapse" aria-controls="sidebar">${icon("panel")}</button>
      ${breadcrumbs(title)}
      ${adminNav ? '<a class="student-site" href="/">Student site</a>' : `${search()}
      <a class="icon-button mobile-search" aria-label="Search resources" href="/search">${icon("search")}</a>
      ${dropdown(user ? avatarFor(user) : '<span class="guest">Log in</span>', menu.map(link).join("") + logout, user ? "Student account" : "Log in and student options")}`}
    </header>
    <main id="main" tabindex="-1">${content}</main>
    <nav class="bottom" aria-label="Mobile">${(adminNav || (user ? mobile : [...mobile.slice(0, 3), guestLinks[0]])).map(link).join("")}</nav>`;
  if (!adminNav) {
    let loggingOut = false;
    authService.observe(next => {
      if (next?.uid === user?.uid) return;
      app.replaceChildren();
      if (loggingOut) return;
      if (!next && ["/dashboard", "/profile", "/settings"].includes(location.pathname)) location.replace("/login");
      else location.reload();
    });
    app.addEventListener("click", async event => {
      const button = event.target.closest("[data-logout]");
      if (!button) return;
      loggingOut = button.disabled = true;
      try { await authService.logout(); }
      catch {
        loggingOut = button.disabled = false;
        notify("Could not log out. Please try again.", "warning");
      }
    });
  }
  activateComponents(app);
  navigationFeedback(app);
  const globalSearch = app.querySelector(".topbar form.search");
  if (globalSearch && location.pathname.replace(/\/$/, "") !== "/search") attachSuggestions(globalSearch);
  const toggle = app.querySelector(".collapse");
  const desktop = matchMedia("(min-width: 1100px)");
  function setExpanded(expanded) {
    app.classList.toggle("compact", !expanded);
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.setAttribute("aria-label", expanded ? "Collapse sidebar" : "Expand sidebar");
  }
  setExpanded(desktop.matches);
  desktop.addEventListener("change", () => setExpanded(desktop.matches));
  toggle.addEventListener("click", () => setExpanded(app.classList.contains("compact")));

  function highlight() {
    for (const item of app.querySelectorAll("nav:not(.crumbs) a")) {
      const path = location.pathname.replace(/\/$/, "") || "/";
      const target = ["/dashboard", "/profile", "/settings"].includes(path)
        ? (item.closest(".bottom") ? (path === "/dashboard" ? "/" : "/profile") : path)
        : item.closest(".bottom") ? (path === "/" ? "/" : "/subjects")
        : ["/", "/bookmarks", "/recent"].includes(path) ? path : path === "/search" ? "/" : "/subjects";
      if (!path.startsWith("/dev") && item.getAttribute("href") === target) {
        item.setAttribute("aria-current", "page");
      } else item.removeAttribute("aria-current");
    }
  }
  highlight();
  window.addEventListener("hashchange", highlight);
  return app.querySelector("main");
}
