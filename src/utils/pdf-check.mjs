import { parentPort, workerData } from "node:worker_threads";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

// Parse off the HTTP thread. Reject truncated files even if PDF.js could repair them.
async function inspect() {
  const bytes = await readFile(workerData);
  if (!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(bytes.subarray(0, 10).toString("latin1"))) return;
  const trailer = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(bytes.subarray(-2048).toString("latin1"));
  if (!trailer || !/^(xref\b|\d+\s+\d+\s+obj\b)/.test(bytes.toString("latin1", +trailer[1], +trailer[1] + 64))) return;
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const task = getDocument({ data: new Uint8Array(bytes), useWasm: false, enableXfa: false,
    isEvalSupported: false, stopAtErrors: true, verbosity: 0, maxImageSize: 24000000 });
  try {
    const pdf = await task.promise;
    const { info } = await pdf.getMetadata();
    if (!pdf.numPages || info.EncryptFilterName || info.IsXFAPresent || await pdf.getJSActions() ||
        await pdf.hasJSActions() || await pdf.getAttachments()) return;
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      if (await page.getJSActions()) return;
      await page.getOperatorList();
      page.cleanup();
    }
    return { sha256, pages: pdf.numPages };
  } finally {
    await task.destroy();
  }
}

parentPort.postMessage(await inspect().catch(() => null));
