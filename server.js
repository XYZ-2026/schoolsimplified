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
  "/select-class": "select-class.html",
  "/select-board": "select-board.html",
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
    return { announcements: [], resourcesByBoard: { SSC: [], CBSE: [], ICSE: [] }, resources: [], events: [] };
  }
}

const SUPPORTED_BOARDS = ["SSC", "CBSE", "ICSE"];

function extractItemBoards(item) {
  const boards = [];
  if (!item) return boards;
  if (typeof item.board === "string" && item.board.trim()) {
    boards.push(item.board.trim().toUpperCase());
  }
  if (Array.isArray(item.boards)) {
    item.boards.forEach((b) => {
      if (typeof b === "string" && b.trim()) {
        const upper = b.trim().toUpperCase();
        if (!boards.includes(upper)) boards.push(upper);
      }
    });
  }
  return boards;
}

function getAllNormalizedResources(data) {
  const merged = [];
  const seenIds = new Set();

  // 1. Load separate board-wise collections (SSC, CBSE, ICSE, or future boards)
  if (data.resourcesByBoard && typeof data.resourcesByBoard === "object") {
    Object.keys(data.resourcesByBoard).forEach((boardKey) => {
      const collection = data.resourcesByBoard[boardKey];
      if (!Array.isArray(collection)) return;
      const canonicalBoard = boardKey.trim().toUpperCase();

      collection.forEach((item) => {
        if (!item || typeof item !== "object") return;
        const normalized = {
          ...item,
          board: item.board ? String(item.board).trim().toUpperCase() : canonicalBoard,
        };
        if (normalized.id && seenIds.has(normalized.id)) return;
        if (normalized.id) seenIds.add(normalized.id);
        merged.push(normalized);
      });
    });
  }

  // 2. Include existing resources without randomly assigning them a board
  if (Array.isArray(data.resources)) {
    data.resources.forEach((item) => {
      if (!item || typeof item !== "object") return;
      if (item.id && seenIds.has(item.id)) return;
      if (item.id) seenIds.add(item.id);
      const boards = extractItemBoards(item);
      merged.push({
        ...item,
        board: boards.length > 0 ? boards[0] : null,
      });
    });
  }

  return merged;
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

  if (req.method === "GET" && pathname === "/api/resources") {
    const data = readSiteData();
    const allResources = getAllNormalizedResources(data);
    const boardKeys = new Set(SUPPORTED_BOARDS);
    if (data.resourcesByBoard && typeof data.resourcesByBoard === "object") {
      Object.keys(data.resourcesByBoard).forEach((k) => boardKeys.add(k.trim().toUpperCase()));
    }
    const availableBoards = Array.from(boardKeys);

    const grade = (searchParams.get("grade") || "").trim().toLowerCase();
    const board = (searchParams.get("board") || "").trim().toLowerCase();
    const subject = (searchParams.get("subject") || "").trim().toLowerCase();
    const query = (searchParams.get("q") || "").trim().toLowerCase();

    const matchesGrade = (item) =>
      !grade || grade === "all" || String(item.grade || "").trim().toLowerCase() === grade;
    const matchesSubject = (item) =>
      !subject || subject === "all" || String(item.subject || "").trim().toLowerCase() === subject;
    const matchesQuery = (item) =>
      !query ||
      String(item.title || "").toLowerCase().includes(query) ||
      String(item.subject || "").toLowerCase().includes(query) ||
      String(item.type || "").toLowerCase().includes(query) ||
      String(item.summary || "").toLowerCase().includes(query);

    // Grade-scoped pool powers accurate per-board counts
    const gradeScoped = allResources.filter(matchesGrade);
    const byBoard = {};
    availableBoards.forEach((b) => { byBoard[b] = 0; });
    let unassignedCount = 0;

    gradeScoped.forEach((item) => {
      const itemBoards = extractItemBoards(item);
      if (itemBoards.length === 0) {
        unassignedCount += 1;
      } else {
        itemBoards.forEach((b) => {
          byBoard[b] = (byBoard[b] || 0) + 1;
        });
      }
    });

    const byGrade = {};
    allResources.forEach((item) => {
      if (!item.grade) return;
      byGrade[item.grade] = (byGrade[item.grade] || 0) + 1;
    });

    const items = gradeScoped.filter((item) => {
      const itemBoardsLower = extractItemBoards(item).map((b) => b.toLowerCase());
      const matchBoard = !board || board === "all" || itemBoardsLower.includes(board);
      return matchBoard && matchesSubject(item) && matchesQuery(item);
    });

    return sendJson(res, 200, {
      items,
      total: items.length,
      boards: availableBoards,
      counts: {
        all: gradeScoped.length,
        byBoard,
        unassigned: unassignedCount,
        byGrade,
      },
    });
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
  console.log(`  API:     /api/health  |  /api/announcements  |  /api/resources  |  /api/events\n`);
});

