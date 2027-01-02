import { mountLayout, avatarFor } from "/js/layout.js";
import { profiles, loadCatalog, loadProfile } from "/js/catalog.mjs";
import { escapeText, empty, subjectCard, resourceCard } from "/js/components.js";
import { collection, loadCollection, read, store, listenForBookmarks } from "/js/library.js";
import { notify } from "./toast.js";
import { icon } from "/js/icons.js";
import { academicPicker, selectedProfile, stat } from "./academic-picker.js";
import { authService, destination } from "./services/auth.mjs";
import { showLoading } from "./services/academic-api.mjs";

const root = document.getElementById("app");
showLoading(root);
const user = authService.current();
window.addEventListener("pagehide", () => root.replaceChildren());
window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });

if (destination(user) !== "/dashboard") location.replace(destination(user));
else {
  try {
    const [saved] = await Promise.all([authService.getProfile(user), loadCatalog()]);
    const selection = profiles.find(p => p.path === saved.profileId);
    if (!saved.onboardingComplete) location.replace("/onboarding");
    else if (!selection) throw new Error("Your saved academic profile is unavailable.");
    else if (authService.current() === user) {
      store("profile", selection.path);
      await showStudent(selection);
    }
  } catch (error) {
    root.innerHTML = '<section class="card stack"><h1>Account unavailable</h1><p>Check your connection and try again.</p><button class="button">Retry</button><button data-logout>Log out</button></section>';
    root.querySelector("p").textContent = error.message || "Check your connection and try again.";
    root.querySelector("button").onclick = () => location.reload();
    root.querySelector("[data-logout]").onclick = () => authService.logout().catch(() => {
      root.querySelector("p").textContent = "Could not log out. Try again.";
    });
  }
}

