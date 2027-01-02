const multer = require("multer");
const { ApiError } = require("./academic-validation");

function safeName(raw) {
  const name = typeof raw === "string" ? raw.normalize("NFC") : "";
  if (!/^[\p{L}\p{N}_][\p{L}\p{N}\p{M} _().-]*\.pdf$/iu.test(name) ||
      name.includes("..") || /^(con|prn|aux|nul|com\d|lpt\d)[ .]/i.test(name) ||
      Buffer.byteLength(name) > 180) {
    throw new ApiError(400, "INVALID_FILENAME", "Use a simple PDF filename without paths or special characters.");
  }
  return name;
}

function uploadLimit(value = "25") {
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 100) {
    throw new Error("PDF_UPLOAD_LIMIT_MB must be an integer from 1 to 100.");
  }
  return Number(value) * 1024 * 1024;
}

function receivePDF(limit) {
  const tooLarge = () => new ApiError(413, "FILE_TOO_LARGE", "PDF limit is " + limit / 1048576 + " MB.");
  // Each request has its own server-generated temporary path, including aborted uploads.
  const parse = multer({
    preservePath: true, defParamCharset: "utf8",
    storage: multer.diskStorage({
      destination: (req, file, done) => done(null, req.stage.directory),
      filename: (req, file, done) => done(null, req.stage.name),
    }),
    limits: { files: 1, fields: 0, parts: 1, fileSize: limit, fieldNameSize: 32 },
    fileFilter(req, file, done) {
      if (file.mimetype !== "application/pdf") {
        return done(new ApiError(415, "INVALID_TYPE", "Choose an application/pdf document."));
      }
      try { file.originalname = safeName(file.originalname); }
      catch (error) { return done(error); }
      done(null, true);
    },
  }).single("document");

  return async (req, res, stage) => {
    if (!req.is("multipart/form-data")) throw new ApiError(415, "MULTIPART_REQUIRED", "Send a multipart PDF.");
    if (!req.headers["content-length"]) throw new ApiError(411, "LENGTH_REQUIRED", "Upload size required.");
    if (Number(req.headers["content-length"]) > limit + 16384) throw tooLarge();
    req.stage = stage;
    await new Promise((resolve, reject) => parse(req, res, error => {
      if (error instanceof ApiError) return reject(error);
      if (error?.code === "LIMIT_FILE_SIZE" || req.file?.size > limit) return reject(tooLarge());
      if (error || !req.file?.size) return reject(new ApiError(400, "INVALID_UPLOAD", "Send one nonempty PDF in the document field."));
      resolve();
    }));
    return req.file;
  };
}

module.exports = { safeName, receivePDF, uploadLimit };
