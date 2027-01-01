import { escapeText } from "./components.js";
import { icon } from "./icons.js";
import { notify } from "./toast.js";
import { cachedResource } from "./catalog.mjs";
import { download, read, saveButton, store } from "./library.js";
import { approvedSource, errorMessage, maxZoom, minZoom, pageNumber, restorePosition } from "./pdf-source.mjs";

function tool(action, label, symbol, extra = "") {
  return `<button type="button" class="icon-button ${extra}" data-command="${action}" title="${label}"
    aria-label="${label}">${symbol}</button>`;
}

export function reader(item) {
  return `<section class="reader" aria-labelledby="reader-title">
    <div class="reader-heading">
      <a href="${item.chapterPath}">← Return to ${item.adminId ? "resource" : "chapter"}</a>
      <h1 id="reader-title">${escapeText(item.title)}</h1>
      <small>${escapeText(item.documentName || "Sample PDF · School Simplified study guide")}</small>
    </div>
    <div class="reader-tools" role="group" aria-label="PDF controls">
      <div class="tool-group">
        ${tool("first", "First page", icon("first"), "secondary-tool")}
        ${tool("prev", "Previous page", icon("prev"))}
        <input aria-label="Page number" type="number" min="1" inputmode="numeric" disabled>
        <span class="total">of <span>–</span></span>
        ${tool("next", "Next page", icon("next"))}
        ${tool("last", "Last page", icon("last"), "secondary-tool")}
      </div>
      <div class="tool-group">
        ${tool("out", "Zoom out", "−")}
        ${tool("reset", "Reset zoom to 100%", "–", "zoom")}
        ${tool("in", "Zoom in", "+")}
        ${tool("width", "Fit to width", icon("wider"), "secondary-tool")}
        ${tool("page", "Fit to page", icon("fit"), "secondary-tool")}
      </div>
      <div class="tool-group reader-actions">
        ${item.adminId ? "" : saveButton(item)}
        ${download(item)}
        <a class="icon-button secondary-tool" data-open target="_blank" rel="noopener noreferrer"
          aria-label="Open PDF in new tab" title="Open PDF in new tab">${icon("external")}</a>
        ${tool("full", "Enter fullscreen", icon("full"))}
        <details class="reader-more">
          <summary class="icon-button" aria-label="More document controls">${icon("more")}</summary>
          <div class="more-options">
            <button data-command="first">First page</button><button data-command="last">Last page</button>
            <button data-command="width">Fit to width</button><button data-command="page">Fit to page</button>
            <button data-command="reset">Reset zoom</button>
            <a data-open target="_blank" rel="noopener noreferrer">Open PDF in new tab</a>
          </div>
        </details>
      </div>
    </div>
    <div class="paper-area" tabindex="0" role="region" id="document-page" aria-label="PDF page"></div>
    <div class="reader-message" role="status" aria-live="polite"></div>
    <span class="reader-announcement" aria-live="polite"></span>
  </section>`;
}

async function fetchPDF(source, signal) {
  let response;
  try {
    response = await fetch(source, { signal, redirect: "error", mode: "same-origin" });
  } catch {
    throw new DOMException("", "NetworkError");
  }
  if (response.status === 404 || response.status === 410) throw new DOMException("", "MissingPDFException");
  if (!response.ok) throw new DOMException("", "NetworkError");
  const type = response.headers.get("content-type")?.split(";")[0];
  if (type && !["application/pdf", "application/octet-stream"].includes(type)) {
    throw new DOMException("", "UnsupportedDocument");
  }
  const data = await response.arrayBuffer().catch(() => { throw new DOMException("", "NetworkError"); });
  if (!new TextDecoder().decode(data.slice(0, 1024)).includes("%PDF-")) throw new DOMException("", "InvalidPDFException");
  return data;
}

