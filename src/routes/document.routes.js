const express = require("express");
const { validate, apiError } = require("../middleware/academic-validation");
const { localAccess } = require("../middleware/development-access");
const { documentController } = require("../controllers/document.controller");

module.exports = function documentRoutes(service, limit) {
  const router = express.Router();
  const controller = documentController(service, limit);
  const base = "/admin/resources/:id/document";
  router.use(base, localAccess);
  router.post(base, validate([]), controller.upload);
  router.get(base, validate([]), controller.metadata);
  router.get(base + "/preview", validate([]), controller.preview);
  router.delete(base, validate([]), controller.detach);
  router.get("/resources/:id/document", validate([]), controller.deliver);
  router.use(apiError);
  return router;
};
