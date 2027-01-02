const router = require("express").Router();
const { version } = require("../../package.json");

router.get("/", (req, res) => {
  res.json({ status: "ok", service: "Academic Resource Portal", version });
});

module.exports = router;
