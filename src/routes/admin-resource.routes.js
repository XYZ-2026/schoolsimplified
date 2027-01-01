const express = require("express");
const { validate } = require("../middleware/academic-validation");
const { transitions } = require("../services/resource-management.service");
const controller = require("../controllers/resource-management.controller");

module.exports = function adminRoutes(service) {
  const router = express.Router();
  const handlers = controller(service);
  router.get("/", validate(["q", "board", "subject", "type", "status", "difficulty", "page", "limit", "sort"],
    [], ["title", "-title", "updatedAt", "-updatedAt", "createdAt", "-createdAt"]), handlers.list);
  router.get("/:id", validate([]), handlers.get);
  router.post("/", validate([]), handlers.write());
  router.patch("/:id", validate([]), handlers.write());
  for (const action of Object.keys(transitions)) router.post("/:id/" + action, validate([]), handlers.write(action));
  return router;
};
