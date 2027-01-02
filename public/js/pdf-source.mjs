// Only exact, catalogue-owned URLs are allowed. No URL parameters or redirects.
export const samplePDF = "/assets/sample.pdf";
export const minZoom = 10;
export const maxZoom = 400;

export function approvedSource(item) {
  if (item?.format !== "PDF" || item.published !== true) return null;
  if (item.access === "Paid") return null;
  if (item.documentUrl === samplePDF) return samplePDF;
  const id = item.id?.split("/").at(-1);
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) return null;
  const url = "/api/v1/resources/" + id + "/document";
  return item.documentUrl === url ? url : null;
}

export function filename(title) {
  const slug = String(title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .slice(0, 90).replace(/^-|-$/g, "");
  return (slug || "study-guide") + "-sample.pdf";
}

export function restorePosition(saved, id, pages) {
  const value = saved?.id === id ? saved : {};
  const page = Number.isInteger(value.page) && value.page >= 1 && value.page <= pages ? value.page : 1;
  const zoom = value.zoom === "page" || (Number.isFinite(value.zoom)
    && value.zoom >= minZoom && value.zoom <= maxZoom) ? value.zoom : "width";
  return { page, zoom };
}

export function pageNumber(request, current, total) {
  const number = Number(request);
  return String(request).trim() && Number.isInteger(number) ? Math.max(1, Math.min(total, number)) : current;
}

export function errorMessage(error) {
  switch (error?.name) {
    case "PasswordException": return "This PDF requires a password. Protected files cannot be opened here.";
    case "MissingPDFException": return "The PDF could not be found.";
    case "InvalidPDFException": return "This PDF is empty, damaged or invalid.";
    case "UnsupportedDocument": return "This document source or format is not supported.";
    case "TimeoutError": return "The document took too long to load. Please retry.";
    case "NetworkError": return "The PDF could not be retrieved. Check your connection and retry.";
    default: return "This PDF page could not be rendered. Please retry.";
  }
}
