/**
 * school.collegesimplified — Lightweight Node.js Server
 * Zero external dependencies. Serves clean multi-page HTML/CSS/JS
 * and exposes simple JSON API endpoints for dynamic content & forms.
 */

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_FILE = path.join(__dirname, "data", "site-data.json");
const SUBMISSIONS_DIR = path.join(__dirname, "data", "submissions");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

const ROUTE_MAP = {
  "/": "index.html",
  "/home": "index.html",
  "/academics": "academics.html",
  "/resources": "academics.html",
  "/about": "about.html",
  "/contact": "about.html",
};

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

function readSiteData() {
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    return JSON.parse(raw);
  } catch (err) {
    console.error("Failed to read site-data.json:", err.message);
    return { announcements: [], resources: [], events: [] };
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function collectJsonBody(req, maxBytes = 16 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];

    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });

    req.on("error", reject);
  });
}

function appendSubmission(filename, entry) {
  fs.mkdirSync(SUBMISSIONS_DIR, { recursive: true });
  const filePath = path.join(SUBMISSIONS_DIR, filename);
  let records = [];

  if (fs.existsSync(filePath)) {
    try {
      records = JSON.parse(fs.readFileSync(filePath, "utf8"));
      if (!Array.isArray(records)) records = [];
    } catch {
      records = [];
    }
  }

  records.push(entry);
  fs.writeFileSync(filePath, JSON.stringify(records, null, 2), "utf8");
}

function isValidEmail(email) {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function serveFile(res, filePath, statusCode = 200) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (statusCode === 200) {
        return serveNotFound(res);
      }
      res.writeHead(500, { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Internal Server Error");
    }

    const cacheControl = ext === ".html" ? "no-cache" : "public, max-age=3600";
    res.writeHead(statusCode, {
      ...SECURITY_HEADERS,
      "Content-Type": contentType,
      "Cache-Control": cacheControl,
    });
    res.end(content);
  });
}

