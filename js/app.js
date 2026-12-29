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
  buildCsvBlob,
  buildOdsBlob,
  buildTxtBlob,
  buildXlsxBlob,
  downloadBlob,
  exportFilename
} from "./export.js";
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
    textColor: null,
    bgColor: null,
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

function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

function rgbToHex(r, g, b) {
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

function mixHex(hexA, hexB, weightB) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex(
    a.r + (b.r - a.r) * w,
    a.g + (b.g - a.g) * w,
    a.b + (b.b - a.b) * w
  );
}

function luminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const s = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
}

function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === "light" || theme === "dark") {
    root.setAttribute("data-theme", theme);
  } else {
    root.removeAttribute("data-theme");
  }

  // Apply custom font & background colors smoothly on top of theme
  const customProps = [
    "--bg",
    "--surface",
    "--surface-muted",
    "--surface-hover",
    "--border",
    "--border-strong",
    "--text",
    "--text-muted"
  ];
  for (const prop of customProps) {
    root.style.removeProperty(prop);
  }

  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches;
  const isDarkTheme = theme === "dark" || (theme === "auto" && prefersDark);
  const effectiveBg = state.settings.bgColor || (isDarkTheme ? "#111612" : "#f5f7f3");
  const effectiveText = state.settings.textColor || (isDarkTheme ? "#eef3ee" : "#161d17");

  if (state.settings.bgColor) {
    const bg = state.settings.bgColor;
    const isDarkBg = luminance(bg) < 0.25;
    const surface = isDarkBg ? mixHex(bg, "#ffffff", 0.07) : mixHex(bg, "#ffffff", 0.65);
    const muted = isDarkBg ? mixHex(bg, "#ffffff", 0.12) : mixHex(bg, effectiveText, 0.06);
    const hover = isDarkBg ? mixHex(bg, "#ffffff", 0.18) : mixHex(bg, effectiveText, 0.11);
    const border = isDarkBg ? mixHex(bg, "#ffffff", 0.18) : mixHex(bg, effectiveText, 0.14);
    const borderStrong = isDarkBg ? mixHex(bg, "#ffffff", 0.3) : mixHex(bg, effectiveText, 0.24);
    root.style.setProperty("--bg", bg);
    root.style.setProperty("--surface", surface);
    root.style.setProperty("--surface-muted", muted);
    root.style.setProperty("--surface-hover", hover);
    root.style.setProperty("--border", border);
    root.style.setProperty("--border-strong", borderStrong);
    root.style.colorScheme = isDarkBg ? "dark" : "light";
  } else {
    root.style.removeProperty("color-scheme");
  }

  if (state.settings.textColor) {
    const txt = state.settings.textColor;
    root.style.setProperty("--text", txt);
    root.style.setProperty("--text-muted", mixHex(txt, effectiveBg, 0.35));
  } else if (state.settings.bgColor) {
    // Ensure secondary text stays crisp if only background color was changed
    const autoText = luminance(effectiveBg) < 0.25 ? "#eef3ee" : "#161d17";
    root.style.setProperty("--text", autoText);
    root.style.setProperty("--text-muted", mixHex(autoText, effectiveBg, 0.35));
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
  downloadBlob(blob, exportFilename("backup", "json"));

  const nowIso = new Date().toISOString();
  state.lastBackupAt = nowIso;
  saveMeta("lastBackupAt", nowIso).then(() => {
    render();
    showToast(t(state.settings.language, "exportedToast"));
  });
}

async function handleShareBackup() {
  const lang = state.settings.language;
  const payload = buildBackupPayload({ entries: state.entries, settings: state.settings });
  const json = JSON.stringify(payload, null, 2);
  const filename = exportFilename("backup", "json");
  const blob = new Blob([json], { type: "application/json" });

  try {
    const file = new File([blob], filename, { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: "Foxabit Backup",
        text: `Foxabit backup (${toDateKey(new Date())})`,
        files: [file]
      });
      const nowIso = new Date().toISOString();
      state.lastBackupAt = nowIso;
      await saveMeta("lastBackupAt", nowIso);
      render();
      showToast(t(lang, "exportedToast"));
      return;
    }
  } catch (err) {
    // User dismissed share sheet — do not force an unwanted download
    if (err && err.name === "AbortError") return;
  }

  // Fallback for desktop browsers that don't support file sharing
  downloadBlob(blob, filename);
  const nowIso = new Date().toISOString();
  state.lastBackupAt = nowIso;
  await saveMeta("lastBackupAt", nowIso);
  render();
  showToast(t(lang, "shareUnsupportedToast"));
}

