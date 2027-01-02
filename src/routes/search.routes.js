const express = require("express");
const controller = require("../controllers/search.controller");
const { validate, invalid } = require("../middleware/academic-validation");

module.exports = function searchRoutes(service) {
  const router = express.Router();
  const handlers = controller(service);
  const shared = ["q", "board", "class", "stream", "medium", "subject", "chapter", "type", "difficulty", "year", "limit"];
  router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  router.get("/", validate([...shared, "page", "sort"], [], ["relevance", "title", "-title", "type"]), handlers.search);
  router.get("/suggestions", validate(shared, ["q"]), (req, res, next) => {
    if (req.filters.limit > 10) invalid("Choose at most 10 suggestions.");
    next();
  }, handlers.suggestions);
  return router;
};
