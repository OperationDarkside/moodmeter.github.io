import {
  BG_COLOR_PRESETS,
  FLOW_LEVELS,
  FONT_COLOR_PRESETS,
  MOODS,
  MOOD_BY_VALUE,
  moodColorName,
  moodLabel,
  t
} from "./constants.js";
import {
  addDays,
  formatDateTime,
  formatLongDate,
  formatShortDate,
  formatWeekRange,
  getCycleStats,
  getISOWeekNumber,
  getLastNDaysKeys,
  getMonthKeys,
  getPeriodDayNumber,
  getWeekKeys
} from "./date.js";
import {
  escapeHtml,
  renderDistributionBars,
  renderMonthCalendar,
  renderMoodTrendSVG,
  renderProgressRing,
  renderWorkoutBars,
  renderYearPixels
} from "./charts.js";

const ICONS = {
  chevronLeft: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>`,
  chevronRight: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`,
  today: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.2s1.4 2 3.5 2 3.5-2 3.5-2"/><line x1="9" y1="10" x2="9.01" y2="10"/><line x1="15" y1="10" x2="15.01" y2="10"/></svg>`,
  dashboard: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/></svg>`,
  reports: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09c-.658.003-1.25.396-1.51 1z"/></svg>`
};

export function renderNav(activeTab, lang) {
  const tabs = [
    { id: "today", label: t(lang, "navToday"), icon: ICONS.today },
    { id: "dashboard", label: t(lang, "navDashboard"), icon: ICONS.dashboard },
    { id: "reports", label: t(lang, "navReports"), icon: ICONS.reports },
    { id: "settings", label: t(lang, "navSettings"), icon: ICONS.settings }
  ];
  return tabs
    .map(
      (tab) => `
      <button
        type="button"
        class="nav-btn ${activeTab === tab.id ? "is-active" : ""}"
        data-action="switch-tab"
        data-tab="${tab.id}"
        aria-current="${activeTab === tab.id ? "page" : "false"}"
      >
        ${tab.icon}
        <span>${tab.label}</span>
      </button>
    `
    )
    .join("");
}

