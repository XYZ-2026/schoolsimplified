import { mountLayout } from "/js/layout.js";
import { authState, states } from "/js/auth/states.js";
import { empty, resourceCard, search, subjectCard, tabs } from "/js/components.js";

const main = mountLayout("Components", `
  <h1>Component preview</h1>
  <nav class="row" aria-label="Development previews">
    <a href="/dashboard">Student dashboard</a>
    <a href="/admin/resources">Resource admin</a>
  </nav>
  <section class="stack">
    <h2>Actions and fields</h2>
    <div class="row">
      <button class="button" data-future="Practice tests">Open dialog</button>
      <button class="button secondary" data-future="Profile">Edit profile</button>
      <button class="button" disabled>Disabled</button>
    </div>
    <div class="grid">
      <label class="field">Name<input type="text" placeholder="Aarav Sharma"></label>
      <label class="field">Password<input type="password" autocomplete="off" placeholder="Enter password"></label>
      <label class="field">Class<select><option>Class 11</option><option>Class 12</option></select></label>
      <label class="field">Subject<input disabled value="Physics"></label>
      <label class="field">Chapter<input aria-invalid="true" aria-describedby="hint">
        <small id="hint" class="error">Enter a chapter name.</small></label>
      <div class="stack">Resource search${search()}</div>
    </div>
  </section>
  <section class="stack">
    <h2>Cards</h2>
    <div class="grid">
      <article class="card profile"><span class="avatar">AS</span>
        <div><strong>Aarav Sharma</strong><small>CBSE · Class 11</small></div>
      </article>
      <article class="card stat">Chapters completed<strong>8 / 14</strong></article>
      <button class="card choice" aria-pressed="true">Science stream</button>
    </div>
    <div class="grid">
      ${subjectCard("Physics", 14, "physics")}
      <div class="card resource-list">${resourceCard({ title: "Motion", subject: "Physics", type: "Notes", size: 2, saved: true })}</div>
    </div>
  </section>
  <section class="stack">
    <h2>Feedback states</h2>
    ${tabs(["Empty", "Loading", "Error"], "states")}
    <div id="states" class="card" role="tabpanel" tabindex="0" aria-labelledby="states-0">
      ${empty("Your bookmarks will appear here.")}
      <p hidden class="loading" role="status">Loading chapters…</p>
      <p hidden class="error" role="alert">Unable to load the chapter. Try again later.</p>
    </div>
  </section>
  <section class="stack" id="auth-states">
    <h2>Authentication states</h2>
    <p>Design examples only. No account or email actions take place.</p>
    <div class="grid">${Object.keys(states).map(authState).join("")}</div>
  </section>`);

const choice = main.querySelector(".choice");
choice.addEventListener("click", () => {
  choice.setAttribute("aria-pressed", String(choice.getAttribute("aria-pressed") !== "true"));
});
main.querySelector("#states").addEventListener("tabchange", event => {
  [...event.target.children].forEach((panel, i) => {
    panel.hidden = event.detail !== "states-" + i;
  });
});
