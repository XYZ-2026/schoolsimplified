import { icon } from "../icons.js";

function errorSlot(key) {
  return `<small id="${key}-error" class="error" role="alert" hidden></small>`;
}

// Only fixed labels and catalogue options enter these templates. Form values stay in DOM properties.
export function field(key, label, type, hint = "", placeholder = "") {
  const password = type === "password";
  const action = password ? `<button type="button" class="icon-button reveal" aria-controls="${key}"
    aria-label="Show ${label.toLowerCase()}" data-label="${label.toLowerCase()}">${icon("eye")}</button>` : "";
  return `<div class="field">
    <label for="${key}">${label}</label>
    <div class="entry">
      <input type="${type}" name="${key}" id="${key}" required autocomplete="${key === "email" ? "email" : password ? (location.pathname === "/login" ? "current-password" : "new-password") : "name"}"
        data-required="Enter your ${label.toLowerCase()}." placeholder="${placeholder}"
        aria-describedby="${hint ? key + "-hint " : ""}${key}-error">
      ${action}
    </div>
    ${hint ? `<small id="${key}-hint">${hint}</small>` : ""}
    ${errorSlot(key)}
  </div>`;
}

export function choice(key, label, options) {
  return `<div class="field">
    <label for="${key}">${label}</label>
    <select name="${key}" id="${key}" required aria-describedby="${key}-error"
      data-required="Select your ${label.toLowerCase()}.">
      <option value="">Select ${label.toLowerCase()}</option>
      ${options.map(([value, text]) => `<option value="${value}">${text}</option>`).join("")}
    </select>${errorSlot(key)}
  </div>`;
}

export function eligibility() {
  return `${choice("age", "Age group", [["minor", "Under 18"], ["adult", "18 or older"]])}
    <p class="auth-state" id="minor-note" role="status" hidden>Parental consent is required. Continue to review the next steps with a parent or guardian.</p>`;
}

export function acknowledgement() {
  return `<div class="stack">
    <label class="check"><input type="checkbox" name="terms" id="terms" required aria-describedby="terms-error">
      <span>I acknowledge the Terms of Service and Privacy Notice.</span></label>
    ${errorSlot("terms")}
  </div>`;
}
