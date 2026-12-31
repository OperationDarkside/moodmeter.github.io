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
  contrastRatio,
  formatColorMetrics,
  hsvToRgb,
  mixHex,
  normalizeHex,
  relativeLuminance,
  rgbToHex
} from "./colorpicker.js";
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
  renderNoteSearchResults,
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
  calMoodFilter: new Set(),
  calSymbols: { period: true, workout: true, note: true },
  moodDistFilter: new Set(),
  moodDistValueMode: "count", // "count" | "percent"
  moodDistChart: "bars", // "bars" | "pie"
  workoutDistFilter: new Set(),
  workoutDistValueMode: "count", // "count" | "percent"
  workoutDistChart: "bars", // "bars" | "pie"
  noteSearchQuery: "",
  colorPickerTarget: "text", // "text" | "bg"
  colorPickerHsv: { text: null, bg: null },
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

function effectiveThemeColors(theme) {
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches;
  const isDarkTheme = theme === "dark" || (theme === "auto" && prefersDark);
  return isDarkTheme ? { bg: "#111612", text: "#eef3ee" } : { bg: "#f5f7f3", text: "#161d17" };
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

  const defaults = effectiveThemeColors(theme);
  const effectiveBg = state.settings.bgColor || defaults.bg;
  const effectiveText = state.settings.textColor || defaults.text;

  if (state.settings.bgColor) {
    const bg = state.settings.bgColor;
    const isDarkBg = relativeLuminance(bg) < 0.25;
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
    const autoText = relativeLuminance(effectiveBg) < 0.25 ? "#eef3ee" : "#161d17";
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

    case "toggle-cal-mood": {
      const m = btn.dataset.mood;
      if (m === "all") {
        state.calMoodFilter.clear();
      } else {
        const val = Number(m);
        if (state.calMoodFilter.has(val)) state.calMoodFilter.delete(val);
        else state.calMoodFilter.add(val);
        if (state.calMoodFilter.size === 6) state.calMoodFilter.clear();
      }
      render();
      break;
    }

    case "toggle-cal-symbol": {
      const sym = btn.dataset.symbol;
      if (sym in state.calSymbols) {
        state.calSymbols[sym] = !state.calSymbols[sym];
        render();
      }
      break;
    }

    case "toggle-mood-dist": {
      const m = btn.dataset.mood;
      if (m === "all") {
        state.moodDistFilter.clear();
      } else {
        const val = Number(m);
        if (state.moodDistFilter.has(val)) state.moodDistFilter.delete(val);
        else state.moodDistFilter.add(val);
        if (state.moodDistFilter.size === 6) state.moodDistFilter.clear();
      }
      render();
      break;
    }

    case "set-mood-dist-mode":
      state.moodDistValueMode = btn.dataset.mode === "percent" ? "percent" : "count";
      render();
      break;

    case "set-mood-dist-chart":
      state.moodDistChart = btn.dataset.chart === "pie" ? "pie" : "bars";
      render();
      break;

    case "toggle-workout-dist": {
      const wid = btn.dataset.workoutId;
      if (wid === "all") {
        state.workoutDistFilter.clear();
      } else {
        if (state.workoutDistFilter.has(wid)) state.workoutDistFilter.delete(wid);
        else state.workoutDistFilter.add(wid);
        if (state.workoutDistFilter.size === state.settings.workouts.length) {
          state.workoutDistFilter.clear();
        }
      }
      render();
      break;
    }

    case "set-workout-dist-mode":
      state.workoutDistValueMode = btn.dataset.mode === "percent" ? "percent" : "count";
      render();
      break;

    case "set-workout-dist-chart":
      state.workoutDistChart = btn.dataset.chart === "pie" ? "pie" : "bars";
      render();
      break;

    case "clear-note-search":
      state.noteSearchQuery = "";
      render();
      mainEl.querySelector("#note-search-input")?.focus();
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

    case "set-cp-target": {
      state.colorPickerTarget = btn.dataset.target === "bg" ? "bg" : "text";
      render();
      break;
    }

    case "apply-default-light": {
      state.settings.theme = "light";
      state.settings.textColor = null;
      state.settings.bgColor = null;
      state.colorPickerHsv = { text: null, bg: null };
      await saveMeta("settings", state.settings);
      render();
      showToast(t(lang, "colorsResetToast"));
      break;
    }

    case "apply-default-dark": {
      state.settings.theme = "dark";
      state.settings.textColor = null;
      state.settings.bgColor = null;
      state.colorPickerHsv = { text: null, bg: null };
      await saveMeta("settings", state.settings);
      render();
      showToast(t(lang, "colorsResetToast"));
      break;
    }

    case "cp-copy": {
      const hexEl = mainEl.querySelector("#gcp-hex-input");
      const val = hexEl?.value || "";
      if (val) {
        try {
          await navigator.clipboard.writeText(val);
        } catch {
          // Fallback ignored gracefully
        }
        showToast(t(lang, "copiedColorToast"));
      }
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
  } else if (target.dataset?.action === "cp-hex") {
    const parsed = normalizeHex(target.value);
    if (parsed) {
      applyPickedColor(state.colorPickerTarget, parsed, null, { updateHexInput: true, saveNow: true });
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

let colorSaveTimer = null;
let draggingSv = false;

function getActivePickerHsv() {
  const target = state.colorPickerTarget;
  if (state.colorPickerHsv[target]) return state.colorPickerHsv[target];
  const defaults = effectiveThemeColors(state.settings.theme);
  const hex = target === "bg"
    ? (state.settings.bgColor || defaults.bg)
    : (state.settings.textColor || defaults.text);
  const m = formatColorMetrics(hex);
  const hsv = { h: m.hue, s: m.sat, v: m.val };
  state.colorPickerHsv[target] = hsv;
  return hsv;
}

function applyPickedColor(target, hex, hsv, { updateHexInput = true, saveNow = false } = {}) {
  if (target === "bg") state.settings.bgColor = hex;
  else state.settings.textColor = hex;
  if (hsv) state.colorPickerHsv[target] = hsv;
  else {
    const m = formatColorMetrics(hex);
    state.colorPickerHsv[target] = { h: m.hue, s: m.sat, v: m.val };
  }

  applyTheme(state.settings.theme);
  updateInlinePickerUI(target, hex, state.colorPickerHsv[target], updateHexInput);

  clearTimeout(colorSaveTimer);
  if (saveNow) {
    saveMeta("settings", state.settings);
  } else {
    colorSaveTimer = setTimeout(() => saveMeta("settings", state.settings), 220);
  }
}

function updateInlinePickerUI(target, hex, hsv, updateHexInput = true) {
  const metrics = formatColorMetrics(hex);
  const h = hsv ? hsv.h : metrics.hue;
  const s = hsv ? hsv.s : metrics.sat;
  const v = hsv ? hsv.v : metrics.val;

  const swatch = mainEl.querySelector("#gcp-swatch");
  const panel = mainEl.querySelector("#gcp-sv-panel");
  const handle = mainEl.querySelector("#gcp-sv-handle");
  const hueSlider = mainEl.querySelector("#gcp-hue-slider");
  const hexInput = mainEl.querySelector("#gcp-hex-input");
  const rgbEl = mainEl.querySelector("#gcp-val-rgb");
  const cmykEl = mainEl.querySelector("#gcp-val-cmyk");
  const hsvEl = mainEl.querySelector("#gcp-val-hsv");
  const hslEl = mainEl.querySelector("#gcp-val-hsl");
  const tabSwatch = mainEl.querySelector(`#cp-tab-swatch-${target}`);

  if (swatch) swatch.style.background = hex;
  if (panel) {
    panel.style.backgroundColor = `hsl(${Math.round(h)}, 100%, 50%)`;
    panel.setAttribute("aria-valuetext", metrics.hsv);
  }
  if (handle) {
    handle.style.left = `${Math.min(100, Math.max(0, s)).toFixed(2)}%`;
    handle.style.top = `${Math.min(100, Math.max(0, 100 - v)).toFixed(2)}%`;
  }
  if (hueSlider) {
    hueSlider.value = String(Math.round(h));
    hueSlider.style.setProperty("--hue-pct", `${((h / 360) * 100).toFixed(2)}%`);
  }
  if (updateHexInput && hexInput) hexInput.value = metrics.hex;
  if (rgbEl) rgbEl.textContent = metrics.rgb;
  if (cmykEl) cmykEl.textContent = metrics.cmyk;
  if (hsvEl) hsvEl.textContent = metrics.hsv;
  if (hslEl) hslEl.textContent = metrics.hsl;
  if (tabSwatch) tabSwatch.style.background = hex;

  const defaults = effectiveThemeColors(state.settings.theme);
  const bg = state.settings.bgColor || defaults.bg;
  const txt = state.settings.textColor || defaults.text;
  const preview = mainEl.querySelector("#color-preview-box");
  const badge = mainEl.querySelector("#contrast-badge");
  const lang = state.settings.language;

  if (preview) {
    preview.style.background = bg;
    preview.style.color = txt;
  }
  if (badge) {
    const ratio = contrastRatio(txt, bg);
    const low = ratio < 4.5;
    badge.className = `badge ${low ? "badge-warning" : "badge-accent"}`;
    badge.textContent = `${low ? `⚠️ ${t(lang, "contrastWarning")}` : `✓ ${t(lang, "contrastGood")}`} (${ratio.toFixed(1)}:1)`;
  }
}

function updateSvFromPointer(panel, clientX, clientY, saveNow = false) {
  const rect = panel.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const s = Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100));
  const v = Math.min(100, Math.max(0, (1 - (clientY - rect.top) / rect.height) * 100));
  const prev = getActivePickerHsv();
  const nextHsv = { h: prev.h, s, v };
  const rgb = hsvToRgb(nextHsv.h, nextHsv.s, nextHsv.v);
  const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
  applyPickedColor(state.colorPickerTarget, hex, nextHsv, { updateHexInput: true, saveNow });
}

document.addEventListener("pointerdown", (event) => {
  const panel = event.target.closest("[data-cp-sv]");
  if (!panel) return;
  draggingSv = true;
  panel.setPointerCapture?.(event.pointerId);
  event.preventDefault();
  updateSvFromPointer(panel, event.clientX, event.clientY, false);
});

document.addEventListener("pointermove", (event) => {
  if (!draggingSv) return;
  const panel = mainEl.querySelector("[data-cp-sv]");
  if (!panel) return;
  updateSvFromPointer(panel, event.clientX, event.clientY, false);
});

function stopSvDrag(event) {
  if (!draggingSv) return;
  draggingSv = false;
  const panel = mainEl.querySelector("[data-cp-sv]");
  if (panel) {
    updateSvFromPointer(panel, event.clientX, event.clientY, true);
  }
}

document.addEventListener("pointerup", stopSvDrag);
document.addEventListener("pointercancel", () => {
  draggingSv = false;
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
  } else if (target.dataset?.action === "search-notes") {
    state.noteSearchQuery = target.value;
    const container = mainEl.querySelector("#note-search-results");
    if (container) {
      container.innerHTML = renderNoteSearchResults(
        state.entries,
        state.noteSearchQuery,
        state.settings.language
      );
    }
    const wrap = target.closest(".search-input-wrap");
    if (wrap) {
      let clearBtn = wrap.querySelector(".search-clear-btn");
      if (state.noteSearchQuery && !clearBtn) {
        clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "search-clear-btn";
        clearBtn.dataset.action = "clear-note-search";
        clearBtn.setAttribute("aria-label", t(state.settings.language, "searchNotesClear"));
        clearBtn.textContent = "×";
        wrap.appendChild(clearBtn);
      } else if (!state.noteSearchQuery && clearBtn) {
        clearBtn.remove();
      }
    }
  } else if (target.dataset?.action === "cp-hue") {
    const h = Number(target.value);
    const prev = getActivePickerHsv();
    const nextHsv = { h, s: prev.s, v: prev.v };
    const rgb = hsvToRgb(nextHsv.h, nextHsv.s, nextHsv.v);
    const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
    applyPickedColor(state.colorPickerTarget, hex, nextHsv, { updateHexInput: true, saveNow: false });
  } else if (target.dataset?.action === "cp-hex") {
    const parsed = normalizeHex(target.value);
    if (parsed) {
      applyPickedColor(state.colorPickerTarget, parsed, null, { updateHexInput: false, saveNow: false });
    }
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