export function renderTodayView(state) {
  const lang = state.settings.language;
  const dateKey = state.selectedDate;
  const todayKey = state.todayKey;
  const yesterdayKey = addDays(todayKey, -1);
  const entry = state.entries[dateKey] || { date: dateKey, mood: null, period: false, flow: null, workouts: [], note: "" };
  const isToday = dateKey === todayKey;
  const isYesterday = dateKey === yesterdayKey;

  const headingLabel = isToday ? t(lang, "todayWord") : isYesterday ? t(lang, "yesterdayWord") : formatShortDate(dateKey, lang);
  const subLabel = formatLongDate(dateKey, lang);

  const selectedMood = entry.mood ? MOOD_BY_VALUE[entry.mood] : null;
  const periodDayNum = entry.period ? getPeriodDayNumber(state.entries, dateKey) : 0;
  const doneWorkouts = entry.workouts || [];
  const totalWorkouts = state.settings.workouts.length;
  const showNote = state.noteExpanded || Boolean(entry.note && entry.note.trim());

  const moodButtons = MOODS.map((m) => {
    const selected = entry.mood === m.value;
    return `
      <button
        type="button"
        class="mood-btn ${selected ? "is-selected" : ""}"
        data-action="set-mood"
        data-mood="${m.value}"
        style="--mc:${m.color};--mc-ink:${m.ink}"
        aria-pressed="${selected}"
      >
        <span class="mood-swatch" aria-hidden="true"></span>
        <span class="mood-num">${m.value}</span>
        <span class="mood-emoji" aria-hidden="true">${m.emoji}</span>
        <span class="mood-name">${escapeHtml(moodLabel(m, lang))}</span>
      </button>
    `;
  }).join("");

  const flowLabels = {
    light: t(lang, "flowLight"),
    medium: t(lang, "flowMedium"),
    heavy: t(lang, "flowHeavy")
  };

  const flowHtml = entry.period
    ? `
      <div class="flow-row">
        <span class="flow-label">${t(lang, "flowLabel")}</span>
        ${FLOW_LEVELS.map(
          (lvl) => `
          <button
            type="button"
            class="flow-btn ${entry.flow === lvl ? "is-active" : ""}"
            data-action="set-flow"
            data-flow="${lvl}"
            aria-pressed="${entry.flow === lvl}"
          >
            ${flowLabels[lvl]}
          </button>
        `
        ).join("")}
      </div>
    `
    : "";

  const workoutTiles = state.settings.workouts
    .map((w) => {
      const done = doneWorkouts.includes(w.id);
      return `
        <button
          type="button"
          class="workout-tile ${done ? "is-done" : ""}"
          data-action="toggle-workout"
          data-workout-id="${escapeHtml(w.id)}"
          aria-pressed="${done}"
        >
          <span class="workout-icon" aria-hidden="true">${escapeHtml(w.icon)}</span>
          <span class="workout-name">${escapeHtml(w.name)}</span>
          <span class="workout-check" aria-hidden="true">✓</span>
        </button>
      `;
    })
    .join("");

  return `
    <div class="date-bar">
      <button type="button" class="date-nav-btn" data-action="shift-date" data-delta="-1" aria-label="Previous day">
        ${ICONS.chevronLeft}
      </button>
      <div class="date-center">
        <div class="date-label">${escapeHtml(headingLabel)}</div>
        <div class="date-sub">${escapeHtml(subLabel)}</div>
        <input
          type="date"
          class="date-input-overlay"
          data-action="pick-date"
          value="${dateKey}"
          max="${todayKey}"
          aria-label="Choose date"
        />
      </div>
      ${!isToday ? `<button type="button" class="today-jump-btn" data-action="jump-date" data-date="${todayKey}">${t(lang, "jumpToday")}</button>` : ""}
      <button type="button" class="date-nav-btn" data-action="shift-date" data-delta="1" ${isToday ? "disabled" : ""} aria-label="Next day">
        ${ICONS.chevronRight}
      </button>
    </div>

    <section class="card" aria-labelledby="mood-heading">
      <div class="card-header">
        <div>
          <h2 id="mood-heading" class="card-title">${t(lang, "howAreYou")}</h2>
          <p class="card-hint">${t(lang, "tapToSetHint")}</p>
        </div>
        ${
          selectedMood
            ? `<span class="badge" style="background:${selectedMood.color};color:${selectedMood.ink};border:1px solid rgba(0,0,0,0.2)">${selectedMood.emoji} ${selectedMood.value}/6</span>`
            : ""
        }
      </div>
      <div class="mood-grid">
        ${moodButtons}
      </div>
      ${selectedMood ? `<p class="card-hint">${t(lang, "tapAgainClear")}</p>` : ""}
    </section>

    <section class="card" aria-labelledby="period-heading">
      <div class="card-header">
        <h2 id="period-heading" class="card-title">🩸 ${t(lang, "periodSection")}</h2>
        ${
          entry.period && periodDayNum > 0
            ? `<span class="badge badge-period">${t(lang, "cycleDayPrefix")} ${periodDayNum} ${t(lang, "ofPeriod")}</span>`
            : ""
        }
      </div>
      <button
        type="button"
        class="period-toggle ${entry.period ? "is-active" : ""}"
        data-action="toggle-period"
        aria-pressed="${entry.period}"
      >
        <div class="period-left">
          <div class="period-icon-circle" aria-hidden="true">${entry.period ? "🩸" : "○"}</div>
          <div>
            <div class="period-title">${t(lang, "periodToggleTitle")}</div>
            <div class="period-desc">${entry.period ? t(lang, "periodOnDesc") : t(lang, "periodOffDesc")}</div>
          </div>
        </div>
        <div class="switch-pill" aria-hidden="true">
          <div class="switch-thumb"></div>
        </div>
      </button>
      ${flowHtml}
    </section>

    <section class="card" aria-labelledby="workouts-heading">
      <div class="card-header">
        <div>
          <h2 id="workouts-heading" class="card-title">💪 ${t(lang, "workoutsSection")}</h2>
          <p class="card-hint">${t(lang, "workoutsHint")}</p>
        </div>
        <span class="badge ${doneWorkouts.length > 0 ? "badge-accent" : ""}">${doneWorkouts.length} / ${totalWorkouts} ${t(lang, "workoutsDoneOf")}</span>
      </div>
      <div class="workouts-grid">
        ${workoutTiles}
      </div>
    </section>

    <section class="card">
      <button type="button" class="note-toggle" data-action="toggle-note">
        <span>📝 ${showNote ? t(lang, "noteHide") : t(lang, "noteAdd")}</span>
        <span>${showNote ? "−" : "+"}</span>
      </button>
      ${
        showNote
          ? `<textarea class="note-input" data-action="edit-note" placeholder="${escapeHtml(t(lang, "notePlaceholder"))}">${escapeHtml(entry.note || "")}</textarea>`
          : ""
      }
    </section>
  `;
}

