import { mountLayout } from "/js/layout.js";
import { reader, setupReader } from "/js/reader.js";
import { request } from "./records.js";

const id = location.pathname.split("/")[3];
const main = mountLayout("Document preview", '<p role="status">Loading PDF…</p>', {
  adminNav: [["book", "Resources", "/admin/resources"], ["edit", "Resource", "/admin/resources/" + id + "/edit"]],
});
try {
  const { data } = await request("/" + id);
  const path = "/admin/resources/" + data.id + "/edit";
  const item = { title: data.title, path, chapterPath: path, documentName: data.document?.filename,
    adminId: data.id, version: data.document?.version };
  main.innerHTML = reader(item);
  setupReader(main, item);
} catch {
  main.innerHTML = '<h1>Document unavailable</h1><a href="/admin/resources">Return to resources</a>';
}
