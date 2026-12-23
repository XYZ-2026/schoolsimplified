/**
 * school.collegesimplified — Progressive Enhancement Script
 * Keeps HTML & CSS primary while wiring interactive controls to the Node.js API.
 */

(function () {
  "use strict";

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDate(isoDate) {
    if (!isoDate) return "";
    const date = new Date(`${isoDate}T00:00:00`);
    if (Number.isNaN(date.getTime())) return isoDate;
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  /* ------------------------------------------------------------------------
     Mobile Navigation Toggle
     ------------------------------------------------------------------------ */
  const navToggle = document.querySelector("[data-nav-toggle]");
  const siteNav = document.querySelector("[data-site-nav]");

  if (navToggle && siteNav) {
    navToggle.addEventListener("click", () => {
      const isOpen = siteNav.classList.toggle("is-open");
      navToggle.setAttribute("aria-expanded", String(isOpen));
    });
  }

  /* ------------------------------------------------------------------------
     Home Page: Upcoming Events & Announcements from Node API
     ------------------------------------------------------------------------ */
  const eventsContainer = document.querySelector("[data-events-list]");
  if (eventsContainer) {
    fetch("/api/events")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Failed"))))
      .then((data) => {
        if (!Array.isArray(data.items) || data.items.length === 0) return;
        eventsContainer.innerHTML = data.items
          .map(
            (ev) => `
            <li class="schedule-item">
              <div class="schedule-date">${escapeHtml(ev.date)}<small>${escapeHtml(ev.day)}</small></div>
              <div>
                <p class="schedule-title">${escapeHtml(ev.title)}</p>
                <span class="schedule-tag">${escapeHtml(ev.category)}</span>
              </div>
            </li>`
          )
          .join("");
      })
      .catch(() => {
        // Fallback static HTML remains visible
      });
  }

  const noticesContainer = document.querySelector("[data-announcements-list]");
  if (noticesContainer) {
    fetch("/api/announcements")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Failed"))))
      .then((data) => {
        if (!Array.isArray(data.items) || data.items.length === 0) return;
        noticesContainer.innerHTML = data.items
          .map(
            (item) => `
            <article class="notice-row">
              <div class="notice-date">${escapeHtml(formatDate(item.date))}</div>
              <div>
                <span class="badge ${item.pinned ? "badge--red" : ""}">${escapeHtml(
                  item.pinned ? `Pinned · ${item.category}` : item.category
                )}</span>
                <h3 class="notice-title">${escapeHtml(item.title)}</h3>
                <p class="notice-summary">${escapeHtml(item.summary)}</p>
              </div>
              <a class="arrow-link" href="/academics#resources">Details <span aria-hidden="true">&rarr;</span></a>
            </article>`
          )
          .join("");
      })
      .catch(() => {
        // Fallback static HTML remains visible
      });
  }

  /* ------------------------------------------------------------------------
     Academics Page: Live Resource Search & Grade/Subject Filter
     ------------------------------------------------------------------------ */
  const resourceGrid = document.querySelector("[data-resource-grid]");
  const resourceCount = document.querySelector("[data-resource-count]");
  const searchInput = document.querySelector("[data-resource-search]");
  const subjectSelect = document.querySelector("[data-resource-subject]");
  const gradeButtons = document.querySelectorAll("[data-grade-filter]");

  const modalBackdrop = document.querySelector("[data-modal-backdrop]");
  const modalTitle = document.querySelector("[data-modal-title]");
  const modalMeta = document.querySelector("[data-modal-meta]");
  const modalSummary = document.querySelector("[data-modal-summary]");
  const modalClose = document.querySelector("[data-modal-close]");

  let activeGrade = "all";
  let lastResources = [];

  function openResourceModal(resource) {
    if (!modalBackdrop || !resource) return;
    modalTitle.textContent = resource.title;
    modalMeta.textContent = `${resource.grade} · ${resource.subject} · ${resource.type} (${resource.format})`;
    modalSummary.textContent = resource.summary;
    modalBackdrop.hidden = false;
    if (modalClose) modalClose.focus();
  }

  function closeResourceModal() {
    if (modalBackdrop) modalBackdrop.hidden = true;
  }

  if (modalClose) {
    modalClose.addEventListener("click", closeResourceModal);
  }
  if (modalBackdrop) {
    modalBackdrop.addEventListener("click", (e) => {
      if (e.target === modalBackdrop) closeResourceModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modalBackdrop.hidden) closeResourceModal();
    });
  }

  function renderResources(items) {
    if (!resourceGrid) return;
    lastResources = items;

    if (resourceCount) {
      resourceCount.textContent = `Showing ${items.length} ${items.length === 1 ? "resource" : "resources"}`;
    }

    if (items.length === 0) {
      resourceGrid.innerHTML = `
        <div class="empty-state">
          <p style="margin:0 0 8px;color:#0a0a0a;font-weight:600;">No matching resources found</p>
          <p style="margin:0;font-size:14px;">Try clearing your search term or selecting a different grade or subject.</p>
        </div>`;
      return;
    }

    resourceGrid.innerHTML = items
      .map(
        (item) => `
        <article class="card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:14px;">
            <span class="badge badge--red">${escapeHtml(item.grade)}</span>
            <span class="text-muted" style="font-size:12px;">${escapeHtml(item.updated)}</span>
          </div>
          <h3 class="card__title">${escapeHtml(item.title)}</h3>
          <p class="card__body">${escapeHtml(item.summary)}</p>
          <div class="card__footer">
            <span class="text-muted" style="font-size:12.5px;">${escapeHtml(item.subject)} · ${escapeHtml(item.format)}</span>
            <button type="button" class="btn btn--outline btn--sm" data-preview-id="${escapeHtml(item.id)}">Preview</button>
          </div>
        </article>`
      )
      .join("");
  }

  async function fetchResources() {
    if (!resourceGrid) return;
    const params = new URLSearchParams();
    if (activeGrade && activeGrade !== "all") params.set("grade", activeGrade);
    if (subjectSelect && subjectSelect.value !== "all") params.set("subject", subjectSelect.value);
    if (searchInput && searchInput.value.trim()) params.set("q", searchInput.value.trim());

    try {
      const res = await fetch(`/api/resources?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load resources");
      const data = await res.json();
      renderResources(data.items || []);
    } catch {
      resourceGrid.innerHTML = `<div class="empty-state">Unable to load resources right now. Ensure the Node.js server is running.</div>`;
    }
  }

  if (resourceGrid) {
    fetchResources();

    gradeButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeGrade = btn.getAttribute("data-grade-filter") || "all";
        gradeButtons.forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
        fetchResources();
      });
    });

    if (subjectSelect) {
      subjectSelect.addEventListener("change", fetchResources);
    }

    if (searchInput) {
      let timer;
      searchInput.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(fetchResources, 180);
      });
    }

    resourceGrid.addEventListener("click", (e) => {
      const trigger = e.target.closest("[data-preview-id]");
      if (!trigger) return;
      const id = trigger.getAttribute("data-preview-id");
      const found = lastResources.find((r) => r.id === id);
      openResourceModal(found);
    });
  }

  /* ------------------------------------------------------------------------
     FAQ Accordion
     ------------------------------------------------------------------------ */
  const faqTriggers = document.querySelectorAll(".faq-question");
  faqTriggers.forEach((trigger) => {
    trigger.addEventListener("click", () => {
      const expanded = trigger.getAttribute("aria-expanded") === "true";
      const panelId = trigger.getAttribute("aria-controls");
      const panel = panelId ? document.getElementById(panelId) : null;

      trigger.setAttribute("aria-expanded", String(!expanded));
      if (panel) panel.hidden = expanded;
    });
  });

  /* ------------------------------------------------------------------------
     Newsletter Subscription Form
     ------------------------------------------------------------------------ */
  const newsletterForm = document.querySelector("[data-newsletter-form]");
  if (newsletterForm) {
    const statusBox = newsletterForm.parentElement.querySelector("[data-newsletter-status]");
    newsletterForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const emailField = newsletterForm.querySelector('input[type="email"]');
      const submitBtn = newsletterForm.querySelector('button[type="submit"]');
      if (!emailField) return;

      if (submitBtn) submitBtn.disabled = true;
      try {
        const res = await fetch("/api/newsletter", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: emailField.value.trim() }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Subscription failed.");

        if (statusBox) {
          statusBox.hidden = false;
          statusBox.className = "form-status form-status--success";
          statusBox.textContent = data.message;
        }
        newsletterForm.reset();
      } catch (err) {
        if (statusBox) {
          statusBox.hidden = false;
          statusBox.className = "form-status form-status--error";
          statusBox.textContent = err.message;
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }

  /* ------------------------------------------------------------------------
     Contact / Inquiry Form (POST /api/contact)
     ------------------------------------------------------------------------ */
  const contactForm = document.querySelector("[data-contact-form]");
  if (contactForm) {
    const statusBox = contactForm.querySelector("[data-contact-status]");
    contactForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const submitBtn = contactForm.querySelector('button[type="submit"]');
      const formData = new FormData(contactForm);
      const payload = Object.fromEntries(formData.entries());

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Sending...";
      }

      try {
        const res = await fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not send message.");

        if (statusBox) {
          statusBox.hidden = false;
          statusBox.className = "form-status form-status--success";
          statusBox.textContent = `${data.message} Reference ID: ${data.referenceId}`;
        }
        contactForm.reset();
      } catch (err) {
        if (statusBox) {
          statusBox.hidden = false;
          statusBox.className = "form-status form-status--error";
          statusBox.textContent = err.message;
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Send message";
        }
      }
    });
  }

  /* ------------------------------------------------------------------------
     Dynamic Footer Year
     ------------------------------------------------------------------------ */
  const yearEl = document.querySelector("[data-current-year]");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }
})();

