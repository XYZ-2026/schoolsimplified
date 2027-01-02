const express = require("express");
const path = require("node:path");
const fs = require("node:fs/promises");
const { randomUUID } = require("node:crypto");
const { apiError } = require("../middleware/academic-validation");

const dataPath = path.join(__dirname, "../../data/site-data.json");
let queue = Promise.resolve();

function createSiteRoutes(submissionsDirectory = path.join(__dirname, "../../data/submissions")) {
  const router = express.Router();
  const data = async () => JSON.parse(await fs.readFile(dataPath, "utf8"));
  const term = value => typeof value === "string" ? value.trim().toLowerCase() : "";
  const includes = (value, query) => String(value || "").toLowerCase().includes(query);
  function list(name, filter) {
    return async (req, res) => {
      const items = (await data())[name].filter(row => filter(row, req.query));
      res.set("Cache-Control", "no-store").json({ items, total: items.length });
    };
  }
  router.get("/announcements", list("announcements", (row, q) =>
    !term(q.category) || term(q.category) === "all" || term(row.category) === term(q.category)));
  router.get("/events", list("events", () => true));
  router.get("/subjects", list("subjects", (row, q) =>
    (!term(q.id) || term(row.id) === term(q.id)) &&
    (!term(q.q) || [row.name, row.intro, ...(row.topics || [])].some(value => includes(value, term(q.q))))));
  router.get("/resources", list("resources", (row, q) =>
    ["grade", "subject"].every(key => !term(q[key]) || term(q[key]) === "all" || term(row[key]) === term(q[key])) &&
    (!term(q.q) || [row.title,row.subject,row.type,row.summary].some(value => includes(value, term(q.q))))));

  // Preserve the remote inquiry and newsletter endpoints with serialized local writes.
  const emailValid = email => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
  function append(name, entry) {
    const operation = queue.then(async () => {
      const directory = submissionsDirectory;
      await fs.mkdir(directory, { recursive: true });
      const file = path.join(directory, name + ".json");
      let records = [];
      try { records = JSON.parse(await fs.readFile(file, "utf8")); }
      catch (error) { if (error.code !== "ENOENT") throw error; }
      if (!Array.isArray(records)) throw new Error("Invalid submissions file");
      const temporary = path.join(directory, randomUUID() + ".tmp");
      try {
        await fs.writeFile(temporary, JSON.stringify([...records, entry], null, 2), { flag: "wx", flush: true, mode: 0o600 });
        await fs.rename(temporary, file);
      } catch (error) {
        await fs.unlink(temporary).catch(() => {});
        throw error;
      }
    });
    queue = operation.catch(() => {});
    return operation;
  }
  const value = (body, key) => typeof body?.[key] === "string" ? body[key].trim() : "";
  router.post("/contact", express.json({ limit: "16kb" }), async (req, res) => {
    const name = value(req.body,"name"), email = value(req.body,"email"), message = value(req.body,"message");
    const role = value(req.body,"role") || "Student", topic = value(req.body,"topic") || "General Inquiry";
    if (!emailValid(email) || name.length < 2 || name.length > 120 || message.length < 10 || message.length > 4000
      || role.length > 100 || topic.length > 100) return res.status(400).json({ error: "Check your name, email and message." });
    const id = "inq-" + randomUUID();
    await append("inquiries", { id, name, email, role, topic, message, submittedAt: new Date().toISOString() });
    res.status(201).json({ success: true, message: "Thank you. Your message has been received by the academic desk.", referenceId: id });
  });
  router.post("/newsletter", express.json({ limit: "16kb" }), async (req, res) => {
    const email = value(req.body,"email").toLowerCase();
    if (!emailValid(email)) return res.status(400).json({ error: "Please provide a valid email address." });
    await append("newsletter", { email, subscribedAt: new Date().toISOString() });
    res.status(201).json({ success: true, message: "Subscribed to weekly study briefings and exam alerts." });
  });
  router.use(apiError);
  return router;
}

module.exports = createSiteRoutes;
