import { brand } from "../layout.js";
import { icon } from "../icons.js";
import { authService, destination } from "../services/auth.mjs";
import { field, eligibility, acknowledgement } from "./fields.js";
import { validate, validateField, failure } from "./validation.mjs";
import { authState } from "./states.js";

const route = location.pathname.split("/")[1];
const page = route === "pages" ? "login" : route;
const titles = {
  login: "Log in", signup: "Create account", "forgot-password": "Reset password",
  onboarding: "Student onboarding", "parental-consent": "Parental consent required",
};

document.title = titles[page] + " | School Simplified";
const root = document.getElementById("access-root");
root.innerHTML = `<header class="access-header">${brand}<a href="/">← Back to home</a></header>
  <main class="access-main">
    <img class="books" src="/assets/images/study-desk.svg" alt="">
    <section class="card stack access-card" aria-labelledby="title"></section>
  </main>`;
const card = root.querySelector(".access-card");

function credentials() {
  const signup = page === "signup";
  const login = page === "login";
  const email = field("email", "Email address", "email", "", "student@example.com");
  const password = field("password", "Password", "password",
    signup ? "At least 8 characters with a letter and a number." : "");
  const options = `<div class="between">
    <label class="check"><input type="checkbox" name="remember">Remember me</label>
    <a href="/forgot-password">Forgot password?</a></div>`;
  const footer = login ? `<div class="stack">
    <div class="separator">or</div>
    <button type="button" class="button secondary" disabled>Continue with Google</button>
    <small class="center">Google sign-in is unavailable. Use your email and password.</small>
    <p class="center">New here? <a href="/signup">Sign up</a></p>
  </div>` : `<p class="center">${signup ? "Already have an account?" : "Remember your password?"} <a href="/login">Log in</a></p>`;
  const closed = signup && !authService.emulator;
  const message = login ? "Sign in to continue learning."
    : signup ? (closed ? "Registration is closed while parental consent protections are being prepared." : "Create an adult test account in the local emulator.")
    : "Enter your email address to request a password reset link.";
  card.innerHTML = `<div class="intro"><h1 id="title">${titles[page]}</h1><p>${message}</p></div>
    <form class="stack" method="post" autocomplete="off" novalidate>
      ${signup ? eligibility() : ""}
      <fieldset class="stack" id="credentials">
        ${signup ? field("fullName", "Full name", "text") : ""}
        ${email}
        ${signup || login ? password : ""}
        ${signup ? field("confirm", "Confirm password", "password") + acknowledgement() : ""}
        ${login ? options : ""}
      </fieldset>
      <button class="button" type="submit">${signup || login ? titles[page] : "Send reset link"}</button>
      <div class="response" tabindex="-1" hidden></div>
    </form>${footer}`;
  const form = card.querySelector("form");
  const response = form.querySelector(".response");
  form.addEventListener("input", () => { response.hidden = true; });
  if (signup) {
    if (closed) {
      form.querySelector("fieldset").hidden = form.querySelector("fieldset").disabled = true;
      form.querySelector("[type=submit]").disabled = true;
    }
    form.elements.age.addEventListener("change", () => {
      const minor = form.elements.age.value === "minor";
      const fields = form.querySelector("fieldset");
      fields.hidden = fields.disabled = minor || closed;
      form.querySelector("[type=submit]").disabled = closed && !minor;
      form.querySelector("[type=submit]").textContent = minor ? "Review consent requirement" : titles.signup;
      if (minor) {
        fields.querySelectorAll(".reveal").forEach(toggle => {
          if (document.getElementById(toggle.getAttribute("aria-controls")).type === "text") toggle.click();
        });
        fields.querySelectorAll("input").forEach(input => {
          input.value = "";
          input.checked = false;
          input.removeAttribute("aria-invalid");
        });
        fields.querySelectorAll(".error").forEach(error => { error.hidden = true; });
      }
    });
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (form.inert) return;
    if (signup && form.elements.age.value === "minor") {
      location.assign("/parental-consent?from=signup");
      return;
    }
    if (closed || !validate(form)) return;
    const values = Object.fromEntries(new FormData(form));
    values.email = values.email.trim();
    if (signup) values.fullName = values.fullName.trim();
    form.inert = true;
    form.setAttribute("aria-busy", "true");
    const button = form.querySelector("[type=submit]");
    const label = button.textContent;
    button.disabled = true;
    button.textContent = signup ? "Creating account…" : login ? "Logging in…" : "Sending…";
    response.hidden = true;
    try {
      if (login || signup) {
        const user = await authService[page](values);
        if (!user.emailVerified) return verification();
        return location.replace(destination(user));
      }
      await authService.reset(values.email);
      response.innerHTML = authState("resetRequested");
    } catch (error) {
      if (signup && authService.current()) return verification("verifyFailed");
      response.innerHTML = authState(failure(error));
    } finally {
      button.disabled = form.inert = false;
      form.removeAttribute("aria-busy");
      button.textContent = label;
      for (const input of form.querySelectorAll("#password, #confirm")) input.value = "";
    }
    response.hidden = false;
    response.focus();
  });
}

