import { academicFields, resolveProfile } from "../services/student-profile.mjs";
import { field, eligibility, choice } from "./fields.js";
import { validate } from "./validation.mjs";
import { authService } from "../services/auth.mjs";
import { authState } from "./states.js";

export function onboard(card, user) {
  const titles = ["Personal information", "Academic profile", "Review your profile"];
  const selection = {};
  let student = user.displayName || "";
  let age = "";
  let step = 0;

  function academics(form) {
    const container = form.querySelector("#academics");
    const fields = academicFields(selection);
    container.innerHTML = fields.map(({ key, label, values }) =>
      choice(key, label, values.map(value => [value, key === "grade" ? "Class " + value : value]))).join("");
    for (const { key } of fields) form.elements[key].value = selection[key] || "";
  }

  function review() {
    const profile = resolveProfile(selection);
    const values = [["Student name", ""], ["Board", profile.board], ["Class", profile.grade],
      ["Stream", profile.track || "Not applicable"], ["Medium", profile.medium]];
    return `<dl class="review">${values.map(([key, value]) =>
      `<div><dt>${key}</dt><dd>${value}</dd></div>`).join("")}</dl>
      <div class="between">
        <button type="button" class="edit" data-step="0">Edit personal info</button>
        <button type="button" class="edit" data-step="1">Edit academics</button>
      </div>`;
  }

  function draw(next) {
    step = next;
    card.innerHTML = `<div class="intro">
      <div class="step-label">Student onboarding · Step ${step + 1} of 3</div>
      <progress max="3" value="${step + 1}" aria-label="Setup progress"></progress>
      <h1 tabindex="-1" id="title">${titles[step]}</h1>
      <p>${["Choose the name to display on your account.",
        "Choose your board to see the available classes and options.",
        "Your name is saved to your account. Academic choices are saved to your student profile."][step]}</p>
    </div>
    <form class="stack" method="post" autocomplete="off" novalidate>
      ${step === 0 ? field("student", "Student name", "text") + eligibility()
        : step === 1 ? '<div class="stack" id="academics"></div>' : review()}
      <div class="between navigation">
        ${step ? '<button type="button" class="button secondary" data-step="' + (step - 1) + '">Back</button>' : ""}
        <button class="button" type="submit">${step === 2 ? "Finish setup" : "Next"}</button>
      </div>
      <div class="response" hidden tabindex="-1"></div>
    </form><button type="button" data-logout>Log out</button>`;
    card.querySelector("[data-logout]").onclick = () => authService.logout().catch(() => {
      card.querySelector(".response").hidden = false;
      card.querySelector(".response").innerHTML = authState("retry");
    });
    const form = card.querySelector("form");
    if (!step) {
      form.elements.student.value = student;
      form.elements.age.value = age;
    } else if (step === 1) academics(form);
    else card.querySelector("dd").textContent = student;
    card.querySelector("h1").focus();
  }

  card.addEventListener("change", event => {
    if (step !== 1) return;
    const input = event.target;
    const fields = academicFields(selection);
    const changed = fields.findIndex(field => field.key === input.name);
    for (const { key } of fields.slice(changed + 1)) delete selection[key];
    selection[input.name] = input.value;
    academics(input.form);
    card.querySelector("form").elements[input.name].focus({ preventScroll: true });
  });
  card.addEventListener("click", event => {
    const target = event.target.closest("[data-step]");
    if (target) draw(Number(target.dataset.step));
  });
  card.addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.target;
    if (card.inert || !validate(form)) return;
    if (step === 0) {
      if (form.elements.age.value === "minor") {
        location.assign("/parental-consent?from=onboarding");
        return;
      }
      student = form.elements.student.value.trim();
      age = form.elements.age.value;
      draw(1);
    } else if (step === 1) {
      if (resolveProfile(selection)) draw(2);
    } else {
      const response = form.querySelector(".response");
      card.inert = true;
      const button = form.querySelector("[type=submit]");
      button.textContent = "Saving…";
      try {
        await authService.finishSetup(user, student, resolveProfile(selection));
        const { store } = await import("../library.js");
        store("profile", resolveProfile(selection).path);
        response.hidden = false;
        response.textContent = "Academic profile saved.";
        return location.replace("/dashboard");
      } catch (error) {
        response.textContent = error.message || "Could not save your profile. Try again.";
        card.inert = false;
        button.textContent = "Finish setup";
      }
      response.hidden = false;
      response.focus();
    }
  });
  draw(0);
}
