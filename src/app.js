const path = require("node:path");
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const { firebaseSettings } = require("./config/firebase-admin");
const siteRoutes = require("./routes/site.routes");
const authRoutes = require("./routes/auth.routes");
const profileRoutes = require("./routes/student-profile.routes");
const { createStudentProfileRepository } = require("./repositories/student-profile.repository.mjs");
const { createProfileValidator } = require("./middleware/profile-validation");
const { createStudentProfileService } = require("./services/student-profile.service");
const health = require("./routes/health.routes");
const errorHandler = require("./middleware/errorHandler");
const { repository: seed, createCatalogRepository } = require("./repositories/catalog.repository.mjs");
const { createCatalogService } = require("./services/catalog.service");
const catalogRoutes = require("./routes/catalog.routes");
const { apiError } = require("./middleware/academic-validation");
const { createResourceStore } = require("./repositories/resource-management.repository.mjs");
const { createValidator } = require("./middleware/resource-validation");
const { localAccess } = require("./middleware/development-access");
const { createManagementService } = require("./services/resource-management.service");
const { createDocumentStorage } = require("./services/document-storage.service");
const { createDocumentService } = require("./services/document.service");
const { uploadLimit } = require("./middleware/upload-validation");
const documentRoutes = require("./routes/document.routes");
const adminRoutes = require("./routes/admin-resource.routes");
const { createSearchService } = require("./services/search.service");
const searchRoutes = require("./routes/search.routes");