function serveNotFound(res) {
  const notFoundPath = path.join(PUBLIC_DIR, "404.html");
  if (fs.existsSync(notFoundPath)) {
    return serveFile(res, notFoundPath, 404);
  }
  res.writeHead(404, { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
  res.end("404 — Page Not Found");
}

async function handleApi(req, res, urlObj) {
  const { pathname, searchParams } = urlObj;

  if (req.method === "GET" && pathname === "/api/health") {
    return sendJson(res, 200, {
      status: "ok",
      service: "school.collegesimplified",
      timestamp: new Date().toISOString(),
    });
  }

  if (req.method === "GET" && pathname === "/api/announcements") {
    const data = readSiteData();
    const category = (searchParams.get("category") || "").trim().toLowerCase();
    const items = category && category !== "all"
      ? data.announcements.filter((a) => a.category.toLowerCase() === category)
      : data.announcements;
    return sendJson(res, 200, { items, total: items.length });
  }

  if (req.method === "GET" && pathname === "/api/events") {
    const data = readSiteData();
    return sendJson(res, 200, { items: data.events, total: data.events.length });
  }

  if (req.method === "GET" && pathname === "/api/subjects") {
    const data = readSiteData();
    const subjects = Array.isArray(data.subjects) ? data.subjects : [];
    const slug = (searchParams.get("id") || "").trim().toLowerCase();
    const query = (searchParams.get("q") || "").trim().toLowerCase();

    const items = subjects.filter((s) => {
      const matchId = !slug || s.id.toLowerCase() === slug;
      const matchQuery =
        !query ||
        s.name.toLowerCase().includes(query) ||
        s.intro.toLowerCase().includes(query) ||
        (Array.isArray(s.topics) && s.topics.some((t) => t.toLowerCase().includes(query)));
      return matchId && matchQuery;
    });

    return sendJson(res, 200, { items, total: items.length });
  }

  if (req.method === "GET" && pathname === "/api/resources") {
    const data = readSiteData();
    const grade = (searchParams.get("grade") || "").trim().toLowerCase();
    const subject = (searchParams.get("subject") || "").trim().toLowerCase();
    const query = (searchParams.get("q") || "").trim().toLowerCase();

    const items = data.resources.filter((item) => {
      const matchGrade = !grade || grade === "all" || item.grade.toLowerCase() === grade;
      const matchSubject = !subject || subject === "all" || item.subject.toLowerCase() === subject;
      const matchQuery =
        !query ||
        item.title.toLowerCase().includes(query) ||
        item.subject.toLowerCase().includes(query) ||
        item.type.toLowerCase().includes(query) ||
        item.summary.toLowerCase().includes(query);
      return matchGrade && matchSubject && matchQuery;
    });

    return sendJson(res, 200, { items, total: items.length });
  }

  if (req.method === "POST" && pathname === "/api/contact") {
    try {
      const body = await collectJsonBody(req);
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim();
      const role = String(body.role || "Student").trim();
      const topic = String(body.topic || "General Inquiry").trim();
      const message = String(body.message || "").trim();

      if (name.length < 2) {
        return sendJson(res, 400, { error: "Please enter your full name." });
      }
      if (!isValidEmail(email)) {
        return sendJson(res, 400, { error: "Please enter a valid email address." });
      }
      if (message.length < 10) {
        return sendJson(res, 400, { error: "Please provide a brief message (at least 10 characters)." });
      }

      const record = {
        id: `inq-${Date.now()}`,
        name,
        email,
        role,
        topic,
        message,
        submittedAt: new Date().toISOString(),
      };

      appendSubmission("inquiries.json", record);
      return sendJson(res, 201, {
        success: true,
        message: "Thank you. Your message has been received by the academic desk.",
        referenceId: record.id,
      });
    } catch (err) {
      return sendJson(res, 400, { error: err.message || "Unable to process request." });
    }
  }

  if (req.method === "POST" && pathname === "/api/newsletter") {
    try {
      const body = await collectJsonBody(req);
      const email = String(body.email || "").trim().toLowerCase();

      if (!isValidEmail(email)) {
        return sendJson(res, 400, { error: "Please provide a valid email address." });
      }

      appendSubmission("newsletter.json", {
        email,
        subscribedAt: new Date().toISOString(),
      });

      return sendJson(res, 201, {
        success: true,
        message: "Subscribed to weekly study briefings and exam alerts.",
      });
    } catch (err) {
      return sendJson(res, 400, { error: err.message || "Unable to process request." });
    }
  }

  return sendJson(res, 404, { error: "API endpoint not found" });
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = decodeURIComponent(urlObj.pathname);

  if (pathname.startsWith("/api/")) {
    return handleApi(req, res, urlObj);
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Method Not Allowed");
  }

  // Clean route mapping (e.g., /academics -> public/academics.html)
  const normalizedPath = pathname.length > 1 && pathname.endsWith("/")
    ? pathname.slice(0, -1)
    : pathname;

  if (Object.prototype.hasOwnProperty.call(ROUTE_MAP, normalizedPath)) {
    return serveFile(res, path.join(PUBLIC_DIR, ROUTE_MAP[normalizedPath]));
  }

  // Safe static asset resolution inside PUBLIC_DIR
  const requestedRelative = path.normalize(normalizedPath).replace(/^(\.\.[/\\])+/, "");
  const candidatePath = path.join(PUBLIC_DIR, requestedRelative);

  if (!candidatePath.startsWith(PUBLIC_DIR)) {
    return serveNotFound(res);
  }

  if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
    return serveFile(res, candidatePath);
  }

  // Fallback for extensionless .html paths
  const htmlCandidate = `${candidatePath}.html`;
  if (fs.existsSync(htmlCandidate) && fs.statSync(htmlCandidate).isFile()) {
    return serveFile(res, htmlCandidate);
  }

  return serveNotFound(res);
});

server.listen(PORT, HOST, () => {
  const displayHost = HOST === "0.0.0.0" ? "localhost" : HOST;
  console.log(`\n  school.collegesimplified server running`);
  console.log(`  Local:   http://${displayHost}:${PORT}`);
  console.log(`  Pages:   /  |  /academics  |  /about`);
  console.log(`  API:     /api/health  |  /api/announcements  |  /api/resources  |  /api/events  |  /api/subjects\n`);
});

