const express = require("express");
const { requireAuth } = require("../middleware/require-auth");
const { validate } = require("../middleware/academic-validation");

module.exports = function authRoutes(verify) {
  const router = express.Router();
  router.use((req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });
  router.get("/me", requireAuth(verify), validate([]), (req, res) => {
    res.json({ success: true, data: req.student });
  });
  return router;
};
