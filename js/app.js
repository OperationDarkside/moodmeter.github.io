import { DEFAULT_WORKOUTS, t } from "./constants.js";
import { addDays, formatDateTime, isValidDateKey, parseDateKey, toDateKey } from "./date.js";
import {
  buildBackupPayload,
  checkAndRequestPersistence,
  clearAllEntries,
  generateDemoEntries,
  isEntryEmpty,
  loadAllData,
  mergeEntries,
  normalizeEntry,
  parseAndValidateBackup,
  replaceAllEntries,
  saveEntry,
  saveMeta
} from "./storage.js";
import { escapeHtml } from "./charts.js";
import {
  renderDashboardView,
  renderNav,
  renderReportsView,
  renderSettingsView,
  renderTodayView
} from "./views.js";

const VALID_TABS = new Set(["today", "dashboard", "reports", "settings"]);

const state = {
  tab: "today",
  todayKey: toDateKey(new Date()),
  selectedDate: toDateKey(new Date()),
  reportRange: "week", // "week" | "month" | "year"
  reportAnchor: toDateKey(new Date()),
  noteExpanded: false,
  entries: {},
  settings: {
    language: "en",
    theme: "auto",
    workouts: DEFAULT_WORKOUTS.en.map((w) => ({ ...w }))
  },
  lastBackupAt: null,
  persistence: { supported: false, persisted: false },
  deferredInstallPrompt: null
};

const navItemsEl = document.getElementById("nav-items");
const mainEl = document.getElementById("main-content");
const toastEl = document.getElementById("toast");
const modalRootEl = document.getElementById("modal-root");

let toastTimer = null;
let noteSaveTimer = null;

function haptic(ms = 12) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // ignore
  }
}

function showToast(message) {
  clearTimeout(toastTimer);
  toastEl.textContent = message;
  toastEl.classList.add("is-visible");
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("is-visible");
  }, 1400);
}

function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === "light" || theme === "dark") {
    root.setAttribute("data-theme", theme);
  } else {
    root.removeAttribute("data-theme");
  }
}