function verification(state = "verifyEmail") {
  card.innerHTML = `<h1 id="title">Verify your email</h1><div class="response">${authState(state)}</div>
    <button class="button" data-refresh>I’ve verified my email</button>
    <button class="button secondary" data-resend>Resend email</button>
    <button data-logout>Log out</button>`;
  card.querySelectorAll("button").forEach(button => {
    button.onclick = async () => {
      if (card.inert) return;
      card.inert = true;
      const label = button.textContent;
      button.textContent = "Please wait…";
      try {
        if (button.hasAttribute("data-logout")) return await authService.logout();
        if (button.hasAttribute("data-resend")) await authService.resend();
        else {
          const user = await authService.refresh();
          if (user.emailVerified) return location.replace(destination(user));
        }
        card.querySelector(".response").innerHTML = authState("verifyEmail");
      } catch (error) {
        card.querySelector(".response").innerHTML = authState(failure(error));
      } finally {
        button.textContent = label;
        card.inert = false;
      }
    };
  });
}

function consent() {
  const from = new URLSearchParams(location.search).get("from") === "signup" ? "signup" : "onboarding";
  card.innerHTML = `<h1 id="title">${titles[page]}</h1>
    ${authState("consentPending")}
    <p>Students under 18 need a parent or guardian to approve account setup. This step helps protect student information.</p>
    <label class="field">Parent or guardian email
      <input disabled placeholder="Contact field unavailable" aria-describedby="guardian-info">
    </label>
    <small id="guardian-info">The consent process and wording are awaiting team approval. No contact details are collected and no request has been sent.</small>
    <a class="button" href="/${from}">Return to ${from === "signup" ? "sign up" : "onboarding"}</a>
    <a class="center" href="/">Browse public resources</a>`;
}

card.addEventListener("click", event => {
  const toggle = event.target.closest(".reveal");
  if (!toggle) return;
  const input = document.getElementById(toggle.getAttribute("aria-controls"));
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  toggle.setAttribute("aria-label", (show ? "Hide " : "Show ") + toggle.dataset.label);
  toggle.innerHTML = icon(show ? "hidden" : "eye");
});
card.addEventListener("input", event => {
  const input = event.target;
  if (input.matches('[aria-invalid="true"]')) validateField(input);
  const confirm = input.form?.elements.confirm;
  if (input.name === "password" && confirm?.value) validateField(confirm);
});
card.addEventListener("change", event => {
  if (event.target.name === "age") card.querySelector("#minor-note").hidden = event.target.value !== "minor";
});

const user = authService.current();
if (page === "parental-consent") consent();
else if (page === "forgot-password") credentials();
else if (!user && page === "onboarding") location.replace("/login");
else if (user && !user.emailVerified) verification();
else if (user && page !== "onboarding") location.replace(destination(user));
else if (page === "onboarding") {
  const { showError, showLoading } = await import("../services/academic-api.mjs");
  showLoading(card);
  try {
    const { loadCatalog } = await import("../catalog.mjs");
    const [saved] = await Promise.all([authService.getProfile(user), loadCatalog()]);
    if (saved.onboardingComplete) location.replace("/dashboard");
    else {
      const { onboard } = await import("./onboarding.js");
      authService.observe(next => {
        if (next?.uid !== user.uid) location.replace("/login");
      });
      onboard(card, user);
    }
  } catch (error) {
    showError(card);
    card.querySelector("h1").textContent = "Student profile unavailable";
    card.querySelector("p").textContent = error.message || "Check your connection and try again.";
    const logout = document.createElement("button");
    logout.textContent = "Log out";
    logout.onclick = () => authService.logout();
    card.append(logout);
  }
} else credentials();

// Clear temporary values before a document can be restored from the back-forward cache.
window.addEventListener("pagehide", () => card.replaceChildren());
window.addEventListener("pageshow", event => {
  if (event.persisted) location.reload();
});
