require("dotenv").config({ quiet: true });
const app = require("./src/app");

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error("PORT must be an integer between 0 and 65535");
}

const localAdmin = app.get("env") === "development" && process.env.ENABLE_DEV_ADMIN === "true";
const localOnly = localAdmin || process.env.FIREBASE_AUTH_EMULATOR_HOST;
const server = app.listen(port, localOnly ? "127.0.0.1" : process.env.HOST || "0.0.0.0", (error) => {
  if (error) {
    console.error(`Cannot listen on port ${port}: ${error.message}`);
    process.exitCode = 1;
    return;
  }
  console.log(`Academic Resource Portal listening on port ${server.address().port}`);
});

function shutdown() {
  console.log("Closing HTTP server");
  server.close((error) => {
    process.exitCode = error ? 1 : 0;
  });
  server.closeIdleConnections?.();
  setTimeout(() => process.exit(1), 10000).unref();
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
