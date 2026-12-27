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
     Academics Page: Live Resource Search & Grade/Board/Subject Filter
     ------------------------------------------------------------------------ */
  const resourceGrid = document.querySelector("[data-resource-grid]");
  const resourceCount = document.querySelector("[data-resource-count]");
  const searchInput = document.querySelector("[data-resource-search]");
  const subjectSelect = document.querySelector("[data-resource-subject]");
  const boardSelect = document.querySelector("[data-resource-board]");
  const gradeButtons = document.querySelectorAll("[data-grade-filter]");
  const subjectTileButtons = document.querySelectorAll("[data-subject-tile]");
  const categoryButtons = document.querySelectorAll("[data-category-filter]");
  const selectionBanner = document.querySelector("[data-selection-banner]");
  const activeSelectionLabel = document.querySelector("[data-active-selection-label]");
  const changeSelectionLink = document.querySelector("[data-change-selection-link]");
  const clearSelectionBtn = document.querySelector("[data-clear-selection]");

  const modalBackdrop = document.querySelector("[data-modal-backdrop]");
  const modalTitle = document.querySelector("[data-modal-title]");
  const modalMeta = document.querySelector("[data-modal-meta]");
  const modalSummary = document.querySelector("[data-modal-summary]");
  const modalClose = document.querySelector("[data-modal-close]");

  const STORAGE_GRADE = "ss_selected_grade";
  const STORAGE_BOARD = "ss_selected_board";
  const VALID_GRADES = ["Grade 9", "Grade 10", "Grade 11", "Grade 12"];
  const VALID_BOARDS = ["SSC", "CBSE", "ICSE"];

  function readStored(key) {
    try { return sessionStorage.getItem(key) || ""; } catch { return ""; }
  }

  function writeStored(key, value) {
    try {
      if (value && value !== "all") sessionStorage.setItem(key, value);
      else sessionStorage.removeItem(key);
    } catch { /* ignore storage errors */ }
  }

  function normalizeGrade(value) {
    const raw = String(value || "").trim().toLowerCase();
    if (!raw || raw === "all") return "all";
    const found = VALID_GRADES.find((g) => g.toLowerCase() === raw);
    return found || "all";
  }

  function normalizeBoard(value) {
    const raw = String(value || "").trim().toLowerCase();
    if (!raw || raw === "all") return "all";
    const found = VALID_BOARDS.find((b) => b.toLowerCase() === raw);
    return found || "all";
  }

  function getItemBoards(item) {
    const list = [];
    if (!item) return list;
    if (typeof item.board === "string" && item.board.trim()) list.push(item.board.trim());
    if (Array.isArray(item.boards)) {
      item.boards.forEach((b) => {
        if (typeof b === "string" && b.trim()) list.push(b.trim());
      });
    }
    return list;
  }

  const initialParams = new URLSearchParams(window.location.search);
  let activeGrade = initialParams.has("grade")
    ? normalizeGrade(initialParams.get("grade"))
    : normalizeGrade(readStored(STORAGE_GRADE));
  let activeBoard = initialParams.has("board")
    ? normalizeBoard(initialParams.get("board"))
    : normalizeBoard(readStored(STORAGE_BOARD));
  let activeCategory = "all";
  let fetchedResources = [];
  let lastResources = [];

  function classifyResourceCategory(typeStr) {
    const t = String(typeStr || "").trim().toLowerCase();
    if (t.includes("past paper") || t.includes("pyq") || t.includes("previous year")) return "pyqs";
    if (t.includes("sample paper")) return "sample";
    if (t.includes("worksheet") || t.includes("practice")) return "practice";
    return "notes";
  }

  function getSubjectCode(subject) {
    const map = {
      Mathematics: "M",
      Physics: "P",
      Chemistry: "C",
      Biology: "B",
      English: "E",
      "Computer Science": "CS",
      Humanities: "H",
    };
    return map[subject] || String(subject || "S").slice(0, 2).toUpperCase();
  }

  function buildDocThumbnailSvg(item) {
    const code = escapeHtml(getSubjectCode(item.subject));
    const cat = classifyResourceCategory(item.type);
    const barFill = cat === "pyqs" ? "#0a0a0a" : "#c8102e";
    const accentBg = cat === "pyqs" ? "#f4f4f5" : "#fdf2f4";
    return `
      <svg viewBox="0 0 56 70" fill="none" aria-hidden="true">
        <rect width="56" height="70" fill="#ffffff" />
        <rect width="56" height="16" fill="${barFill}" />
        <text x="8" y="11.5" font-family="Plus Jakarta Sans, Inter, sans-serif" font-size="8.5" font-weight="800" fill="#ffffff">${code}</text>
        <circle cx="46" cy="8" r="2.2" fill="rgba(255,255,255,0.65)" />
        <rect x="8" y="24" width="32" height="3.5" rx="1.75" fill="#0a0a0a" />
        <rect x="8" y="32" width="40" height="2.6" rx="1.3" fill="#e4e4e7" />
        <rect x="8" y="38.5" width="36" height="2.6" rx="1.3" fill="#e4e4e7" />
        <rect x="8" y="45" width="28" height="2.6" rx="1.3" fill="#e4e4e7" />
        <rect x="8" y="54" width="22" height="8" rx="3" fill="${accentBg}" />
        <text x="19" y="59.8" text-anchor="middle" font-family="Inter, sans-serif" font-size="5.5" font-weight="700" fill="${barFill}">PDF</text>
      </svg>`;
  }

  function syncSubjectTilesUI() {
    const current = subjectSelect ? subjectSelect.value : "all";
    subjectTileButtons.forEach((btn) => {
      const val = btn.getAttribute("data-subject-tile") || "all";
      const active = val === current;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function updateCategoryTabsUI(items) {
    const counts = { all: items.length, notes: 0, pyqs: 0, sample: 0, practice: 0 };
    items.forEach((item) => {
      const key = classifyResourceCategory(item.type);
      counts[key] = (counts[key] || 0) + 1;
    });
    Object.keys(counts).forEach((key) => {
      const el = document.querySelector(`[data-cat-count="${key}"]`);
      if (el) el.textContent = String(counts[key]);
    });
    categoryButtons.forEach((btn) => {
      const key = btn.getAttribute("data-category-filter") || "all";
      const active = key === activeCategory;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function syncSelectionUI() {
    gradeButtons.forEach((b) => {
      const val = b.getAttribute("data-grade-filter") || "all";
      b.classList.toggle("is-active", val.toLowerCase() === activeGrade.toLowerCase());
    });

    if (boardSelect) {
      boardSelect.value = activeBoard;
    }

    writeStored(STORAGE_GRADE, activeGrade);
    writeStored(STORAGE_BOARD, activeBoard);

    const nextParams = new URLSearchParams(window.location.search);
    if (activeGrade && activeGrade !== "all") nextParams.set("grade", activeGrade);
    else nextParams.delete("grade");
    if (activeBoard && activeBoard !== "all") nextParams.set("board", activeBoard);
    else nextParams.delete("board");
    const qs = nextParams.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
    if (window.history && typeof window.history.replaceState === "function") {
      window.history.replaceState(null, "", nextUrl);
    }

    if (selectionBanner) {
      const hasSelection = activeGrade !== "all" || activeBoard !== "all";
      selectionBanner.hidden = !hasSelection;
      if (hasSelection && activeSelectionLabel) {
        const gradeText = activeGrade === "all" ? "All Grades" : activeGrade;
        const boardText = activeBoard === "all" ? "All Boards" : activeBoard;
        activeSelectionLabel.textContent = `${gradeText} • ${boardText}`;
      }
      if (changeSelectionLink) {
        const selParams = new URLSearchParams();
        if (activeGrade !== "all") selParams.set("grade", activeGrade);
        if (activeBoard !== "all") selParams.set("board", activeBoard);
        const selQs = selParams.toString();
        changeSelectionLink.setAttribute("href", `/select-class${selQs ? `?${selQs}` : ""}`);
      }
    }
  }

  function openResourceModal(resource) {
    if (!modalBackdrop || !resource) return;
    const boardText = getItemBoards(resource).length ? ` · ${getItemBoards(resource).join(", ")}` : "";
    modalTitle.textContent = resource.title;
    modalMeta.textContent = `${resource.grade}${boardText} · ${resource.subject} · ${resource.type} (${resource.format})`;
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
      const scopeParts = [];
      if (activeGrade !== "all") scopeParts.push(activeGrade);
      if (activeBoard !== "all") scopeParts.push(activeBoard);
      if (activeCategory !== "all") {
        const catNames = {
          notes: "Notes",
          pyqs: "Previous Year Questions",
          sample: "Sample Papers",
          practice: "Practice Questions",
        };
        scopeParts.push(catNames[activeCategory] || activeCategory);
      }
      const scope = scopeParts.length ? ` (${scopeParts.join(" · ")})` : "";
      resourceCount.textContent = `Showing ${items.length} ${items.length === 1 ? "resource" : "resources"}${scope}`;
    }

    if (items.length === 0) {
      let emptyMsg = "Try clearing your search term or selecting a different grade, board, subject, or category.";
      if (activeBoard !== "all") {
        emptyMsg = `No resources are tagged for ${escapeHtml(activeBoard)}${activeGrade !== "all" ? ` (${escapeHtml(activeGrade)})` : ""} yet.`;
      } else if (activeCategory !== "all") {
        emptyMsg = "No resources are currently published in this category for the selected filters.";
      }
      const boardAction = activeBoard !== "all"
        ? `<button type="button" class="btn btn--primary btn--sm" data-empty-show-all-boards style="margin-right:8px;">Show All Boards</button>`
        : "";
      const categoryAction = activeCategory !== "all" && activeBoard === "all"
        ? `<button type="button" class="btn btn--primary btn--sm" data-empty-show-all-cats style="margin-right:8px;">Show All Materials</button>`
        : "";
      resourceGrid.innerHTML = `
        <div class="empty-state">
          <p style="margin:0 0 8px;color:#0a0a0a;font-weight:600;">No matching resources found</p>
          <p style="margin:0 0 16px;font-size:14px;">${emptyMsg}</p>
          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;">
            ${boardAction}
            ${categoryAction}
            <a class="btn btn--outline btn--sm" href="/select-board${activeGrade !== "all" ? `?grade=${encodeURIComponent(activeGrade)}` : ""}">Change Board</a>
          </div>
        </div>`;
      return;
    }

    resourceGrid.innerHTML = `<ul class="res-doc-list">${items
      .map((item) => {
        const boardBadges = getItemBoards(item)
          .map((b) => `<span class="res-row__tag res-row__tag--board">${escapeHtml(b)}</span>`)
          .join("");
        return `
        <li class="res-doc-row">
          <div class="res-doc-thumb">${buildDocThumbnailSvg(item)}</div>
          <div class="res-doc-body">
            <div class="res-doc-head">
              <span class="res-row__tag">${escapeHtml(item.grade)}</span>
              ${boardBadges}
              <span class="res-row__tag res-row__tag--type">${escapeHtml(item.type)}</span>
            </div>
            <h3 class="res-doc-title">${escapeHtml(item.title)}</h3>
            <p class="res-row__summary">${escapeHtml(item.summary)}</p>
            <div class="res-row__meta">
              <span class="res-row__subject">${escapeHtml(item.subject)}</span>
              <span aria-hidden="true">&bull;</span>
              <span>${escapeHtml(item.format)}</span>
              <span aria-hidden="true">&bull;</span>
              <span>Updated ${escapeHtml(item.updated)}</span>
            </div>
          </div>
          <button type="button" class="res-row__action" data-preview-id="${escapeHtml(item.id)}">
            <span>Preview</span>
            <span aria-hidden="true">&rarr;</span>
          </button>
        </li>`;
      })
      .join("")}</ul>`;
  }

  function applyCategoryFilterAndRender() {
    updateCategoryTabsUI(fetchedResources);
    const visible = activeCategory === "all"
      ? fetchedResources
      : fetchedResources.filter((item) => classifyResourceCategory(item.type) === activeCategory);
    renderResources(visible);
  }

  function updateBoardDropdownCounts(counts) {
    if (!boardSelect || !counts || !counts.byBoard) return;
    Array.from(boardSelect.options).forEach((opt) => {
      if (opt.value === "all") {
        opt.textContent = `All Boards (${counts.all})`;
      } else if (Object.prototype.hasOwnProperty.call(counts.byBoard, opt.value)) {
        opt.textContent = `${opt.value} (${counts.byBoard[opt.value]})`;
      }
    });
  }

  async function fetchResources() {
    if (!resourceGrid) return;
    const params = new URLSearchParams();
    if (activeGrade && activeGrade !== "all") params.set("grade", activeGrade);
    if (activeBoard && activeBoard !== "all") params.set("board", activeBoard);
    if (subjectSelect && subjectSelect.value !== "all") params.set("subject", subjectSelect.value);
    if (searchInput && searchInput.value.trim()) params.set("q", searchInput.value.trim());

    try {
      const res = await fetch(`/api/resources?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load resources");
      const data = await res.json();
      updateBoardDropdownCounts(data.counts);
      fetchedResources = data.items || [];
      applyCategoryFilterAndRender();
    } catch {
      resourceGrid.innerHTML = `<div class="empty-state">Unable to load resources right now. Ensure the Node.js server is running.</div>`;
    }
  }

  if (resourceGrid) {
    syncSelectionUI();
    fetchResources();

    gradeButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeGrade = normalizeGrade(btn.getAttribute("data-grade-filter") || "all");
        syncSelectionUI();
        fetchResources();
      });
    });

    if (boardSelect) {
      boardSelect.addEventListener("change", () => {
        activeBoard = normalizeBoard(boardSelect.value);
        syncSelectionUI();
        fetchResources();
      });
    }

    if (clearSelectionBtn) {
      clearSelectionBtn.addEventListener("click", () => {
        activeGrade = "all";
        activeBoard = "all";
        activeCategory = "all";
        if (subjectSelect) subjectSelect.value = "all";
        if (searchInput) searchInput.value = "";
        syncSelectionUI();
        syncSubjectTilesUI();
        fetchResources();
      });
    }

    if (subjectSelect) {
      subjectSelect.addEventListener("change", () => {
        syncSubjectTilesUI();
        fetchResources();
      });
    }

    subjectTileButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const subject = btn.getAttribute("data-subject-tile") || "all";
        if (subjectSelect) subjectSelect.value = subject;
        syncSubjectTilesUI();
        fetchResources();
      });
    });

    categoryButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeCategory = btn.getAttribute("data-category-filter") || "all";
        applyCategoryFilterAndRender();
      });
    });

    if (searchInput) {
      let timer;
      searchInput.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(fetchResources, 180);
      });
    }

    resourceGrid.addEventListener("click", (e) => {
      if (e.target.closest("[data-empty-show-all-boards]")) {
        activeBoard = "all";
        syncSelectionUI();
        fetchResources();
        return;
      }
      if (e.target.closest("[data-empty-show-all-cats]")) {
        activeCategory = "all";
        applyCategoryFilterAndRender();
        return;
      }
      const trigger = e.target.closest("[data-preview-id]");
      if (!trigger) return;
      const id = trigger.getAttribute("data-preview-id");
      const found = lastResources.find((r) => r.id === id);
      openResourceModal(found);
    });

    document.querySelectorAll("[data-dept-filter]").forEach((link) => {
      link.addEventListener("click", () => {
        const subject = link.getAttribute("data-dept-filter");
        if (subjectSelect && subject) {
          subjectSelect.value = subject;
          syncSubjectTilesUI();
          fetchResources();
        }
      });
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

