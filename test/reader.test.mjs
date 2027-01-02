import { test } from "node:test";
import assert from "node:assert/strict";
import { approvedSource, errorMessage, filename, pageNumber, restorePosition, samplePDF } from "../public/js/pdf-source.mjs";

test("only published PDFs with an exact approved source can be loaded", () => {
  const item = { format: "PDF", published: true, documentUrl: samplePDF };
  assert.equal(approvedSource(item), "/assets/sample.pdf");
  assert.equal(approvedSource({ ...item, published: false }), null);
  assert.equal(approvedSource({ ...item, format: "Link" }), null);
  for (const documentUrl of ["https://example.org/sample.pdf", "//example.org", "data:application/pdf,",
    "javascript:alert(1)", "/assets/other.pdf", samplePDF + "?other=1", undefined]) {
    assert.equal(approvedSource({ ...item, documentUrl }), null);
  }
});

test("download names are bounded, safe and labelled as samples", () => {
  assert.equal(filename("Real Numbers · Study notes"), "real-numbers-study-notes-sample.pdf");
  assert.equal(filename("../../"), "study-guide-sample.pdf");
  assert.match(filename('"<>>:/\\' + "a".repeat(180)), /^[a-z0-9-]{1,90}-sample\.pdf$/);
});

test("direct navigation clamps boundaries and ignores malformed page numbers", () => {
  for (const [input, expected] of [["2", 2], [-3, 1], [1000, 15], ["", 4], ["x", 4], [1.5, 4]]) {
    assert.equal(pageNumber(input, 4, 15), expected);
  }
});

test("reading position belongs to one resource, respects new page counts and ignores bad storage", () => {
  const saved = { id: "/notes", page: 9, zoom: "page" };
  assert.deepEqual(restorePosition(saved, "/notes", 10), { page: 9, zoom: "page" });
  assert.deepEqual(restorePosition(saved, "/other", 10), { page: 1, zoom: "width" });
  assert.deepEqual(restorePosition(saved, "/notes", 2), { page: 1, zoom: "page" });
  for (const zoom of [10, 125, 400, "width"]) {
    assert.equal(restorePosition({ ...saved, zoom }, saved.id, 10).zoom, zoom);
  }
  for (const zoom of [0, 401, Infinity, "auto", {}, null]) {
    assert.equal(restorePosition({ ...saved, zoom }, saved.id, 10).zoom, "width");
  }
});

test("viewer errors are distinct and do not include internal details", () => {
  const names = ["MissingPDFException", "PasswordException", "InvalidPDFException", "UnsupportedDocument",
    "NetworkError", "TimeoutError", "RenderError"];
  const messages = names.map(name => errorMessage({ name, message: "private details" }));
  assert.equal(new Set(messages).size, names.length);
  for (const message of messages) assert.doesNotMatch(message, /private details/);
});
