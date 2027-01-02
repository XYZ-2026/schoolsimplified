const { ApiError } = require("./academic-validation");

const invalid = new Set(["auth/argument-error", "auth/invalid-id-token", "auth/id-token-expired",
  "auth/id-token-revoked", "auth/user-disabled", "auth/user-not-found"]);

function requireAuth(verify) {
  return async (req, res, next) => {
    const unauthorized = () => {
      res.set("WWW-Authenticate", "Bearer");
      next(new ApiError(401, "UNAUTHORIZED", "A valid Firebase ID token is required."));
    };
    const match = /^Bearer ([\w-]+\.[\w-]+\.[\w-]*)$/i.exec(req.get("authorization") || "");
    if (!match) return unauthorized();
    // Reject malformed segments even when the verifier is offline. Only the SDK supplies identity.
    try {
      for (const part of match[1].split(".").slice(0, 2)) {
        const value = JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
        if (!value || typeof value !== "object" || Array.isArray(value)) return unauthorized();
      }
    } catch { return unauthorized(); }
    try {
      const claims = await verify(match[1]);
      req.firebaseProject = claims.aud;
      req.student = { uid: claims.uid, email: claims.email || null, displayName: claims.name || null,
        emailVerified: claims.email_verified === true };
      next();
    } catch (error) {
      if (invalid.has(error.code)) return unauthorized();
      next(new ApiError(503, "AUTH_UNAVAILABLE", "Account verification is unavailable."));
    }
  };
}
module.exports = { requireAuth };