export function renderDashboardView(state) {
  const lang = state.settings.language;
  const todayKey = state.todayKey;
  const todayEntry = state.entries[todayKey];
  const todayMood = todayEntry?.mood ? MOOD_BY_VALUE[todayEntry.mood] : null;
  const allKeys = Object.keys(state.entries);

  const last7 = getLastNDaysKeys(todayKey, 7);
  const last7Moods = last7.map((k) => state.entries[k]?.mood).filter((v) => v !== null && v !== undefined);
  const avg7 = last7Moods.length ? (last7Moods.reduce((a, b) => a + b, 0) / last7Moods.length).toFixed(1) : "–";
  const avg7Mood = last7Moods.length ? MOOD_BY_VALUE[Math.round(Number(avg7))] : null;

  const workouts7 = last7.reduce((sum, k) => sum + (state.entries[k]?.workouts?.length || 0), 0);
  const activeWorkoutDays7 = last7.filter((k) => (state.entries[k]?.workouts?.length || 0) > 0).length;

  const last30 = getLastNDaysKeys(todayKey, 30);
  const logged30 = last30.filter((k) => Boolean(state.entries[k])).length;

  const cycleStats = getCycleStats(state.entries);
  const periodDayToday = todayEntry?.period ? getPeriodDayNumber(state.entries, todayKey) : 0;

  const weekStripHtml = last7
    .map((key) => {
      const e = state.entries[key];
      const mood = e?.mood ? MOOD_BY_VALUE[e.mood] : null;
      const d = new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)), 12);
      const dayIdx = (d.getDay() + 6) % 7;
      const shortDay = t(lang, "weekdaysShort")[dayIdx];
      const wCount = e?.workouts?.length || 0;
      const dotStyle = mood ? `background:${mood.color};color:${mood.ink};border-color:rgba(0,0,0,0.22);` : "";
      return `
        <button type="button" class="mini-day ${key === todayKey ? "is-today" : ""}" data-action="jump-date" data-date="${key}">
          <span class="mini-day-label">${shortDay}</span>
          <span class="mini-day-dot ${e?.period ? "has-period" : ""}" style="${dotStyle}">
            ${mood ? mood.emoji : e?.period ? "🩸" : ""}
          </span>
          <span class="mini-day-workout">${wCount > 0 ? `💪${wCount}` : ""}</span>
        </button>
      `;
    })
    .join("");

  const scaleLegend = MOODS.map(
    (m) => `
    <span class="mood-ref-chip" style="background:${m.color};color:${m.ink}">
      <span>${m.emoji}</span>
      <span>${m.value} · ${escapeHtml(moodLabel(m, lang))}</span>
    </span>
  `
  ).join("");

  return `
    <header class="page-header">
      <div>
        <h1 class="page-title">${t(lang, "dashboardTitle")}</h1>
        <p class="page-subtitle">${t(lang, "dashboardSubtitle")}</p>
      </div>
      <span class="badge">${allKeys.length} ${t(lang, "totalLogged").toLowerCase()}</span>
    </header>

    <section class="hero-card">
      <div class="hero-top">
        <div style="display:flex;align-items:center;gap:14px">
          <div class="hero-mood-bubble" style="${todayMood ? `background:${todayMood.color};color:${todayMood.ink};border-color:rgba(0,0,0,0.25)` : ""}">
            ${todayMood ? todayMood.emoji : "✨"}
          </div>
          <div>
            <div style="font-size:13px;font-weight:700;color:var(--text-muted)">${formatLongDate(todayKey, lang)}</div>
            <div style="font-size:22px;font-weight:850;letter-spacing:-0.02em">
              ${todayMood ? `${escapeHtml(moodLabel(todayMood, lang))} (${todayMood.value}/6)` : todayEntry ? t(lang, "loggedToday") : t(lang, "notLoggedYet")}
            </div>
            <div class="today-summary-strip" style="margin-top:6px">
              ${todayEntry?.period ? `<span class="badge badge-period">🩸 ${t(lang, "cycleDayPrefix")} ${periodDayToday}</span>` : ""}
              ${todayEntry?.workouts?.length ? `<span class="badge badge-accent">💪 ${todayEntry.workouts.length}/${state.settings.workouts.length}</span>` : ""}
            </div>
          </div>
        </div>
      </div>
      <button type="button" class="btn btn-primary" data-action="jump-date" data-date="${todayKey}">
        ${todayEntry ? t(lang, "editTodayBtn") : t(lang, "logNowBtn")} →
      </button>
    </section>

    <section class="card">
      <div class="card-header">
        <h2 class="card-title">${t(lang, "last7Days")}</h2>
        <span class="card-hint">${t(lang, "tapDayToEdit")}</span>
      </div>
      <div class="mini-week-strip">${weekStripHtml}</div>
    </section>

    <div class="dashboard-grid">
      <div class="stat-card">
        <span class="stat-label">${t(lang, "thisWeekAvg")}</span>
        <span class="stat-value">${avg7Mood ? `${avg7Mood.emoji} ` : ""}${avg7}</span>
        <span class="stat-sub">${last7Moods.length}/7 ${t(lang, "moodDays").toLowerCase()}</span>
      </div>

      <div class="stat-card">
        <span class="stat-label">${t(lang, "workoutsThisWeek")}</span>
        <div class="progress-ring-wrap">
          ${renderProgressRing(activeWorkoutDays7, 7, 68)}
          <div>
            <div style="font-size:22px;font-weight:850">${workouts7}</div>
            <div class="stat-sub">${t(lang, "workoutsGoalSub")}</div>
          </div>
        </div>
      </div>

      <div class="stat-card">
        <span class="stat-label">${t(lang, "cycleStatus")}</span>
        <span class="stat-value" style="color:${todayEntry?.period ? "var(--period-text)" : "var(--text)"}">
          ${todayEntry?.period ? `🩸 ${t(lang, "cycleDayPrefix")} ${periodDayToday}` : t(lang, "cycleNotActive")}
        </span>
        <span class="stat-sub">
          ${cycleStats.lastStart ? `${t(lang, "lastPeriodStart")}: ${formatShortDate(cycleStats.lastStart, lang)}` : t(lang, "noDataYet")}
          ${cycleStats.avgLength ? ` · ${t(lang, "avgCycleLength")} ${cycleStats.avgLength}d` : ""}
        </span>
      </div>
    </div>

    <section class="card">
      <div class="card-header">
        <h2 class="card-title">${t(lang, "recentCheckins")}</h2>
        <span class="badge badge-accent">${logged30}/30 (${t(lang, "last30Days")})</span>
      </div>
      <div class="bar-track" style="height:16px">
        <div class="bar-fill" style="width:${Math.round((logged30 / 30) * 100)}%;background:var(--accent)"></div>
      </div>
      <p class="card-hint">${t(lang, "gentleNote")}</p>
    </section>

    <section class="card">
      <h2 class="card-title">${t(lang, "moodScaleTitle")}</h2>
      <div class="mood-ref-grid">${scaleLegend}</div>
    </section>
  `;
}

