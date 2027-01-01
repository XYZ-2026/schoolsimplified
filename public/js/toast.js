import { icon } from "./icons.js";

let toast, message, timer;
function dismiss() {
  clearTimeout(timer);
  toast.classList.remove("visible");
  toast.inert = true;
}
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(dismiss, 3800);
}

export function notify(text, symbol = "check") {
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "toast";
    toast.innerHTML = `<span aria-hidden="true"></span><span role="status" aria-live="polite" aria-atomic="true"></span>
      <button type="button" aria-label="Dismiss notification">${icon("close")}</button>`;
    message = toast.querySelector("[role=status]");
    toast.querySelector("button").onclick = dismiss;
    toast.onmouseenter = () => clearTimeout(timer);
    toast.onmouseleave = () => { if (!toast.contains(document.activeElement)) schedule(); };
    toast.addEventListener("focusin", () => clearTimeout(timer));
    toast.addEventListener("focusout", schedule);
  }
  const container = document.fullscreenElement || document.querySelector(".reader.expanded") || document.body;
  if (toast.parentNode !== container) container.append(toast);
  if (toast.classList.contains("visible") && message.textContent === text) return;
  toast.inert = false;
  toast.firstElementChild.innerHTML = icon(symbol);
  toast.classList.add("visible");
  message.textContent = "";
  requestAnimationFrame(() => { message.textContent = text; });
  schedule();
}
