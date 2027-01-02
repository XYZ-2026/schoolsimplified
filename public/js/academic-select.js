import { icon } from "./icons.js";

const symbols = { board: "history", grade: "cap", track: "subjects", medium: "globe" };
let sequence = 0;
let anchor;

// The original single-select remains the form control and owns the option values.
export function enhanceSelects(root) {
  if (!HTMLElement.prototype.showPopover || matchMedia("(forced-colors: active)").matches) return;
  for (const field of root.querySelectorAll("label.field > select:not([multiple]):not([hidden])")) {
    if (field.size <= 1 && field.options.length) enhance(field);
  }
}

export function focusControl(field) {
  if (!field) return;
  const control = field.hidden ? field.nextElementSibling : field;
  control.focus({ preventScroll: true });
}

function enhance(field) {
  const label = field.parentElement;
  const id = "choice-" + ++sequence;
  const caption = document.createElement("span");
  caption.id = id + "-label";
  caption.textContent = label.firstChild.textContent;
  label.firstChild.replaceWith(caption);

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.id = id;
  trigger.role = "combobox";
  trigger.className = "choice";
  trigger.setAttribute("aria-labelledby", caption.id);
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-haspopup", "listbox");
  const symbol = symbols[field.name];
  trigger.innerHTML = (symbol ? icon(symbol) : "") + "<span></span>" + icon("down");
  const value = trigger.querySelector("span");

  const menu = document.createElement("div");
  menu.id = id + "-list";
  menu.className = "choice-list";
  menu.role = "listbox";
  menu.popover = "auto";
  menu.setAttribute("aria-labelledby", caption.id);
  trigger.setAttribute("aria-controls", menu.id);
  label.htmlFor = id;
  field.after(trigger);
  label.after(menu);
  field.hidden = true;

  let active = -1, prefix = "", lastKey = 0;
  const open = () => menu.matches(":popover-open");
  const enabled = i => field.options[i] && !field.options[i].matches(":disabled") && !field.options[i].hidden;
  function sync() {
    value.textContent = field.selectedOptions[0]?.label || "Select";
    trigger.title = value.textContent;
    trigger.disabled = field.disabled;
    trigger.setAttribute("aria-required", String(field.required));
    for (const attr of ["aria-invalid", "aria-describedby", "aria-errormessage"]) {
      if (field.hasAttribute(attr)) trigger.setAttribute(attr, field.getAttribute(attr));
      else trigger.removeAttribute(attr);
    }
    if (trigger.disabled && open()) menu.hidePopover();
  }

  function highlight(index) {
    if (!enabled(index)) return;
    menu.children[active]?.classList.remove("highlight");
    active = index;
    const item = menu.children[index];
    item.classList.add("highlight");
    trigger.setAttribute("aria-activedescendant", item.id);
    if (item.offsetTop < menu.scrollTop) menu.scrollTop = item.offsetTop;
    const bottom = item.offsetTop + item.offsetHeight;
    if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight;
  }

  function move(from, step) {
    for (let i = from; i >= 0 && i < field.length; i += step) {
      if (enabled(i)) return highlight(i);
    }
  }

  function position() {
    const rect = trigger.getBoundingClientRect();
    const mobile = matchMedia("(max-width: 767px)").matches;
    const sheet = trigger.closest("dialog");
    const inset = sheet ? 12 : mobile ? 80 : 8;
    const below = innerHeight - rect.bottom - inset - 6;
    const above = rect.top - (sheet ? 12 : mobile ? 86 : 94);
    const up = below < Math.min(296, field.length * 44 + 16) && above > below;
    const width = Math.min(innerWidth - 24, Math.max(224, rect.width));
    menu.style.width = width + "px";
    menu.style.left = Math.max(12, Math.min(rect.left, innerWidth - width - 12)) + "px";
    menu.style.maxHeight = Math.max(48, Math.min(296, up ? above : below)) + "px";
    menu.style.top = up ? "auto" : rect.bottom + 6 + "px";
    menu.style.bottom = up ? innerHeight - rect.top + 6 + "px" : "auto";
  }

  function show() {
    if (open() || trigger.disabled) return;
    trigger.focus({ preventScroll: true });
    menu.replaceChildren(...Array.from(field.options, (option, i) => {
      const item = document.createElement("div");
      item.id = id + "-" + i;
      item.role = "option";
      item.hidden = option.hidden;
      item.setAttribute("aria-selected", String(option.selected));
      if (!enabled(i)) item.setAttribute("aria-disabled", "true");
      item.textContent = option.label;
      item.onclick = () => choose(i);
      return item;
    }));
    position();
    menu.showPopover();
    anchor = { trigger, menu, top: trigger.getBoundingClientRect().top };
    trigger.setAttribute("aria-expanded", "true");
    if (enabled(field.selectedIndex)) highlight(field.selectedIndex);
    else move(0, 1);
  }

  function choose(index) {
    if (!enabled(index)) return;
    menu.hidePopover();
    trigger.focus({ preventScroll: true });
    if (field.selectedIndex === index) return;
    field.selectedIndex = index;
    if (field.validity.valid) trigger.removeAttribute("aria-invalid");
    sync();
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // The browser provides top-layer rendering, light dismissal and Escape.
  menu.addEventListener("beforetoggle", event => {
    if (event.newState === "closed") {
      if (anchor?.menu === menu) anchor = undefined;
      active = -1;
      prefix = "";
      trigger.removeAttribute("aria-activedescendant");
      trigger.setAttribute("aria-expanded", "false");
    }
  });
  menu.onmousedown = event => event.preventDefault();
  trigger.popoverTargetElement = menu;
  trigger.onclick = event => {
    event.preventDefault();
    if (open()) menu.hidePopover();
    else show();
  };
  trigger.onkeydown = event => {
    if (event.key === "Tab" || event.key === "Escape") {
      if (open()) {
        menu.hidePopover();
        if (event.key === "Escape") event.preventDefault();
      }
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (["Enter", " "].includes(event.key)) {
      event.preventDefault();
      if (open()) choose(active);
      else show();
      return;
    }
    const navigation = ["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key);
    if (!navigation && event.key.length !== 1) return;
    event.preventDefault();
    const wasOpen = open();
    show();
    if (event.key === "Home") return move(0, 1);
    if (event.key === "End") return move(field.length - 1, -1);
    if (navigation) {
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (wasOpen) move(active + step, step);
      return;
    }
    const now = performance.now();
    prefix = (now - lastKey < 650 ? prefix : "") + event.key.toLowerCase();
    lastKey = now;
    highlight(Array.from(field.options).findIndex((o, i) => enabled(i) && o.label.toLowerCase().startsWith(prefix)));
  };
  field.addEventListener("change", sync);
  field.addEventListener("invalid", event => {
    event.preventDefault();
    trigger.setAttribute("aria-invalid", "true");
    trigger.focus();
  });
  field.form?.addEventListener("reset", () => queueMicrotask(sync));
  new MutationObserver(sync).observe(field, { attributes: true, childList: true, subtree: true });
  sync();
}

// Dismiss a fixed popup when its document anchor moves.
function closeFloatingList() {
  if (anchor?.menu.isConnected) anchor.menu.hidePopover();
  anchor = undefined;
}
if (HTMLElement.prototype.showPopover) {
  window.addEventListener("resize", closeFloatingList);
  document.addEventListener("scroll", event => {
    if (!anchor || event.target === anchor.menu) return;
    // A scroll queued before opening can arrive after the click.
    if (anchor.trigger.getBoundingClientRect().top !== anchor.top) closeFloatingList();
  }, true);
}
