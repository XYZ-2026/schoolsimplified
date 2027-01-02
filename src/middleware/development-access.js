const { ApiError } = require("./academic-validation");

function localAccess(req, res, next) {
  const host = req.get("host");
  const origin = req.get("origin");
  const site = req.get("sec-fetch-site");
  if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress)
    || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/i.test(host)
    || (origin && origin !== req.protocol + "://" + host)
    || (site && !["same-origin", "none"].includes(site))
    || ["forwarded", "x-forwarded-for", "x-forwarded-host", "x-real-ip"].some(key => key in req.headers)) {
    return next(new ApiError(403, "LOCAL_ONLY", "Local development access only."));
  }
  res.set("Cache-Control", "no-store");
  next();
}

module.exports = { localAccess };
