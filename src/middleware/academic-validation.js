class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function invalid(message) {
  throw new ApiError(400, "INVALID_QUERY", message);
}

function validate(allowed, required = [], sorts = ["default", "title", "-title", "type", "-type", "id", "-id"]) {
  return (req, res, next) => {
    const query = Object.create(null);
    // Parse the raw query to catch duplicate keys and keys the Express parser could truncate.
    const params = new URLSearchParams(req.originalUrl.split("?").slice(1).join("?"));
    for (const [key, value] of params) {
      if (!allowed.includes(key)) invalid("Unsupported query parameter.");
      if (key === "q") {
        if (key in query || value.length > 120 || /[\x00-\x1f\x7f\uFFFD]/.test(value)) {
          invalid("Enter a single search of up to 120 characters.");
        }
        query.q = value.trim().replace(/\s+/gu, " ");
        continue;
      }
      if (key in query || !value || value.trim() !== value || value.length > 240 || /[\x00-\x1f\x7f]/.test(value)) {
        invalid("Invalid or repeated query parameter.");
      }
      query[key] = value;
    }
    for (const key of required) if (!query[key]) invalid("Missing required parameter: " + key);
    if (query.class) {
      if (!/^(?:class-)?(?:[1-9]|1[0-2])$/.test(query.class)) invalid("Invalid class.");
      query.class = Number(query.class.replace("class-", ""));
    }
    if (query.medium) query.medium = query.medium.toLowerCase();
    if (query.difficulty) {
      const value = ["Easy", "Intermediate", "Advanced"].find(level => level.toLowerCase() === query.difficulty.toLowerCase());
      if (!value) invalid("Invalid difficulty.");
      query.difficulty = value;
    }
    const yearField = allowed.includes("year") ? "year" : "academicYear";
    if (query[yearField]) {
      const value = query[yearField];
      if (!/^\d{4}(-\d{2})?$/.test(value)) invalid("Invalid academic year.");
      const year = Number(value.slice(0, 4));
      const normalized = year + "-" + String(year + 1).slice(-2);
      if (year < 1000 || (value.length > 4 && value !== normalized)) invalid("Invalid academic year.");
      query[yearField] = normalized;
    }
    for (const [key, max] of [["page", 1000000], ["limit", 100]]) {
      if (query[key]) {
        if (!/^[1-9]\d*$/.test(query[key]) || Number(query[key]) > max) invalid("Invalid " + key + ".");
        query[key] = Number(query[key]);
      }
    }
    if (query.sort && !sorts.includes(query.sort)) invalid("Invalid sort.");
    if (query.view && query.view !== "summary") invalid("Invalid view.");
    for (const value of [query.subject, query.chapter, req.params.chapterId, req.params.resourceId]) {
      if (value && (value.length > 240 || !/^\/?[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(value))) invalid("Malformed identifier.");
    }
    req.filters = query;
    next();
  };
}

function apiError(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof ApiError) {
    return res.status(error.status).json({ success: false, error: { code: error.code, message: error.message } });
  }
  const badInput = error.status >= 400 && error.status < 500;
  return res.status(badInput ? error.status : 500).json({ success: false, error: {
    code: badInput ? "INVALID_REQUEST" : "INTERNAL_ERROR",
    message: badInput ? "Invalid request." : "Unable to load academic data.",
  } });
}

module.exports = { ApiError, invalid, validate, apiError };
