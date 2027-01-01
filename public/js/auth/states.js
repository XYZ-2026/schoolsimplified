export const states = {
  invalidCredentials: ["error", "The email or password is incorrect. Check both and try again."],
  accountExists: ["error", "This email already has an account. Try logging in."],
  verifyEmail: ["info", "Check your inbox and verify your email to continue."],
  resetRequested: ["success", "If this address has an account, check your inbox for a reset link."],
  creating: ["loading", "Creating your account…"],
  signingIn: ["loading", "Logging in…"],
  requestingReset: ["loading", "Requesting a reset link…"],
  networkError: ["error", "Connection interrupted. Check your network and try again."],
  consentPending: ["info", "Pending parental consent"],
  unavailable: ["error", "Authentication is unavailable. Please try again later."],
  retry: ["error", "We couldn’t complete this request. Please try again."],
  limited: ["error", "Too many attempts. Please wait before trying again."],
  weak: ["error", "Please choose a stronger password."],
  invalidEmail: ["error", "Please enter a valid email address."],
  verifyFailed: ["error", "Your account was created. Please request another verification email."],
  storage: ["error", "Allow browser storage to continue."],
};

export function authState(key) {
  const [type, message] = states[key];
  const role = type === "error" ? "alert" : "status";
  return `<div role="${role}" class="auth-state ${type}">${message}</div>`;
}
