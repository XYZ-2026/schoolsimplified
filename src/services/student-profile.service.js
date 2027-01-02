const { ApiError } = require("../middleware/academic-validation");
const { fields, validateBody } = require("../middleware/profile-validation");

function createStudentProfileService(repository, validator) {
  async function get(project, uid) {
    return await repository.get(project, uid) || { onboardingComplete: false, profileId: null };
  }
  async function save(project, uid, body, partial) {
    validateBody(body, partial);
    return repository.transact(project, uid, async previous => {
      if (partial && !previous) throw new ApiError(409, "PROFILE_INCOMPLETE", "Complete onboarding first.");
      const preferences = Object.fromEntries(fields.map(key => [key,
        Object.hasOwn(body, key) ? body[key] : previous?.[key]]));
      const profileId = await validator.resolve(preferences);
      const now = new Date().toISOString();
      return { uid, projectId: project, ...preferences, profileId, onboardingComplete: true,
        createdAt: previous?.createdAt || now, updatedAt: now };
    });
  }
  return { get, save };
}
module.exports = { createStudentProfileService };