async function showStudent(profile) {
  const path = location.pathname.replace(/\/$/, "");
  const title = { "/profile": "Profile", "/settings": "Settings" }[path] || "Dashboard";
  const student = { name: user.displayName?.trim() || "Student", email: user.email || "" };
  const avatar = avatarFor(user);
  if (path === "/dashboard") {
    await Promise.all([loadProfile(profile), loadCollection("recent"), loadCollection("bookmarks")]);
  }
  if (user !== authService.current()) return location.replace("/login");
  const main = mountLayout(title, "");
  document.title = title + " | School Simplified";

  function details() {
    return `${profile.board} · Class ${profile.grade}${profile.track ? " · " + profile.track : ""} · ${profile.medium} medium`;
  }

  function identity() {
    return `<div class="profile">${avatar}<div><strong>${escapeText(student.name)}</strong><small>${escapeText(student.email)}</small></div></div>`;
  }

  function sectionHeading(name, href) {
    return `<div class="heading"><h2>${name}</h2><a href="${href}">View all</a></div>`;
  }

  function dashboard() {
    const recent = collection("recent");
    const saved = collection("bookmarks");
    const times = read("viewedAt", {});
    const showRecent = read("showRecent", true);
    const resume = recent.slice(0, 2).map(item => {
      const time = new Date(times?.[item.path]);
      const viewed = times?.[item.path] && Number.isFinite(time.getTime())
        ? " · " + time.toLocaleDateString("en-GB", { month: "short", day: "numeric" }) : "";
      const href = item.path + (item.format === "PDF" && item.access !== "Paid" ? "/preview" : "");
      return resourceCard({ ...item, saved: saved.includes(item),
        metadata: [item.subject, item.title.includes(item.chapter) ? "" : item.chapter].filter(Boolean).join(" · ") + viewed,
        actions: `<a class="resume" href="${href}">Continue reading ${icon("arrow")}</a>` });
    }).join("");
    return `<div class="dashboard">
      <div class="column">
        <div class="welcome"><h1>Welcome back, ${escapeText(student.name.split(" ")[0])}</h1>
          <p class="muted">${details()}</p></div>
        <div class="stats">
          ${stat("Subjects", profile.subjects.length, "study", profile.path)}
          ${stat("Bookmarks", saved.length, "bookmark", "/bookmarks")}
          ${stat("Recent", showRecent ? recent.length : "Hidden", "recent", "/recent")}
          ${stat("Chapters", profile.subjects.reduce((n, s) => n + s.chapterCount, 0), "book", profile.path)}
        </div>
        <section id="subjects" class="stack">
          ${sectionHeading("My subjects", profile.path)}
          <div class="grid subjects">${profile.subjects.map(s => subjectCard(s.name, s.chapterCount, s.art, s.path, s.resourceCount)).join("")}</div>
        </section>
        ${showRecent ? `<section class="stack">
          ${sectionHeading("Continue learning", "/recent")}
          <div class="card resource-list">${resume || empty("Open a resource to continue reading here.")}</div>
        </section>` : ""}
      </div>
      <aside class="rail" aria-label="Student information">
        <section class="card stack">${identity()}<p>${details()}</p><a href="/profile">Profile settings →</a></section>
        <section class="card stack"><h2>Learning progress</h2><p class="muted">Progress tracking is unavailable.</p></section>
        <section class="card stack">
          ${sectionHeading("Bookmarks", "/bookmarks")}
          ${saved.slice(-3).reverse().map(item => `<a class="saved" href="${item.path}">${icon("bookmark")}
            <span>${escapeText(item.title)}<small>${item.subject}</small></span></a>`).join("") || '<p class="muted">Saved resources will appear here.</p>'}
        </section>
      </aside>
    </div>`;
  }

  function preferences() {
    return `<section class="card stack">
      <h2>Academic preferences</h2><p>${details()}</p>
      <details><summary>Edit academic profile</summary>
        <form class="stack"><div class="fields"></div>
          <small>Academic choices are saved to your student profile.</small>
          <button class="button">Save changes</button>
        </form>
      </details><p role="status" id="feedback" hidden></p>
    </section>`;
  }

  function account() {
    if (path === "/profile") return `<h1>Profile</h1><div class="panels">
      <section class="card stack"><h2>Personal information</h2>${identity()}
        <div><small>Email address</small><p>${escapeText(student.email)}</p></div>
        <a href="/settings">Account settings →</a></section>${preferences()}</div>`;
    return `<h1>Settings</h1><div class="panels">${preferences()}
      <section class="card stack"><h2>Account security</h2><p>Use your account email to request a password reset.</p>
        <a href="/forgot-password">Reset password</a><button class="button secondary" data-logout>Log out</button></section>
      <section class="card stack"><h2>Notification preferences</h2>
        <label class="row"><input type="checkbox" disabled>Email study reminders</label>
        <small>Unavailable until notification delivery is connected.</small></section>
      <section class="card stack"><h2>Privacy preferences</h2>
        <label class="row"><input type="checkbox" id="recent-switch" ${read("showRecent", true) ? "checked" : ""}>Show recent resources on dashboard</label>
        <small>This device only. Your recently viewed list is retained.</small><output></output></section>
    </div>`;
  }

  function render() {
    main.innerHTML = path === "/dashboard" ? dashboard() : account();
    const form = main.querySelector("form");
    if (!form) return;
    academicPicker(form.querySelector(".fields"), profile);
    form.onsubmit = async event => {
      event.preventDefault();
      if (form.inert) return;
      const next = selectedProfile(form);
      if (!next) return notify("Choose a complete academic profile.", "warning");
      form.inert = true;
      try {
        await authService.savePreferences(user, next);
      } catch (error) {
        form.inert = false;
        const feedback = main.querySelector("#feedback");
        feedback.hidden = false;
        feedback.textContent = error.message || "Could not save your preferences.";
        return;
      }
      profile = next;
      store("profile", profile.path);
      render();
      const feedback = main.querySelector("#feedback");
      feedback.hidden = false;
      feedback.textContent = "Academic preferences saved.";
      notify("Academic preferences saved.");
      main.querySelector("summary").focus();
    };
    const toggle = main.querySelector("#recent-switch");
    if (toggle) toggle.onchange = () => {
      store("showRecent", toggle.checked);
      main.querySelector("output").textContent = read("showRecent") === toggle.checked ? "Saved on this device." : "Local storage unavailable.";
    };
  }
  render();
  listenForBookmarks(() => {
    const focused = document.activeElement.dataset.path;
    render();
    [...main.querySelectorAll(".save")].find(button => button.dataset.path === focused)?.focus({ preventScroll: true });
  });
}