function getTabFromHash() {
  const h = window.location.hash.replace(/^#/, "").trim().toLowerCase();
  return VALID_TABS.has(h) ? h : "today";
}

function render() {
  document.documentElement.lang = state.settings.language;
  applyTheme(state.settings.theme);
  navItemsEl.innerHTML = renderNav(state.tab, state.settings.language);

  if (state.tab === "today") {
    mainEl.innerHTML = renderTodayView(state);
  } else if (state.tab === "dashboard") {
    mainEl.innerHTML = renderDashboardView(state);
  } else if (state.tab === "reports") {
    mainEl.innerHTML = renderReportsView(state);
  } else {
    mainEl.innerHTML = renderSettingsView(state);
  }
}

function switchTab(tab, { scrollTop = true } = {}) {
  if (!VALID_TABS.has(tab)) return;
  state.tab = tab;
  if (window.location.hash !== `#${tab}`) {
    history.replaceState(null, "", `#${tab}`);
  }
  render();
  if (scrollTop) window.scrollTo({ top: 0, behavior: "instant" });
}

function getCurrentEntry(dateKey = state.selectedDate) {
  return state.entries[dateKey]
    ? { ...state.entries[dateKey], workouts: [...(state.entries[dateKey].workouts || [])] }
    : normalizeEntry(dateKey, { date: dateKey });
}

async function persistEntry(entry, toastMsg = null) {
  const saved = await saveEntry(entry);
  if (isEntryEmpty(saved)) {
    delete state.entries[saved.date];
  } else {
    state.entries[saved.date] = saved;
  }
  render();
  if (toastMsg) showToast(toastMsg);
}

function openModal(html) {
  modalRootEl.innerHTML = html;
  modalRootEl.hidden = false;
}

function closeModal() {
  modalRootEl.hidden = true;
  modalRootEl.innerHTML = "";
}

function handleExportJson() {
  const payload = buildBackupPayload({ entries: state.entries, settings: state.settings });
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `moodmeter-backup-${toDateKey(new Date())}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  const nowIso = new Date().toISOString();
  state.lastBackupAt = nowIso;
  saveMeta("lastBackupAt", nowIso).then(() => {
    render();
    showToast(t(state.settings.language, "exportedToast"));
  });
}

let pendingImport = null;

function openImportModal(parsed) {
  const lang = state.settings.language;
  pendingImport = parsed;
  const exportedLabel = parsed.exportedAt ? `<p class="card-hint">${t(lang, "importExportedOn")}: ${escapeHtml(formatDateTime(parsed.exportedAt, lang))}</p>` : "";
  openModal(`
    <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="import-modal-title">
      <h2 id="import-modal-title" class="modal-title">${t(lang, "importModalTitle")}</h2>
      <p><strong>${t(lang, "importFoundPrefix")} ${parsed.count} ${t(lang, "importEntriesWord")}.</strong></p>
      ${exportedLabel}
      <div class="modal-actions">
        <button type="button" class="btn btn-primary btn-block" data-action="apply-import" data-mode="merge">${t(lang, "importMergeBtn")}</button>
        <button type="button" class="btn btn-secondary btn-block" data-action="apply-import" data-mode="replace">${t(lang, "importReplaceBtn")}</button>
        <button type="button" class="btn btn-danger btn-block" data-action="close-modal">${t(lang, "importCancelBtn")}</button>
      </div>
    </div>
  `);
}

function openConfirmClearModal() {
  const lang = state.settings.language;
  openModal(`
    <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="clear-modal-title">
      <h2 id="clear-modal-title" class="modal-title">${t(lang, "confirmClearTitle")}</h2>
      <p class="card-hint">${t(lang, "confirmClearBody")}</p>
      <div class="modal-actions">
        <button type="button" class="btn btn-danger btn-block" data-action="execute-clear">${t(lang, "confirmClearBtn")}</button>
        <button type="button" class="btn btn-secondary btn-block" data-action="close-modal">${t(lang, "importCancelBtn")}</button>
      </div>
    </div>
  `);
}

function shiftReportAnchor(delta) {
  const d = parseDateKey(state.reportAnchor);
  if (state.reportRange === "week") {
    state.reportAnchor = addDays(state.reportAnchor, delta * 7);
  } else if (state.reportRange === "month") {
    d.setDate(1);
    d.setMonth(d.getMonth() + delta);
    state.reportAnchor = toDateKey(d);
  } else {
    d.setDate(1);
    d.setFullYear(d.getFullYear() + delta);
    state.reportAnchor = toDateKey(d);
  }
  render();
}

// Event delegation
document.addEventListener("click", async (event) => {
  const btn = event.target.closest("[data-action]");
  if (!btn) {
    if (event.target === modalRootEl) closeModal();
    return;
  }

  const action = btn.dataset.action;
  const lang = state.settings.language;

  switch (action) {
    case "switch-tab":
      switchTab(btn.dataset.tab);
      break;

    case "shift-date": {
      const next = addDays(state.selectedDate, Number(btn.dataset.delta || 0));
      if (next <= state.todayKey) {
        state.selectedDate = next;
        state.noteExpanded = false;
        render();
      }
      break;
    }

    case "jump-date": {
      const target = btn.dataset.date;
      if (isValidDateKey(target) && target <= state.todayKey) {
        state.selectedDate = target;
        state.noteExpanded = false;
        switchTab("today");
      }
      break;
    }

    case "set-mood": {
      const val = Number(btn.dataset.mood);
      const entry = getCurrentEntry();
      const clearing = entry.mood === val;
      entry.mood = clearing ? null : val;
      haptic(clearing ? 8 : 16);
      await persistEntry(entry, t(lang, clearing ? "clearedMoodToast" : "savedToast"));
      break;
    }

    case "toggle-period": {
      const entry = getCurrentEntry();
      entry.period = !entry.period;
      if (!entry.period) entry.flow = null;
      haptic(14);
      await persistEntry(entry, t(lang, "savedToast"));
      break;
    }

    case "set-flow": {
      const lvl = btn.dataset.flow;
      const entry = getCurrentEntry();
      entry.period = true;
      entry.flow = entry.flow === lvl ? null : lvl;
      haptic(10);
      await persistEntry(entry, t(lang, "savedToast"));
      break;
    }

    case "toggle-workout": {
      const wid = btn.dataset.workoutId;
      const entry = getCurrentEntry();
      const set = new Set(entry.workouts || []);
      if (set.has(wid)) set.delete(wid);
      else set.add(wid);
      entry.workouts = [...set];
      haptic(12);
      await persistEntry(entry, t(lang, "savedToast"));
      break;
    }

    case "toggle-note":
      state.noteExpanded = !state.noteExpanded;
      render();
      if (state.noteExpanded) {
        mainEl.querySelector(".note-input")?.focus();
      }
      break;

    case "set-report-range":
      state.reportRange = btn.dataset.range;
      render();
      break;

    case "shift-report":
      shiftReportAnchor(Number(btn.dataset.delta || 0));
      break;

    case "set-lang": {
      const nextLang = btn.dataset.lang === "de" ? "de" : "en";
      state.settings.language = nextLang;
      await saveMeta("settings", state.settings);
      render();
      break;
    }

    case "set-theme": {
      const nextTheme = ["auto", "light", "dark"].includes(btn.dataset.theme) ? btn.dataset.theme : "auto";
      state.settings.theme = nextTheme;
      await saveMeta("settings", state.settings);
      render();
      break;
    }

    case "reset-workouts": {
      const defaults = DEFAULT_WORKOUTS[state.settings.language] || DEFAULT_WORKOUTS.en;
      state.settings.workouts = defaults.map((w) => ({ ...w }));
      await saveMeta("settings", state.settings);
      render();
      showToast(t(lang, "workoutsSavedToast"));
      break;
    }

    case "export-json":
      handleExportJson();
      break;

    case "apply-import": {
      if (!pendingImport) {
        closeModal();
        break;
      }
      const mode = btn.dataset.mode;
      const nextEntries =
        mode === "replace" ? pendingImport.entries : mergeEntries(state.entries, pendingImport.entries);
      await replaceAllEntries(nextEntries);
      state.entries = nextEntries;
      if (pendingImport.settings && mode === "replace") {
        state.settings = pendingImport.settings;
        await saveMeta("settings", state.settings);
      }
      pendingImport = null;
      closeModal();
      render();
      showToast(t(state.settings.language, "importSuccessToast"));
      break;
    }

    case "install-pwa": {
      const prompt = state.deferredInstallPrompt;
      if (!prompt) break;
      prompt.prompt();
      await prompt.userChoice;
      state.deferredInstallPrompt = null;
      render();
      break;
    }

    case "load-demo": {
      const demo = generateDemoEntries(state.settings.workouts.map((w) => w.id));
      const merged = mergeEntries(state.entries, demo);
      await replaceAllEntries(merged);
      state.entries = merged;
      render();
      showToast(t(lang, "demoLoadedToast"));
      break;
    }

    case "confirm-clear":
      openConfirmClearModal();
      break;

    case "execute-clear":
      await clearAllEntries();
      state.entries = {};
      closeModal();
      render();
      showToast(t(lang, "clearedAllToast"));
      break;

    case "close-modal":
      pendingImport = null;
      closeModal();
      break;

    default:
      break;
  }
});

document.addEventListener("change", async (event) => {
  const target = event.target;
  if (target.dataset?.action === "pick-date") {
    const val = target.value;
    if (isValidDateKey(val) && val <= state.todayKey) {
      state.selectedDate = val;
      state.noteExpanded = false;
      render();
    }
  } else if (target.dataset?.action === "import-json") {
    const file = target.files?.[0];
    target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseAndValidateBackup(text);
      if (!parsed.valid) {
        showToast(t(state.settings.language, "invalidFileToast"));
        return;
      }
      openImportModal(parsed);
    } catch {
      showToast(t(state.settings.language, "invalidFileToast"));
    }
  }
});

document.addEventListener("input", (event) => {
  const target = event.target;
  if (target.dataset?.action === "edit-note") {
    const dateKey = state.selectedDate;
    const val = target.value;
    clearTimeout(noteSaveTimer);
    noteSaveTimer = setTimeout(async () => {
      const entry = getCurrentEntry(dateKey);
      entry.note = val;
      const saved = await saveEntry(entry);
      if (isEntryEmpty(saved)) {
        delete state.entries[dateKey];
      } else {
        state.entries[dateKey] = saved;
      }
      showToast(t(state.settings.language, "savedToast"));
    }, 550);
  }
});

document.addEventListener("submit", async (event) => {
  if (event.target.id === "workouts-form") {
    event.preventDefault();
    const form = event.target;
    const next = state.settings.workouts.map((w, idx) => {
      const iconInput = form.querySelector(`[data-workout-idx="${idx}"][data-field="icon"]`);
      const nameInput = form.querySelector(`[data-workout-idx="${idx}"][data-field="name"]`);
      return {
        id: w.id,
        icon: iconInput?.value.trim() || w.icon,
        name: nameInput?.value.trim() || w.name
      };
    });
    state.settings.workouts = next;
    await saveMeta("settings", state.settings);
    render();
    showToast(t(state.settings.language, "workoutsSavedToast"));
  }
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  state.deferredInstallPrompt = event;
  if (state.tab === "settings") render();
});

window.addEventListener("appinstalled", () => {
  state.deferredInstallPrompt = null;
  if (state.tab === "settings") render();
});

window.addEventListener("hashchange", () => {
  const tab = getTabFromHash();
  if (tab !== state.tab) {
    state.tab = tab;
    render();
  }
});

// Keep "today" fresh if the user leaves the installed app open past midnight
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    const nowKey = toDateKey(new Date());
    if (nowKey !== state.todayKey) {
      const wasOnToday = state.selectedDate === state.todayKey;
      state.todayKey = nowKey;
      if (wasOnToday) state.selectedDate = nowKey;
      render();
    }
  }
});

async function init() {
  state.tab = getTabFromHash();
  const [loaded, persistence] = await Promise.all([loadAllData(), checkAndRequestPersistence()]);
  state.entries = loaded.entries;
  state.settings = loaded.settings;
  state.lastBackupAt = loaded.lastBackupAt;
  state.persistence = persistence;
  render();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // Service worker registration requires https:// or localhost
    });
  }
}

init();
