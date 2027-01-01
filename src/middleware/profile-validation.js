const { ApiError } = require("./academic-validation");

const fields = ["board", "grade", "stream", "medium"];
const fail = message => { throw new ApiError(400, "INVALID_PROFILE", message); };

function validateBody(body, partial) {
  if (!body || typeof body !== "object" || Array.isArray(body) || !Object.keys(body).length
    || Object.keys(body).some(key => !fields.includes(key))
    || (!partial && fields.some(key => !Object.hasOwn(body, key)))) {
    fail("Provide only board, grade, stream and medium. All four are required for setup.");
  }
  for (const [key, value] of Object.entries(body)) {
    if (key === "grade" ? !Number.isInteger(value) : typeof value !== "string" || value.length > 100) {
      fail("Invalid academic preference.");
    }
  }
}

function createProfileValidator(catalogue) {
  async function resolve(preferences) {
    const profile = (await catalogue.profiles()).find(p => p.key === preferences.board
      && p.grade === preferences.grade && p.stream === preferences.stream && p.medium === preferences.medium);
    if (!profile) fail("Choose a supported board, class, stream and medium combination.");
    return profile.path;
  }
  async function stored(record) {
    const { uid, projectId, onboardingComplete, createdAt, updatedAt, profileId, ...preferences } = record;
    validateBody(preferences, false);
    if (typeof uid !== "string" || !uid || uid.length > 128 || projectId !== "demo-school-simplified"
      || onboardingComplete !== true || ![createdAt, updatedAt].every(date =>
        typeof date === "string" && Number.isFinite(Date.parse(date)) && new Date(date).toISOString() === date)
      || updatedAt < createdAt || profileId !== await resolve(preferences)) fail("Invalid stored profile.");
  }
  return { resolve, stored };
}

module.exports = { fields, validateBody, createProfileValidator };