function createApp({ env = process.env.NODE_ENV, enableAdmin = process.env.ENABLE_DEV_ADMIN,
  enableProfiles = process.env.ENABLE_DEV_PROFILES,
  submissionsDirectory,
  uploadMB = process.env.PDF_UPLOAD_LIMIT_MB, directory = path.join(__dirname, "../data/development") } = {}) {
  const app = express();
  if (env) app.set("env", env);
  const development = app.get("env") === "development";
  const firebase = firebaseSettings(development);
  const { emulator } = firebase.client;
  const profilesEnabled = development && emulator && enableProfiles === "true";
  const enabled = development && enableAdmin === "true";
  const resolve = enabled && createValidator(seed);
  const store = enabled && createResourceStore(directory, resolve);
  const repository = enabled ? createCatalogRepository(store, resolve) : seed;
  const catalog = createCatalogService(repository);
  const production = app.get("env") === "production";

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        ...(!production && { "upgrade-insecure-requests": null }),
        "connect-src": ["'self'", ...(emulator ? [emulator] :
          ["https://identitytoolkit.googleapis.com", "https://securetoken.googleapis.com"])],
      },
    },
    strictTransportSecurity: production,
  }));
  if (emulator) {
    app.use(localAccess, apiError);
    app.get("/vendor/firebase-auth-emulator.mjs", (req, res) => {
      res.set("Cache-Control", "no-store").sendFile(path.join(__dirname, "../build/firebase-auth-emulator.mjs"));
    });
  }
  app.get("/js/firebase-config.mjs", (req, res) => {
    res.set("Cache-Control", "no-store").type("js").send("export default " + JSON.stringify(firebase.client) + ";");
  });
  app.use("/api/v1/auth", authRoutes(firebase.verify), apiError);
  const profileValidator = createProfileValidator(seed);
  const studentProfiles = profilesEnabled ? createStudentProfileService(
    createStudentProfileRepository(directory, profileValidator.stored), profileValidator) : null;
  app.use("/api/v1/students/me/profile", profileRoutes(firebase.verify, studentProfiles), apiError);
  if (enabled) {
    const storage = createDocumentStorage(directory);
    const limit = uploadLimit(uploadMB);
    app.use("/api/v1", documentRoutes(createDocumentService(store, storage, resolve), limit));
    app.get("/admin/resources/:id/document", localAccess, (req, res) => {
      res.set("Cache-Control", "no-store").sendFile(path.join(__dirname, "../preview/workspace/document.html"));
    }, apiError);
    app.get("/dev/upload-config.mjs", localAccess, (req, res) => {
      res.type("js").send("export const maxBytes = " + limit + ";");
    }, apiError);
    app.use("/api/v1/admin/resources", localAccess, express.json({ limit: "16kb" }),
      adminRoutes(createManagementService(store, resolve, seed, storage)), apiError);
  }
  app.use("/api/v1/admin", (req, res) => res.status(404).json({
    success: false, error: { code: "ROUTE_NOT_FOUND", message: "API route not found." },
  }));
  app.use("/api", siteRoutes(submissionsDirectory));
  app.use(express.json());
  app.use("/api/health", cors({ methods: ["GET", "HEAD"] }), health);
  app.use("/api/v1/search", searchRoutes(createSearchService(repository, catalog)));
  app.use("/api/v1", catalogRoutes(catalog), apiError);
  app.use("/api", (req, res) => {
    res.status(404).json({ error: "API route not found" });
  });
  app.get("/js/environment.js", (req, res) => {
    res.set("Cache-Control", "no-store").type("js").send(`export const development = ${development};`);
  });
  app.get(["/dashboard", "/profile", "/settings"], (req, res) => {
    res.set("Cache-Control", "private, no-store").sendFile(path.join(__dirname, "../public/pages/student/index.html"));
  });
  if (development) {
    app.use(["/admin", "/dev"], localAccess, apiError);
    app.use("/dev", express.static(path.join(__dirname, "../preview"), { cacheControl: false,
      setHeaders: res => res.setHeader("Cache-Control", "no-store") }));
    app.get(["/admin", "/admin/resources",
      "/admin/resources/new", "/admin/analytics", /^\/admin\/resources\/[a-z0-9-]+\/(edit|preview)\/?$/], (req, res) => {
      res.set("Cache-Control", "no-store");
      if (req.path.startsWith("/admin")) {
        res.append("Content-Security-Policy", "form-action 'none'");
        if (!enabled) return res.type("html").send(`<!doctype html><html lang="en"><meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1"><title>Resource management</title>
          <link rel="stylesheet" href="/css/global.css"><link rel="stylesheet" href="/css/components.css">
          <main class="card stack"><h1>Local management is disabled</h1>
          <p>Set ENABLE_DEV_ADMIN=true in your development environment and restart the server.</p>
          <a href="/">Study resources</a></main></html>`);
      }
      res.sendFile(path.join(__dirname, "../preview/workspace/index.html"));
    });
  }
  // Both browser modules come from one installation. Keep the package tree private.
  const pdfBuild = path.dirname(require.resolve("pdfjs-dist"));
  for (const asset of ["pdf.min.mjs", "pdf.worker.min.mjs"]) {
    app.get("/vendor/pdfjs/" + asset, (req, res) => {
      res.set("Cache-Control", "no-cache").sendFile(path.join(pdfBuild, asset));
    });
  }
  app.get(["/home", "/academics", "/resources", "/about", "/contact"], (req, res) => {
    const route = req.path.replace(/\/$/, "");
    const page = route === "/home" ? "home" : ["/academics", "/resources"].includes(route) ? "academics" : "about";
    res.sendFile(path.join(__dirname, "../public", page + ".html"));
  });
  app.get("/favicon.ico", (req, res) => {
    res.sendFile(path.join(__dirname, "../public/assets/icons/book.svg"));
  });
  app.use(express.static(path.join(__dirname, "../public")));
  app.get(["/login", "/signup", "/forgot-password", "/onboarding", "/parental-consent"], (req, res) => {
    res.set("Cache-Control", "private, no-store");
    res.append("Content-Security-Policy", "form-action 'none'");
    res.sendFile(path.join(__dirname, "../public/pages/auth/index.html"));
  });
  app.get(["/subjects", "/bookmarks", "/recent", "/search", /^\/(?:cbse|icse|isc|maharashtra)\//], async (req, res, next) => {
    const url = req.path.replace(/\/$/, "");
    if (!["/subjects", "/bookmarks", "/recent", "/search"].includes(url) && !await catalog.hasRoute(url)) {
      if (url.endsWith("/preview")) {
        return res.status(404).type("html").send('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Resource unavailable</title><main><h1>Resource unavailable</h1><p>This preview does not exist.</p><a href="/">Return to study resources</a></main></html>');
      }
      return next();
    }
    res.sendFile(path.join(__dirname, "../public/index.html"));
  });
  app.use((req, res) => res.status(404).sendFile(path.join(__dirname, "../public/404.html")));
  app.use(errorHandler);

  return app;
}

module.exports = createApp();
module.exports.createApp = createApp;
