import { categories } from "/js/catalog.mjs";
export { escapeText } from "/js/components.js";

export const statuses = ["Draft", "In review", "Published", "Archived"];
export const actions = ["Submit for review", "Publish", "Archive"];
export const transitions = ["submit-review", "publish", "archive"];
export const types = Object.entries(categories);
export const levels = ["Not specified", "Easy", "Intermediate", "Advanced"];
export const accessTypes = ["Free", "Paid"];

export async function request(path = "", method = "GET", body) {
  let response, result;
  try {
    response = await fetch("/api/v1/admin/resources" + path, {
      method, headers: body ? { "Content-Type": "application/json" } : {},
      body: JSON.stringify(body), signal: AbortSignal.timeout(12000), cache: "no-store",
    });
    result = await response.json();
  } catch {
    throw new Error("Connection interrupted. Check the resource list before retrying a save.");
  }
  if (!response.ok) throw new Error(result.error?.code === "ROUTE_NOT_FOUND"
    ? "Local management is disabled. Set ENABLE_DEV_ADMIN=true in development and restart."
    : result.error?.message || "Could not load resources.");
  return result;
}

export function badge(status) {
  return `<span class="badge status-${statuses.indexOf(status)}">${status}</span>`;
}

export function date(value) {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
