const express = require("express");
const { requireAuth } = require("../middleware/require-auth");
const { validate, ApiError } = require("../middleware/academic-validation");
const controller = require("../controllers/student-profile.controller");

module.exports = function profileRoutes(verify, service) {
  const router = express.Router();
  router.use((req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    if (!service) return next(new ApiError(503, "PROFILE_UNAVAILABLE", "Student profile storage is unavailable in this environment."));
    next();
  });
  router.use(requireAuth(verify), (req, res, next) => {
    if (!req.student.emailVerified) return next(new ApiError(403, "EMAIL_UNVERIFIED", "Verify your email before saving academic preferences."));
    next();
  });
  const handlers = controller(service);
  router.get("/", validate([]), handlers.get);
  router.put("/", validate([]), express.json({ limit: "4kb" }), handlers.save(false));
  router.patch("/", validate([]), express.json({ limit: "4kb" }), handlers.save(true));
  return router;
};
