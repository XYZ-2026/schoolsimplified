const { pipeline } = require("node:stream/promises");
const { ApiError } = require("../middleware/academic-validation");
const { receivePDF } = require("../middleware/upload-validation");

function documentController(service, limit) {
  const receive = receivePDF(limit);
  let active = 0;
  async function upload(req, res) {
    if (active >= 2) throw new ApiError(429, "UPLOAD_BUSY", "Two uploads are already running. Retry shortly.");
    active++;
    try {
      const data = await service.attach(req.params.id, stage => receive(req, res, stage), () => res.destroyed);
      res.status(201).json({ success: true, data });
    } finally {
      active--;
    }
  }

  const stream = publicRead => async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    const { handle, size, filename } = await service.open(req.params.id, publicRead);
    try {
      const ranges = req.range(size);
      res.set("Accept-Ranges", "bytes");
      if (ranges === -1 || ranges === -2) {
        return res.status(416).set("Content-Range", "bytes */" + size).end();
      }
      let start = 0, end = size - 1;
      if (ranges?.type === "bytes" && ranges.length === 1) {
        ({ start, end } = ranges[0]);
        res.status(206).set("Content-Range", `bytes ${start}-${end}/${size}`);
      }
      const encoded = encodeURIComponent(filename).replaceAll("(", "%28").replaceAll(")", "%29");
      res.set({
        "Content-Type": "application/pdf", "Content-Length": String(end - start + 1),
        "Content-Disposition": `inline; filename="document.pdf"; filename*=UTF-8''${encoded}`,
        "X-Content-Type-Options": "nosniff",
      });
      res.append("Content-Security-Policy", "sandbox; default-src 'none'");
      if (req.method === "HEAD") return res.end();
      await pipeline(handle.createReadStream({ start, end, autoClose: false }), res);
    } finally {
      await handle.close();
    }
  };
  return {
    upload, preview: stream(false), deliver: stream(true),
    metadata: async (req, res) => res.json({ success: true, data: await service.metadata(req.params.id) }),
    detach: async (req, res) => {
      await service.detach(req.params.id);
      res.json({ success: true, data: null });
    },
  };
}

module.exports = { documentController };