function summarizeKeys(keys, entries, workouts) {
  const moodCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  const workoutCounts = Object.fromEntries(workouts.map((w) => [w.id, 0]));
  let moodSum = 0;
  let moodDays = 0;
  let periodDays = 0;
  let totalWorkouts = 0;

  for (const key of keys) {
    const e = entries[key];
    if (!e) continue;
    if (e.mood !== null && e.mood !== undefined) {
      moodSum += e.mood;
      moodDays += 1;
      moodCounts[e.mood] = (moodCounts[e.mood] || 0) + 1;
    }
    if (e.period) periodDays += 1;
    if (Array.isArray(e.workouts)) {
      for (const wid of e.workouts) {
        totalWorkouts += 1;
        if (wid in workoutCounts) workoutCounts[wid] += 1;
      }
    }
  }

  return {
    moodCounts,
    workoutCounts,
    moodDays,
    periodDays,
    totalWorkouts,
    avgMood: moodDays > 0 ? moodSum / moodDays : null
  };
}

export function renderReportsView(state) {
  const lang = state.settings.language;
  const range = state.reportRange;
  const anchor = state.reportAnchor;
  const [yStr, mStr] = anchor.split("-");
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;

  let keys = [];
  let rangeLabel = "";
  let trendPoints = [];
  let extraVisual = "";

  if (range === "week") {
    keys = getWeekKeys(anchor);
    const isoW = getISOWeekNumber(keys[0]);
    rangeLabel = `${t(lang, "weekPrefix")}${isoW} · ${formatWeekRange(keys, lang)}`;
    const dayLabels = t(lang, "weekdaysShort");
    trendPoints = keys.map((k, i) => {
      const e = state.entries[k];
      return {
        label: dayLabels[i],
        value: e?.mood ?? null,
        period: Boolean(e?.period),
        workouts: e?.workouts?.length || 0,
        dateKey: k
      };
    });
    extraVisual = `
      <div class="mini-week-strip">
        ${keys
          .map((k, i) => {
            const e = state.entries[k];
            const mood = e?.mood ? MOOD_BY_VALUE[e.mood] : null;
            const dotStyle = mood ? `background:${mood.color};color:${mood.ink};border-color:rgba(0,0,0,0.22);` : "";
            return `
              <button type="button" class="mini-day ${k === state.todayKey ? "is-today" : ""}" data-action="jump-date" data-date="${k}">
                <span class="mini-day-label"><span>${dayLabels[i]}</span><span>${Number(k.slice(-2))}</span></span>
                <span class="mini-day-dot ${e?.period ? "has-period" : ""}" style="${dotStyle}">
                  ${mood ? mood.emoji : e?.period ? "🩸" : ""}
                </span>
                <span class="mini-day-workout">${e?.workouts?.length ? `💪${e.workouts.length}` : ""}</span>
              </button>
            `;
          })
          .join("")}
      </div>
    `;
  } else if (range === "month") {
    keys = getMonthKeys(year, monthIdx);
    rangeLabel = `${t(lang, "monthsLong")[monthIdx]} ${year}`;
    trendPoints = keys.map((k) => {
      const e = state.entries[k];
      return {
        label: String(Number(k.slice(-2))),
        value: e?.mood ?? null,
        period: Boolean(e?.period),
        workouts: e?.workouts?.length || 0,
        dateKey: k
      };
    });
    extraVisual = `
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">${t(lang, "calendarOverview")}</h2>
          <span class="card-hint">${t(lang, "tapDayToEdit")}</span>
        </div>
        ${renderMonthCalendar(year, monthIdx, state.entries, state.todayKey, lang)}
        <div class="chart-legend">
          <span class="legend-item"><span class="legend-swatch-period"></span>${t(lang, "periodBandLegend")}</span>
          <span class="legend-item">💪 ${t(lang, "workoutCountLegend")}</span>
        </div>
      </section>
    `;
  } else {
    // year
    keys = [];
    const monthsShort = t(lang, "monthsShort");
    trendPoints = monthsShort.map((mName, idx) => {
      const mKeys = getMonthKeys(year, idx);
      keys.push(...mKeys);
      const sum = summarizeKeys(mKeys, state.entries, state.settings.workouts);
      return {
        label: mName,
        value: sum.avgMood !== null ? Number(sum.avgMood.toFixed(2)) : null,
        period: false,
        workouts: sum.totalWorkouts
      };
    });
    rangeLabel = String(year);
    extraVisual = `
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">${t(lang, "yearInPixels")}</h2>
          <span class="card-hint">${t(lang, "tapDayToEdit")}</span>
        </div>
        ${renderYearPixels(year, state.entries, state.todayKey, lang)}
        <div class="chart-legend">
          <span class="legend-item"><span class="legend-swatch-period"></span>${t(lang, "periodBandLegend")}</span>
          <span class="legend-item">• ${t(lang, "workoutCountLegend")}</span>
        </div>
      </section>
    `;
  }

  const summary = summarizeKeys(keys, state.entries, state.settings.workouts);
  const avgMoodRounded = summary.avgMood !== null ? MOOD_BY_VALUE[Math.round(summary.avgMood)] : null;
  const hasAny = summary.moodDays > 0 || summary.periodDays > 0 || summary.totalWorkouts > 0;

  return `
    <header class="page-header">
      <div>
        <h1 class="page-title">${t(lang, "reportsTitle")}</h1>
        <p class="page-subtitle">${t(lang, "reportsSubtitle")}</p>
      </div>
    </header>

    <div class="segmented" role="tablist" aria-label="Report range">
      <button type="button" class="segmented-btn ${range === "week" ? "is-active" : ""}" data-action="set-report-range" data-range="week">${t(lang, "rangeWeek")}</button>
      <button type="button" class="segmented-btn ${range === "month" ? "is-active" : ""}" data-action="set-report-range" data-range="month">${t(lang, "rangeMonth")}</button>
      <button type="button" class="segmented-btn ${range === "year" ? "is-active" : ""}" data-action="set-report-range" data-range="year">${t(lang, "rangeYear")}</button>
    </div>

    <div class="date-bar">
      <button type="button" class="date-nav-btn" data-action="shift-report" data-delta="-1" aria-label="Previous period">${ICONS.chevronLeft}</button>
      <div class="range-label">${escapeHtml(rangeLabel)}</div>
      <button type="button" class="date-nav-btn" data-action="shift-report" data-delta="1" aria-label="Next period">${ICONS.chevronRight}</button>
    </div>

    <div class="dashboard-grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr))">
      <div class="stat-card">
        <span class="stat-label">${t(lang, "avgMood")}</span>
        <span class="stat-value">${summary.avgMood !== null ? `${avgMoodRounded.emoji} ${summary.avgMood.toFixed(1)}` : "–"}</span>
        <span class="stat-sub">${summary.moodDays} ${t(lang, "moodDays").toLowerCase()}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">${t(lang, "periodDays")}</span>
        <span class="stat-value" style="color:${summary.periodDays > 0 ? "var(--period-text)" : "var(--text)"}">🩸 ${summary.periodDays}</span>
        <span class="stat-sub">${t(lang, "daysUnit")}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">${t(lang, "totalWorkouts")}</span>
        <span class="stat-value" style="color:var(--accent-text)">💪 ${summary.totalWorkouts}</span>
        <span class="stat-sub">${t(lang, "workoutsDoneOf")}</span>
      </div>
    </div>

    ${
      !hasAny
        ? `<section class="card"><div class="empty-state"><div class="empty-state-emoji">📊</div><p>${t(lang, "noEntriesInRange")}</p></div></section>`
        : `
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">${range === "year" ? t(lang, "monthlyAvgTrend") : t(lang, "moodTrend")}</h2>
        </div>
        <div class="chart-box">
          ${renderMoodTrendSVG(trendPoints, { showWorkouts: true })}
        </div>
        <div class="chart-legend">
          ${range !== "year" ? `<span class="legend-item"><span class="legend-swatch-period"></span>${t(lang, "periodBandLegend")}</span>` : ""}
          <span class="legend-item"><span class="legend-swatch" style="background:var(--accent)"></span>${t(lang, "workoutCountLegend")}</span>
        </div>
        ${range === "week" ? extraVisual : ""}
      </section>

      ${range !== "week" ? extraVisual : ""}

      <section class="card">
        <h2 class="card-title">${t(lang, "moodDistribution")}</h2>
        ${renderDistributionBars(summary.moodCounts, summary.moodDays, lang)}
      </section>

      <section class="card">
        <h2 class="card-title">${t(lang, "workoutBreakdown")}</h2>
        ${renderWorkoutBars(state.settings.workouts, summary.workoutCounts, lang)}
      </section>
    `
    }
  `;
}

