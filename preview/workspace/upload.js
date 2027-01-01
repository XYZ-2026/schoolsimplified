import { icon } from "/js/icons.js";
import { notify } from "/js/toast.js";
import { maxBytes } from "/dev/upload-config.mjs";
import { escapeText, request } from "./records.js";

const size = bytes => bytes < 1048576 ? Math.ceil(bytes / 1024) + " KB" : (bytes / 1048576).toFixed(1) + " MB";
export const description = doc => doc.filename + " · " + size(doc.size) + " · " + doc.pages +
  (doc.pages === 1 ? " page · v" : " pages · v") + doc.version;
export function previewLink(record) {
  return `<a href="/admin/resources/${record.id}/document" target="_blank" rel="noopener">Preview PDF</a>`;
}

export function documentFields(record) {
  return `<section class="card stack" id="document">
    <h2>Document</h2>
    ${record.document ? `<p data-attached>${escapeText(description(record.document))}</p>
      <div class="row">${previewLink(record)}
      ${record.status === "Draft" ? '<button type="button" class="reset" data-remove>Remove PDF</button>' : ""}</div>` : ""}
    <div class="stack" data-picker>
      <label class="dropzone">${icon("upload")}<strong>Choose a PDF or drop it here</strong>
        <small>PDF only · Up to ${size(maxBytes)} · No password protection</small>
        <input type="file" accept=".pdf,application/pdf" aria-label="Choose PDF"></label>
      <div class="stack" data-selection hidden><span class="filename"></span>
        <div class="row">
          <button class="button" value="upload">${record.document ? "Replace PDF" : "Upload PDF"}</button>
          <button class="button secondary" type="button" data-clear>Clear</button>
        </div>
        <small>Uploading saves the draft details first.</small>
      </div>
    </div>
    <label class="row" data-sample><input type="checkbox" name="documentUrl" ${record.documentUrl ? "checked" : ""}> Use approved sample PDF</label>
    <small id="file-info"></small>
    <div class="stack" data-progress hidden>
      <progress max="100" value="0" aria-label="PDF upload"></progress>
      <div class="row"><span role="status"></span><button type="button" class="reset" data-cancel>Cancel upload</button></div>
    </div>
    <p role="alert" class="error" hidden></p>
  </section>`;
}

export function connectUpload(form, record, { edit, run, showDialog }) {
  const panel = form.querySelector("#document");
  const picker = panel.querySelector("[data-picker]");
  const drop = panel.querySelector(".dropzone");
  const input = drop.querySelector("input");
  const selection = panel.querySelector("[data-selection]");
  const sample = form.elements.documentUrl;
  const error = panel.querySelector(".error");
  const progress = panel.querySelector("[data-progress]");
  const cancel = panel.querySelector("[data-cancel]");
  const bar = progress.querySelector("progress");
  const status = progress.querySelector("span");
  const send = selection.querySelector("[value=upload]");
  const remove = panel.querySelector("[data-remove]");
  const locked = record.status !== "Draft";
  let file, uploading = false;

  function availability() {
    const link = form.elements.type.value === "textbooks";
    picker.hidden = locked || link;
    sample.parentElement.hidden = !!record.document || link || !!file || locked;
    if (link) {
      sample.checked = false;
      file = null;
    }
    selection.hidden = !file;
    panel.querySelector("#file-info").textContent = link ? "Uses the catalogue sample textbook link."
      : record.document || file ? "" : sample.checked ? "Sample PDF selected." : "Attach a PDF before publishing.";
  }
  form.addEventListener("change", availability);
  availability();
  function select(files) {
    file = null;
    error.hidden = true;
    if (files.length) {
      const candidate = files[0];
      if (files.length !== 1 || !candidate.size || !/\.pdf$/i.test(candidate.name) ||
          candidate.type !== "application/pdf" || candidate.size > maxBytes) {
        error.textContent = "Choose one nonempty PDF up to " + size(maxBytes) + ".";
        error.hidden = false;
      } else {
        file = candidate;
        selection.querySelector(".filename").textContent = file.name + " · " + size(file.size);
        send.textContent = record.document ? "Replace PDF" : "Upload PDF";
        form.dispatchEvent(new Event("input"));
      }
    }
    input.value = "";
    availability();
  }
  input.onchange = () => select(input.files);
  drop.ondragover = event => { event.preventDefault(); drop.classList.add("dragging"); };
  drop.ondragleave = () => drop.classList.remove("dragging");
  drop.ondrop = event => {
    event.preventDefault();
    drop.classList.remove("dragging");
    if (!uploading) select(event.dataTransfer.files);
  };
  selection.querySelector("[data-clear]").onclick = () => select([]);
  if (remove) remove.onclick = () => showDialog("<h2>Remove PDF?</h2><p>This detaches the PDF from this draft.</p>",
    () => run(async () => {
      await request("/" + record.id + "/document", "DELETE");
      record.document = undefined;
      panel.querySelector("[data-attached]").remove();
      remove.parentElement.remove();
      form.elements.type.querySelector('option[value="textbooks"]').disabled = false;
      send.textContent = "Upload PDF";
      availability();
      notify("PDF removed");
    }), "Remove PDF");

  function transfer(id) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/v1/admin/resources/" + id + "/document");
      xhr.responseType = "json";
      xhr.timeout = 120000;
      xhr.upload.onprogress = event => {
        if (!event.lengthComputable) return;
        bar.value = Math.floor(100 * event.loaded / event.total);
        status.textContent = bar.value === 100 ? "Validating PDF…" : "Uploading " + bar.value + "%";
        if (bar.value === 100) cancel.disabled = true;
      };
      xhr.onload = () => xhr.status === 201 && xhr.response?.success ? resolve(xhr.response.data)
        : reject(new Error(xhr.response?.error?.message || "Upload failed. Check the document and retry."));
      xhr.onabort = () => reject(new Error("Upload cancelled."));
      xhr.onerror = xhr.ontimeout = () => reject(new Error("Connection interrupted. Check the draft before retrying."));
      const body = new FormData();
      body.append("document", file);
      cancel.onclick = () => xhr.abort();
      cancel.disabled = false;
      xhr.send(body);
    });
  }

  async function upload(save, submit) {
    if (uploading) return;
    uploading = true;
    const controls = [...form.children, ...panel.children].filter(node => node !== panel && node !== progress);
    controls.forEach(node => { node.inert = true; });
    error.hidden = progress.hidden = false;
    error.textContent = "";
    bar.value = 0;
    cancel.disabled = true;
    status.textContent = "Saving draft…";
    try {
      const data = await save();
      record.id = data.id;
      history.replaceState(null, "", "/admin/resources/" + data.id + "/edit");
      status.textContent = "Uploading…";
      const document = await transfer(data.id);
      edit({ ...data, document, documentUrl: null });
      notify("PDF uploaded");
      if (submit) {
        const result = await request("/" + data.id + "/submit-review", "POST", {});
        edit(result.data);
        notify("Submitted for review");
      }
    } catch (reason) {
      error.textContent = reason.message;
      notify(reason.message, "warning");
      send.textContent = "Retry upload";
    } finally {
      progress.hidden = true;
      controls.forEach(node => { node.inert = false; });
      uploading = false;
    }
  }
  return { upload, selected: () => Boolean(file) };
}
