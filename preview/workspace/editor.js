import { connectUpload, description, documentFields, previewLink } from "./upload.js";
import { categories } from "/js/catalog.mjs";
import { enhanceSelects } from "/js/academic-select.js";
import { notify } from "/js/toast.js";
import { samplePDF } from "/js/pdf-source.mjs";
import { academicPicker, options, selectedProfile } from "./shared.js";
import { accessTypes, actions, badge, escapeText, levels, request, statuses, types } from "./records.js";

export function metadata(record) {
  const fields = [
    ["Board", record.board], ["Class", record.grade], ["Stream", record.track || "Not applicable"],
    ["Medium", record.medium], ["Subject", record.subject], ["Chapter", record.chapter],
    ["Topic", record.topic || "Unspecified"], ["Resource type", categories[record.type]],
    ["Difficulty", record.difficulty || levels[0]], ["Syllabus year", record.year], ["Access", record.access],
    ["Document", record.document ? description(record.document) : record.type === "textbooks" ? "Sample textbook link" : record.documentUrl ? "Sample PDF available" : "No PDF selected"],
  ];
  return `<div class="heading"><h2>${escapeText(record.title)}</h2>${badge(record.status)}</div>
    <p>${escapeText(record.description)}</p>
    <dl class="fields">${fields.map(([name, value]) =>
      `<div><dt>${name}</dt><dd>${escapeText(value)}</dd></div>`).join("")}</dl>
    ${record.document ? previewLink(record) : record.documentUrl ? `<a href="${samplePDF}" target="_blank" rel="noopener">Open sample PDF</a>` : ""}
    ${record.status === "Published" ? `<a href="${record.path}">Open published resource</a>` : ""}`;
}

export function editor(root, existing, { edit, run, advance, showDialog }) {
  const record = existing || { status: "Draft", year: String(new Date().getFullYear()), difficulty: levels[0], access: accessTypes[0] };
  const action = actions[statuses.indexOf(record.status)];
  const reviewing = record.status === "In review";
  const locked = reviewing || record.status === "Archived";
  const published = record.status === "Published";
  window.onbeforeunload = null;
  if (locked) {
    root.innerHTML = `<h1>Resource preview</h1><section class="card stack">${metadata(record)}</section>
      <div class="row"><a href="/admin/resources" class="button secondary">Back to resources</a>
      ${reviewing ? '<button class="button secondary" data-back>Return to draft</button><button class="button" data-publish>Publish</button>' : ""}</div>
      ${reviewing && record.format === "PDF" && !record.documentUrl && !record.document ? "<p>Return to draft and attach a PDF before publishing.</p>" : ""}`;
    if (reviewing) {
      root.querySelector("[data-back]").onclick = () => advance(record, edit, true);
      root.querySelector("[data-publish]").onclick = () => advance(record, edit);
    }
    return;
  }
  root.innerHTML = `<div class="heading"><h1>${existing ? "Edit resource" : "Upload resource"}</h1>${badge(record.status)}</div>
    <form class="stack editor" method="post">
      <small>${published ? "Saved changes are public immediately. Placement and category are fixed." : "Drafts are stored locally and hidden from students."}</small>
      <section class="card stack">
        <h2>Resource details</h2>
        <label class="field">Resource title<input required maxlength="120" name="title" placeholder="e.g. Real numbers revision notes"></label>
        <label class="field">Description<textarea name="description" maxlength="1000" required rows="3" placeholder="What does this resource cover?"></textarea></label>
        <div class="fields">
          ${options("Resource type", "type", types, record.type)}
          ${options("Difficulty", "difficulty", levels, record.difficulty || levels[0])}
          ${options("Access type", "access", accessTypes, record.access)}
          <label class="field">Syllabus year<input type="number" required name="year" min="1000" max="9999"></label>
        </div>
      </section>
      <section class="card stack">
        <h2>Academic placement</h2>
        <div id="placement" class="fields"></div>
        <label class="field">Topic (optional)<input name="topic" maxlength="120"></label>
      </section>
      ${documentFields(record)}
      <div class="row">
        <a href="/admin/resources" class="button secondary">Cancel</a>
        <button class="button secondary" value="preview">Preview</button>
        <button class="button secondary" value="save">${published ? "Save changes" : "Save draft"}</button>
        <button class="button" value="advance">${action}</button>
      </div>
    </form>`;
  const form = root.querySelector("form");
  const fields = form.elements;
  for (const key of ["title", "description", "year", "topic"]) fields[key].value = record[key] || "";
  academicPicker(form.querySelector("#placement"), record, true);
  if (published) {
    fields.type.disabled = true;
    for (const field of form.querySelectorAll("#placement select")) field.disabled = true;
  }
  if (record.document) fields.type.querySelector('option[value="textbooks"]').disabled = true;
  enhanceSelects(form);
  const upload = connectUpload(form, record, { edit, run, showDialog });
  let dirty = false;
  form.oninput = () => {
    dirty = true;
    window.onbeforeunload = event => { event.preventDefault(); event.returnValue = true; };
  };
  for (const field of [fields.title, fields.description]) {
    field.oninput = () => field.setCustomValidity(field.value.trim() ? "" : "Enter a value.");
  }
  form.onsubmit = event => {
    event.preventDefault();
    const intent = event.submitter?.value || "preview";
    if (published && intent === "advance") {
      if (dirty) return notify("Save your changes before archiving.", "warning");
      return advance(record, edit);
    }
    const profile = published ? record : selectedProfile(form);
    const subject = !published && profile.subjects.find(s => s.name === fields.subject.value);
    const chapter = !published && subject.chapters.find(c => c.name === fields.chapter.value);
    const body = {
      title: fields.title.value.trim(), description: fields.description.value.trim(), topic: fields.topic.value.trim(),
      year: Number(fields.year.value), type: fields.type.value, access: fields.access.value,
      difficulty: fields.difficulty.value === levels[0] ? null : fields.difficulty.value,
      documentUrl: upload.selected() ? record.documentUrl || null : fields.documentUrl.checked ? samplePDF : null,
      profileId: published ? record.profileId : profile.id, subjectId: published ? record.subjectId : subject.id,
      chapterId: published ? record.chapterId : chapter.id,
    };
    if (intent === "preview") return showDialog(metadata({ ...record, ...body, board: profile.board,
      grade: profile.grade, track: profile.track, medium: profile.medium, subject: fields.subject.value, chapter: fields.chapter.value }));
    const save = async () => (await (record.id ? request("/" + record.id, "PATCH", body) : request("", "POST", body))).data;
    if (upload.selected()) return upload.upload(save, intent === "advance");
    run(async () => {
      const data = await save();
      edit(data);
      notify(published ? "Changes saved" : "Draft saved");
      if (intent === "advance") {
        const result = await request("/" + data.id + "/submit-review", "POST", {});
        edit(result.data);
        notify("Submitted for review");
      }
    });
  };
}