function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const srgb = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function effectiveThemeColors(theme) {
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches;
  const isDark = theme === "dark" || (theme === "auto" && prefersDark);
  return isDark ? { text: "#eef3ee", bg: "#111612" } : { text: "#161d17", bg: "#f5f7f3" };
}

export function renderSettingsView(state) {
  const lang = state.settings.language;
  const theme = state.settings.theme;
  const textColor = state.settings.textColor || null;
  const bgColor = state.settings.bgColor || null;
  const themeDefaults = effectiveThemeColors(theme);
  const effectiveText = textColor || themeDefaults.text;
  const effectiveBg = bgColor || themeDefaults.bg;
  const contrast = contrastRatio(effectiveText, effectiveBg);
  const lowContrast = contrast < 4.5;
  const isStandalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches || window.navigator?.standalone === true;

  const fontSwatches = FONT_COLOR_PRESETS.map((p) => {
    const active = textColor === p.value;
    const label = p.labelKey ? t(lang, p.labelKey) : p.label;
    if (p.swatch === "auto") {
      return `<button type="button" class="color-swatch swatch-auto ${active ? "is-active" : ""}" data-action="set-text-color" data-color="" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}" aria-pressed="${active}">A</button>`;
    }
    return `<button type="button" class="color-swatch ${active ? "is-active" : ""}" data-action="set-text-color" data-color="${p.value}" style="background:${p.value}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}" aria-pressed="${active}"></button>`;
  }).join("");

  const bgSwatches = BG_COLOR_PRESETS.map((p) => {
    const active = bgColor === p.value;
    const label = p.labelKey ? t(lang, p.labelKey) : p.label;
    if (p.swatch === "auto") {
      return `<button type="button" class="color-swatch swatch-auto ${active ? "is-active" : ""}" data-action="set-bg-color" data-color="" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}" aria-pressed="${active}">↺</button>`;
    }
    return `<button type="button" class="color-swatch ${active ? "is-active" : ""}" data-action="set-bg-color" data-color="${p.value}" style="background:${p.value}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}" aria-pressed="${active}"></button>`;
  }).join("");

  const workoutRows = state.settings.workouts
    .map(
      (w, idx) => `
      <div class="workout-editor-row">
        <input
          type="text"
          class="emoji-input"
          data-workout-idx="${idx}"
          data-field="icon"
          value="${escapeHtml(w.icon)}"
          maxlength="4"
          aria-label="Workout ${idx + 1} emoji"
        />
        <input
          type="text"
          class="text-input"
          data-workout-idx="${idx}"
          data-field="name"
          value="${escapeHtml(w.name)}"
          maxlength="28"
          aria-label="Workout ${idx + 1} name"
        />
      </div>
    `
    )
    .join("");

  const colorRefHtml = MOODS.map(
    (m) => `
    <div class="mood-ref-chip" style="background:${m.color};color:${m.ink}">
      <span>${m.emoji}</span>
      <span>${m.value} · ${escapeHtml(moodLabel(m, lang))} (${escapeHtml(moodColorName(m, lang))})</span>
    </div>
  `
  ).join("");

  const backupText = state.lastBackupAt ? formatDateTime(state.lastBackupAt, lang) : t(lang, "neverBackedUp");
  const storageText = state.persistence.persisted ? t(lang, "storageProtected") : t(lang, "storageStandard");

  return `
    <header class="page-header">
      <div>
        <h1 class="page-title">${t(lang, "settingsTitle")}</h1>
        <p class="page-subtitle">${t(lang, "settingsSubtitle")}</p>
      </div>
    </header>

    <section class="card">
      <h2 class="card-title">📲 ${t(lang, "installTitle")}</h2>
      <p class="card-hint">${t(lang, "installDesc")}</p>
      ${
        isStandalone
          ? `<div class="info-box"><strong>✓ ${t(lang, "installAlready")}</strong></div>`
          : state.deferredInstallPrompt
            ? `<button type="button" class="btn btn-primary" data-action="install-pwa">${t(lang, "installBtn")}</button>`
            : `<div class="info-box">${t(lang, "installHelpAndroid")}</div>`
      }
    </section>

    <section class="card">
      <h2 class="card-title">💾 ${t(lang, "backupTitle")}</h2>
      <p class="card-hint">${t(lang, "backupDesc")}</p>
      <div class="today-summary-strip">
        <span class="badge ${state.lastBackupAt ? "badge-accent" : "badge-warning"}">${t(lang, "lastBackupLabel")} ${escapeHtml(backupText)}</span>
        <span class="badge">${t(lang, "storageStatusLabel")} ${escapeHtml(storageText)}</span>
      </div>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" data-action="export-json">⬇️ ${t(lang, "exportBtn")}</button>
        <button type="button" class="btn btn-secondary" data-action="share-backup">📤 ${t(lang, "shareBackupBtn")}</button>
        <label class="btn btn-secondary" style="cursor:pointer">
          ⬆️ ${t(lang, "importBtn")}
          <input type="file" accept="application/json,.json" class="file-input-hidden" data-action="import-json" />
        </label>
      </div>
      <p class="card-hint">${t(lang, "shareBackupHint")}</p>
    </section>

    <section class="card">
      <h2 class="card-title">📊 ${t(lang, "exportFormatsTitle")}</h2>
      <p class="card-hint">${t(lang, "exportFormatsDesc")}</p>
      <div class="export-grid">
        <button type="button" class="btn btn-secondary export-btn" data-action="export-format" data-format="csv">📄 ${t(lang, "exportCsvBtn")}</button>
        <button type="button" class="btn btn-secondary export-btn" data-action="export-format" data-format="txt">📝 ${t(lang, "exportTxtBtn")}</button>
        <button type="button" class="btn btn-secondary export-btn" data-action="export-format" data-format="xlsx">📗 ${t(lang, "exportXlsxBtn")}</button>
        <button type="button" class="btn btn-secondary export-btn" data-action="export-format" data-format="ods">📘 ${t(lang, "exportOdsBtn")}</button>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title">🎨 ${t(lang, "appearanceTitle")}</h2>
      <div class="settings-row">
        <span style="font-weight:700">${t(lang, "languageLabel")}</span>
        <div class="pill-group">
          <button type="button" class="pill-option ${lang === "en" ? "is-active" : ""}" data-action="set-lang" data-lang="en">English</button>
          <button type="button" class="pill-option ${lang === "de" ? "is-active" : ""}" data-action="set-lang" data-lang="de">Deutsch</button>
        </div>
      </div>
      <div class="settings-row">
        <span style="font-weight:700">${t(lang, "themeLabel")}</span>
        <div class="pill-group">
          <button type="button" class="pill-option ${theme === "auto" ? "is-active" : ""}" data-action="set-theme" data-theme="auto">${t(lang, "themeAuto")}</button>
          <button type="button" class="pill-option ${theme === "light" ? "is-active" : ""}" data-action="set-theme" data-theme="light">${t(lang, "themeLight")}</button>
          <button type="button" class="pill-option ${theme === "dark" ? "is-active" : ""}" data-action="set-theme" data-theme="dark">${t(lang, "themeDark")}</button>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="card-header" style="flex-wrap:wrap">
        <div>
          <h2 class="card-title">🖌️ ${t(lang, "customColorsTitle")}</h2>
          <p class="card-hint">${t(lang, "customColorsDesc")}</p>
        </div>
        ${
          textColor || bgColor
            ? `<button type="button" class="btn btn-secondary btn-sm" data-action="reset-colors">${t(lang, "resetColorsBtn")}</button>`
            : ""
        }
      </div>

      <div class="color-control">
        <div class="color-control-head">
          <label for="picker-text-color" style="font-weight:700">${t(lang, "textColorLabel")}</label>
          <div class="color-picker-wrap">
            <span class="color-hex-tag" id="text-color-label">${textColor || t(lang, "defaultWord")}</span>
            <input type="color" id="picker-text-color" class="color-input" data-action="pick-text-color" value="${effectiveText}" aria-label="${escapeHtml(t(lang, "textColorLabel"))}" />
          </div>
        </div>
        <div class="swatch-row">${fontSwatches}</div>
      </div>

      <div class="color-control">
        <div class="color-control-head">
          <label for="picker-bg-color" style="font-weight:700">${t(lang, "bgColorLabel")}</label>
          <div class="color-picker-wrap">
            <span class="color-hex-tag" id="bg-color-label">${bgColor || t(lang, "defaultWord")}</span>
            <input type="color" id="picker-bg-color" class="color-input" data-action="pick-bg-color" value="${effectiveBg}" aria-label="${escapeHtml(t(lang, "bgColorLabel"))}" />
          </div>
        </div>
        <div class="swatch-row">${bgSwatches}</div>
      </div>

      <div class="color-preview-box" id="color-preview-box" style="background:${effectiveBg};color:${effectiveText}">
        <span style="font-weight:800">${t(lang, "previewSample")}</span>
        <span class="badge ${lowContrast ? "badge-warning" : "badge-accent"}" id="contrast-badge">
          ${lowContrast ? `⚠️ ${t(lang, "contrastWarning")}` : `✓ ${t(lang, "contrastGood")}`} (${contrast.toFixed(1)}:1)
        </span>
      </div>
    </section>

    <section class="card">
      <div>
        <h2 class="card-title">💪 ${t(lang, "customizeWorkoutsTitle")}</h2>
        <p class="card-hint">${t(lang, "customizeWorkoutsDesc")}</p>
      </div>
      <form id="workouts-form" class="workout-editor-list">
        ${workoutRows}
        <div class="btn-row" style="margin-top:6px">
          <button type="submit" class="btn btn-primary btn-sm">${t(lang, "saveWorkoutsBtn")}</button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="reset-workouts">${t(lang, "resetWorkoutsBtn")}</button>
        </div>
      </form>
    </section>

    <section class="card">
      <h2 class="card-title">${t(lang, "moodRefTitle")}</h2>
      <div class="mood-ref-grid">${colorRefHtml}</div>
    </section>

    <section class="card">
      <h2 class="card-title">🧪 ${t(lang, "demoTitle")}</h2>
      <p class="card-hint">${t(lang, "demoDesc")}</p>
      <div>
        <button type="button" class="btn btn-secondary" data-action="load-demo">${t(lang, "loadDemoBtn")}</button>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title" style="color:var(--danger)">${t(lang, "dangerTitle")}</h2>
      <p class="card-hint">${t(lang, "dangerDesc")}</p>
      <div>
        <button type="button" class="btn btn-danger" data-action="confirm-clear">${t(lang, "clearAllBtn")}</button>
      </div>
    </section>
  `;
}