export function setupReader(root, item) {
  const view = root.querySelector(".reader");
  const area = view.querySelector(".paper-area");
  const message = view.querySelector(".reader-message");
  const input = view.querySelector("input");
  const more = view.querySelector(".reader-more");
  const full = view.querySelector("[data-command=full]");
  const fileLinks = view.querySelectorAll("[data-open], [download]");
  const storageKey = "reading:" + item.path + (item.adminId ? ":" + item.version : "");
  const admin = item.adminId && location.pathname === "/admin/resources/" + item.adminId + "/document"
    && /^[a-f0-9-]{36}$/.test(item.adminId);
  const source = admin ? "/api/v1/admin/resources/" + item.adminId + "/document/preview"
    : cachedResource(item.path) === item ? approvedSource(item) : null;
  let pdf, engine, loadingTask, objectUrl, operation, previousPage;
  let current = 1, zoom = "width", percent = 100;
  let frame, preferenceChanged = false;

  function controls() {
    input.disabled = !pdf;
    input.value = pdf ? current : "";
    input.max = pdf?.numPages || 1;
    view.querySelector(".total span").textContent = pdf?.numPages || "–";
    const zoomButton = view.querySelector(".zoom");
    zoomButton.textContent = pdf ? Math.round(percent) + "%" : "–";
    zoomButton.setAttribute("aria-label", zoomButton.textContent + " · Reset zoom to 100%");
    const limits = { first: current === 1, prev: current === 1, next: current === pdf?.numPages,
      last: current === pdf?.numPages, in: percent >= maxZoom, out: percent <= minZoom };
    for (const button of view.querySelectorAll("[data-command]")) {
      const key = button.dataset.command;
      button.disabled = key !== "full" && (!pdf || !!limits[key]);
      if (key === "width" || key === "page") button.setAttribute("aria-pressed", String(key === zoom));
    }
    for (const link of fileLinks) {
      if (pdf) link.href = item.documentName ? source : objectUrl;
      else link.removeAttribute("href");
      link.setAttribute("aria-disabled", String(!pdf));
    }
  }

  function release() {
    cancelAnimationFrame(frame);
    operation?.abort();
    loadingTask?.destroy().catch(() => {});
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    pdf = loadingTask = objectUrl = previousPage = null;
    area.replaceChildren();
  }

  function fail(error) {
    preferenceChanged = false;
    release();
    controls();
    area.setAttribute("aria-busy", "false");
    message.innerHTML = `<p class="error">${errorMessage(error)}</p>
      <div class="row"><button class="button" data-retry>Retry</button>
      <a href="${item.path}">Resource details</a></div>`;
    message.querySelector("button").onclick = load;
  }

  // Each new operation supersedes the last, including unresolved getPage calls.
  function begin(label) {
    operation?.abort();
    operation = new AbortController();
    const { signal } = operation;
    area.setAttribute("aria-busy", "true");
    message.innerHTML = `<p class="loading">${label}</p>`;
    const timer = setTimeout(() => fail(new DOMException("", "TimeoutError")), 25000);
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    return { signal, finish: () => clearTimeout(timer) };
  }

  async function load() {
    release();
    controls();
    if (!source) return fail(new DOMException("", "UnsupportedDocument"));
    const { signal, finish } = begin("Loading document…");
    try {
      const [module, bytes] = await Promise.all([import("./pdf-renderer.js"), fetchPDF(source, signal)]);
      if (signal.aborted) return;
      engine = module;
      // Only the public sample uses a blob. Recheck permissions for every uploaded file action.
      const blob = item.documentName ? null : new Blob([bytes], { type: "application/pdf" });
      loadingTask = engine.openDocument(bytes);
      const documentProxy = await loadingTask.promise;
      if (signal.aborted) return;
      if (!documentProxy.numPages) throw new DOMException("", "InvalidPDFException");
      pdf = documentProxy;
      if (blob) objectUrl = URL.createObjectURL(blob);
      const saved = restorePosition(read(storageKey), item.path, pdf.numPages);
      current = saved.page;
      zoom = saved.zoom;
      finish();
      draw();
    } catch (error) {
      if (!signal.aborted) fail(error);
    }
  }

  async function followDestination(destination) {
    const doc = pdf;
    try {
      const dest = typeof destination === "string" ? await doc.getDestination(destination) : destination;
      const index = Number.isInteger(dest[0]) ? dest[0] : await doc.getPageIndex(dest[0]);
      if (pdf === doc) move(index + 1);
    } catch {
      view.querySelector(".reader-announcement").textContent = "This page link is unavailable.";
    }
  }

  async function draw() {
    if (!pdf) return;
    const { signal, finish } = begin("Loading page " + current + "…");
    controls();
    try {
      const page = await pdf.getPage(current);
      if (signal.aborted) return;
      const cssUnitsPerPoint = 96 / 72;
      const base = page.getViewport({ scale: cssUnitsPerPoint });
      const width = (area.clientWidth - 32) / base.width;
      const fit = Math.min(width, (area.clientHeight - 32) / base.height);
      percent = zoom === "width" ? 100 * width : zoom === "page" ? 100 * fit : zoom;
      percent = Math.min(maxZoom, Math.max(minZoom, percent));
      controls();
      const surface = await engine.renderPage(page, cssUnitsPerPoint * (percent / 100), signal, followDestination);
      if (signal.aborted) return;
      area.replaceChildren(surface);
      area.scrollTo(0, 0);
      if (previousPage && previousPage !== page) previousPage.cleanup();
      previousPage = page;
      const status = `Page ${current} of ${pdf.numPages}, ${Math.round(percent)}%`;
      area.setAttribute("aria-label", status);
      view.querySelector(".reader-announcement").textContent = status;
      area.setAttribute("aria-busy", "false");
      message.replaceChildren();
      const stored = store(storageKey, { id: item.path, page: current, zoom, viewedAt: Date.now() });
      if (preferenceChanged) {
        preferenceChanged = false;
        notify(stored ? "Reading preference saved" : "Could not save the reading preference.", stored ? "check" : "warning");
      }
      finish();
    } catch (error) {
      if (!signal.aborted) fail(error);
    }
  }

  function move(value) {
    if (!pdf) return;
    const next = pageNumber(value, current, pdf.numPages);
    input.value = next;
    if (current === next) return;
    current = next;
    draw();
  }

  function fullscreenState() {
    const active = !!document.fullscreenElement || view.classList.contains("expanded");
    full.title = active ? "Exit fullscreen" : "Enter fullscreen";
    full.setAttribute("aria-label", full.title);
    full.innerHTML = icon(active ? "exitFull" : "full");
  }

  async function fullscreen() {
    try {
      if (view.classList.contains("expanded")) view.classList.remove("expanded");
      else if (document.fullscreenElement) await document.exitFullscreen();
      else await view.requestFullscreen();
    } catch {
      if (!document.fullscreenElement) view.classList.add("expanded");
    }
    fullscreenState();
  }

  function setZoom(value) {
    preferenceChanged = zoom !== value;
    zoom = value;
    draw();
  }
  const commands = {
    first: () => move(1), last: () => move(pdf.numPages),
    prev: () => move(current - 1), next: () => move(current + 1),
    full: fullscreen,
    width: () => setZoom("width"), page: () => setZoom("page"), reset: () => setZoom(100),
    in: () => setZoom(Math.min(maxZoom, Math.round(percent) + 15)),
    out: () => setZoom(Math.max(minZoom, Math.round(percent) - 15)),
  };
  view.addEventListener("click", event => {
    const button = event.target.closest("[data-command]");
    if (button && !button.disabled) commands[button.dataset.command]();
  });
  function closeMenu(event) {
    if (more.open && !event.target.closest(".reader-more summary")) {
      if (more.contains(event.target)) more.querySelector("summary").focus();
      more.open = false;
    }
  }
  document.addEventListener("click", closeMenu);
  document.addEventListener("fullscreenchange", fullscreenState);
  input.addEventListener("change", () => move(input.value));
  function keyboard(event) {
    if (event.key === "Escape") {
      if (more.open) {
        more.open = false;
        more.querySelector("summary").focus();
      } else if (view.classList.contains("expanded") || document.fullscreenElement === view) fullscreen();
      return;
    }
    if (!pdf || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target === input && event.key === "Enter") move(input.value);
    if (event.target !== area) return;
    const key = { ArrowLeft: "prev", ArrowRight: "next", Home: "first", End: "last", "+": "in", "-": "out", "0": "reset" }[event.key];
    if (key) {
      event.preventDefault();
      commands[key]();
    }
  }
  document.addEventListener("keydown", keyboard);
  const resize = new ResizeObserver(() => {
    if (!pdf || typeof zoom === "number") return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  });
  resize.observe(area);
  window.addEventListener("pagehide", () => {
    resize.disconnect();
    document.removeEventListener("click", closeMenu);
    document.removeEventListener("keydown", keyboard);
    document.removeEventListener("fullscreenchange", fullscreenState);
    release();
  }, { once: true });
  load();
}
