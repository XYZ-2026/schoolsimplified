import { academicAPI } from "./services/academic-api.mjs";

export function attachSuggestions(form, filters = () => new URLSearchParams()) {
  const input = form.elements.q;
  const list = document.createElement("div");
  list.id = "academic-suggestions";
  list.role = "listbox";
  list.className = "suggestions";
  list.hidden = true;
  form.append(list);
  input.autocomplete = "off";
  input.maxLength = 120;
  input.role = "combobox";
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", list.id);
  input.setAttribute("aria-expanded", "false");
  let timer, request, active = -1;

  function close() {
    clearTimeout(timer);
    request?.abort();
    active = -1;
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }

  function choose(option) {
    input.value = option.textContent;
    close();
    form.requestSubmit();
  }

  async function suggest(q) {
    request = new AbortController();
    const { signal } = request;
    const params = new URLSearchParams(filters());
    for (const key of ["page", "limit", "sort"]) params.delete(key);
    params.set("q", q);
    try {
      const labels = await academicAPI.suggestions(params, signal);
      if (signal.aborted || !labels.length || document.activeElement !== input) return;
      list.replaceChildren(...labels.map((label, i) => {
        const option = document.createElement("div");
        option.id = list.id + "-" + i;
        option.role = "option";
        option.textContent = label;
        option.onmousedown = event => event.preventDefault();
        option.onclick = () => choose(option);
        return option;
      }));
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
    } catch {
      // Suggestions are optional. A full search has its own error and retry controls.
      if (!signal.aborted) close();
    }
  }

  input.addEventListener("input", event => {
    close();
    const q = input.value.trim();
    if (q && !event.isComposing) timer = setTimeout(() => suggest(q), 150);
  });
  input.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
    if (list.hidden) return;
    const options = [...list.children];
    if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      choose(options[active]);
    } else if (["ArrowUp", "ArrowDown"].includes(event.key)) {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      active = active < 0 ? (delta > 0 ? 0 : options.length - 1) : (active + delta + options.length) % options.length;
      options.forEach((option, i) => option.setAttribute("aria-selected", String(i === active)));
      input.setAttribute("aria-activedescendant", options[active].id);
      options[active].scrollIntoView({ block: "nearest" });
    }
  });
  input.addEventListener("blur", close);
  form.addEventListener("submit", close);
  return close;
}
