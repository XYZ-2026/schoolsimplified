import { enhanceSelects, focusControl } from "/js/academic-select.js";
import { profiles } from "/js/catalog.mjs";
import { select, unique } from "/js/library.js";
import { icon } from "/js/icons.js";

export function stat(label, value, symbol, href) {
  const tag = href ? "a" : "div";
  return `<${tag} class="card stat" ${href ? `href="${href}"` : ""}>
    <span class="row">${icon(symbol)}${label}</span><strong>${value}</strong></${tag}>`;
}

export function options(label, key, choices, value) {
  return select(label, key, choices, value, "Select " + label.toLowerCase(), true);
}

// The catalogue is the only source of valid profile and chapter combinations.
export function academicPicker(container, initial, includeSubject = false) {
  const keys = ["board", "grade", "track", "medium", "subject", "chapter"];
  const labels = ["Board", "Class", "Stream", "Medium", "Subject", "Chapter"];
  const state = Object.fromEntries(keys.map(key => [key, String(initial?.[key] ?? "")]));
  function draw() {
    let matches = profiles;
    const controls = [];
    for (const [i, key] of keys.entries()) {
      if (!includeSubject && i >= 4) break;
      let values;
      if (key === "subject") values = matches.flatMap(p => p.subjects.map(s => s.name));
      else if (key === "chapter") values = matches.flatMap(p =>
        p.subjects.find(s => s.name === state.subject)?.chapters.map(c => c.name) || []);
      else values = matches.map(p => p[key]);
      const choices = unique(values).map(String);
      if (key === "track" && !choices.length) continue;
      if (key === "medium" && choices.length === 1) state.medium = choices[0];
      controls.push(options(labels[i], key, choices, state[key]));
      if (!choices.includes(state[key])) break;
      if (i < 4) matches = matches.filter(p => String(p[key]) === state[key]);
    }
    container.innerHTML = controls.join("");
    enhanceSelects(container);
  }
  container.addEventListener("change", event => {
    const key = event.target.name;
    state[key] = event.target.value;
    for (const next of keys.slice(keys.indexOf(key) + 1)) state[next] = "";
    draw();
    focusControl(container.querySelector(`[name="${key}"]`));
  });
  draw();
}

export function selectedProfile(form) {
  const data = new FormData(form);
  return profiles.find(p => p.board === data.get("board") && String(p.grade) === data.get("grade")
    && (p.track || "") === (data.get("track") || "") && p.medium === data.get("medium"));
}
