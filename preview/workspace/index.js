import { loadCatalog, loadEditorOptions } from "/js/catalog.mjs";
import { showError, showLoading } from "/js/services/academic-api.mjs";

const admin = location.pathname.startsWith("/admin");
document.body.className = admin ? "admin" : "student";
const root = document.getElementById("app");
showLoading(root);
try {
  await loadCatalog();
  const path = location.pathname.replace(/\/$/, "");
  if (admin && path.startsWith("/admin/resources")) await loadEditorOptions(/\/(edit|new)$/.test(path));
  await (admin ? import("./admin.js") : import("./student.js"));
} catch {
  showError(root);
}
