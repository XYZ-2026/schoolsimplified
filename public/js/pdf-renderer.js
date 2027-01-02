import { AnnotationLayer, AnnotationType, GlobalWorkerOptions, TextLayer, getDocument } from "/vendor/pdfjs/pdf.min.mjs";

GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.mjs";

export function openDocument(data) {
  return getDocument({ data, useWasm: false, isEvalSupported: false, enableXfa: false, stopAtErrors: true });
}

// Limit annotations to internal navigation. Never activate PDF scripts, forms, attachments or remote actions.
async function renderLinks(page, viewport, div, goToDestination) {
  const annotations = (await page.getAnnotations({ intent: "display" })).filter(a =>
    a.annotationType === AnnotationType.LINK && a.dest && !a.url && !a.action && !a.actions &&
    !a.attachment && !a.setOCGState && !a.resetForm);
  if (!annotations.length) return;
  const layer = new AnnotationLayer({
    page, div, viewport: viewport.clone({ dontFlip: true }),
    linkService: { getDestinationHash: () => "#document-page", goToDestination },
  });
  await layer.render({ annotations, enableScripting: false, renderForms: false, enableAnnotationEditing: false });
  for (const link of div.querySelectorAll("a")) {
    link.setAttribute("aria-label", link.title || "Go to linked page");
  }
}

export async function renderPage(page, scale, signal, goToDestination) {
  const viewport = page.getViewport({ scale });
  const { width, height } = viewport;
  // Cap the backing store independently of CSS zoom on high-density devices.
  const ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(16_000_000 / (width * height)),
    8192 / Math.max(width, height));
  const surface = document.createElement("div");
  surface.className = "pdf-surface";
  surface.style.width = width + "px";
  surface.style.height = height + "px";
  surface.style.setProperty("--total-scale-factor", viewport.scale * viewport.userUnit);
  surface.innerHTML = '<canvas aria-hidden="true"></canvas><div class="textLayer"></div><div class="annotationLayer"></div>';
  const [canvas, text, annotations] = surface.children;
  canvas.width = Math.ceil(width * ratio);
  canvas.height = Math.ceil(height * ratio);
  const task = page.render({
    canvas, viewport, transform: [canvas.width / width, 0, 0, canvas.height / height, 0, 0],
  });
  let layer;
  const cancel = () => {
    task.cancel();
    layer?.cancel();
  };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    await task.promise;
    signal.throwIfAborted();
    layer = new TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport });
    await Promise.all([layer.render(), renderLinks(page, viewport, annotations, goToDestination)]);
    signal.throwIfAborted();
    return surface;
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}
