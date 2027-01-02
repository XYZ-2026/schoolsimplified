export function passwordError(value) {
  if ([...value].length < 8 || !/\p{L}/u.test(value) || !/\p{N}/u.test(value)) {
    return "Use at least 8 characters, including a letter and a number.";
  }
  return "";
}

export function fieldError(input) {
  const { name, value, form } = input;
  if (input.type === "checkbox") return input.checked ? "" : "Acknowledge the terms and privacy notice to continue.";
  if (!value.trim()) return name === "confirm" ? "Confirm your password." : input.dataset.required;
  if (name === "email" && (input.validity.typeMismatch || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))) {
    return "Enter a valid email address, such as student@example.com.";
  }
  if (name === "password" && form.elements.confirm) return passwordError(value);
  if (name === "confirm" && value !== form.elements.password.value) return "Passwords do not match.";
  return "";
}

export function validateField(input) {
  const message = fieldError(input);
  const error = document.getElementById(input.id + "-error");
  error.textContent = message;
  error.hidden = !message;
  input.setAttribute("aria-invalid", String(Boolean(message)));
  return !message;
}

export function validate(form) {
  const invalid = [...form.querySelectorAll(":required:enabled")].filter(input => !validateField(input));
  invalid[0]?.focus();
  return !invalid.length;
}

export function failure(error) {
  switch (error.code) {
    case "auth/wrong-password": case "auth/user-not-found": case "auth/invalid-login-credentials":
    case "auth/user-disabled": case "auth/invalid-credential": return "invalidCredentials";
    case "auth/email-already-in-use": return "accountExists";
    case "auth/weak-password": case "auth/password-does-not-meet-requirements": return "weak";
    case "auth/network-request-failed": return "networkError";
    case "auth/invalid-email": return "invalidEmail";
    case "auth/too-many-requests": return "limited";
    case "auth/web-storage-unsupported": return "storage";
    case "auth/configuration-not-found": case "auth/operation-not-allowed":
    case "auth/invalid-api-key": case "auth/admin-restricted-operation": return "unavailable";
    default: return error.name === "SecurityError" ? "storage" : "retry";
  }
}
