const express = require("express");
const { ApiError, validate } = require("../middleware/academic-validation");
const catalogController = require("../controllers/catalog.controller");

module.exports = function catalogRoutes(service) {
  const router = express.Router();
  const controller = catalogController(service);
  const base = ["board", "class"];
  const profile = [...base, "stream", "medium"];
  const subject = [...profile, "subject"];
  router.get("/boards", validate([]), controller.boards);
  router.get("/boards/:boardId/classes", validate([]), controller.classes);
  router.get("/curriculum/streams", validate(base, base), controller.streams);
  router.get("/curriculum/mediums", validate([...base, "stream"], base), controller.mediums);
  router.get("/subjects", validate(profile), controller.subjects);
  router.get("/chapters", validate(subject, ["subject"]), controller.chapters);
  router.get("/chapters/:chapterId", validate(subject), controller.chapters);
  router.get("/resource-types", validate([]), controller.types);
  router.get("/resources", validate([...subject, "chapter", "type", "difficulty", "academicYear",
    "page", "limit", "sort", "view"]), controller.resources);
  router.get("/resources/:resourceId", validate([]), controller.resource);
  router.use((req, res, next) => next(new ApiError(404, "ROUTE_NOT_FOUND", "API route not found.")));
  return router;
};
