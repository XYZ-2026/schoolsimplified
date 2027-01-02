const { STATUS_CODES } = require("node:http");

module.exports = function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500
    ? error.status
    : 500;

  if (status === 500) console.error(error.stack || "Unexpected server error");
  res.status(status).json({ error: STATUS_CODES[status] || "Bad Request" });
};