function handleExportFormat(format) {
  const lang = state.settings.language;
  let blob = null;
  if (format === "csv") {
    blob = buildCsvBlob(state.entries, state.settings, lang);
  } else if (format === "txt") {
    blob = buildTxtBlob(state.entries, state.settings, lang);
  } else if (format === "xlsx") {
    blob = buildXlsxBlob(state.entries, state.settings, lang);
  } else if (format === "ods") {
    blob = buildOdsBlob(state.entries, state.settings, lang);
  } else {
    return;
  }
  downloadBlob(blob, exportFilename("export", format));
  showToast(`${t(lang, "exportedFormatToast")}: ${format.toUpperCase()} ✓`);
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

    case "set-text-color": {
      const color = btn.dataset.color || null;
      state.settings.textColor = color;
      await saveMeta("settings", state.settings);
      render();
      break;
    }

    case "set-bg-color": {
      const color = btn.dataset.color || null;
      state.settings.bgColor = color;
      await saveMeta("settings", state.settings);
      render();
      break;
    }

    case "reset-colors": {
      state.settings.textColor = null;
      state.settings.bgColor = null;
      await saveMeta("settings", state.settings);
      render();
      showToast(t(lang, "colorsResetToast"));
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

    case "share-backup":
      await handleShareBackup();
      break;

    case "export-format":
      handleExportFormat(btn.dataset.format);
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
  } else if (target.dataset?.action === "pick-text-color") {
    state.settings.textColor = target.value;
    clearTimeout(colorSaveTimer);
    await saveMeta("settings", state.settings);
    render();
  } else if (target.dataset?.action === "pick-bg-color") {
    state.settings.bgColor = target.value;
    clearTimeout(colorSaveTimer);
    await saveMeta("settings", state.settings);
    render();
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

let colorSaveTimer = null;

function updateColorPreviewUI() {
  const preview = mainEl.querySelector("#color-preview-box");
  const badge = mainEl.querySelector("#contrast-badge");
  const textTag = mainEl.querySelector("#text-color-label");
  const bgTag = mainEl.querySelector("#bg-color-label");
  const lang = state.settings.language;
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches;
  const isDark = state.settings.theme === "dark" || (state.settings.theme === "auto" && prefersDark);
  const bg = state.settings.bgColor || (isDark ? "#111612" : "#f5f7f3");
  const txt = state.settings.textColor || (isDark ? "#eef3ee" : "#161d17");
  if (preview) {
    preview.style.background = bg;
    preview.style.color = txt;
  }
  if (textTag) textTag.textContent = state.settings.textColor || t(lang, "defaultWord");
  if (bgTag) bgTag.textContent = state.settings.bgColor || t(lang, "defaultWord");
  if (badge) {
    const l1 = luminance(txt);
    const l2 = luminance(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const low = ratio < 4.5;
    badge.className = `badge ${low ? "badge-warning" : "badge-accent"}`;
    badge.textContent = `${low ? `⚠️ ${t(lang, "contrastWarning")}` : `✓ ${t(lang, "contrastGood")}`} (${ratio.toFixed(1)}:1)`;
  }
}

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
  } else if (target.dataset?.action === "pick-text-color") {
    state.settings.textColor = target.value;
    applyTheme(state.settings.theme);
    updateColorPreviewUI();
    clearTimeout(colorSaveTimer);
    colorSaveTimer = setTimeout(() => saveMeta("settings", state.settings), 250);
  } else if (target.dataset?.action === "pick-bg-color") {
    state.settings.bgColor = target.value;
    applyTheme(state.settings.theme);
    updateColorPreviewUI();
    clearTimeout(colorSaveTimer);
    colorSaveTimer = setTimeout(() => saveMeta("settings", state.settings), 250);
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
