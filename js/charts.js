import { MOODS, MOOD_BY_VALUE, moodLabel, t } from "./constants.js";
import { getMonthKeys, mondayIndex, parseDateKey } from "./date.js";

export function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderProgressRing(value, max, size = 76) {
  const safeMax = Math.max(1, max);
  const pct = Math.min(1, Math.max(0, value / safeMax));
  const stroke = 9;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct);
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true" style="flex-shrink:0">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--surface-muted)" stroke-width="${stroke}" />
      <circle
        cx="${size / 2}"
        cy="${size / 2}"
        r="${r}"
        fill="none"
        stroke="var(--accent)"
        stroke-width="${stroke}"
        stroke-linecap="round"
        stroke-dasharray="${circ.toFixed(2)}"
        stroke-dashoffset="${offset.toFixed(2)}"
        transform="rotate(-90 ${size / 2} ${size / 2})"
      />
      <text x="50%" y="54%" text-anchor="middle" font-size="18" font-weight="800" fill="var(--text)">${value}/${max}</text>
    </svg>
  `;
}

// Distinct, calm, high-contrast colors for workout pie slices
export const WORKOUT_COLORS = [
  "#069a2e",
  "#2f7ed8",
  "#f59e0b",
  "#9b59b6",
  "#e65c4f",
  "#14b8a6",
  "#64748b"
];

// points: Array<{ label, value (1..6 or null), period (bool), workouts (int), dateKey? }>
export function renderMoodTrendSVG(points, { showWorkouts = true } = {}) {
  if (!points || points.length === 0) return "";
  const W = 640;
  const H = showWorkouts ? 248 : 214;
  const padL = 56;
  const padR = 20;
  const padT = 18;
  const plotH = 152;
  const plotBottom = padT + plotH;
  const plotW = W - padL - padR;
  const n = points.length;
  const stepX = n > 1 ? plotW / (n - 1) : plotW;
  const slotW = n > 1 ? Math.min(34, Math.max(8, plotW / n - 2)) : 34;

  const getX = (i) => (n === 1 ? padL + plotW / 2 : padL + i * stepX);
  const getY = (val) => padT + ((6 - val) / 5) * plotH;

  // Horizontal guide lines for 1..6
  const guides = [6, 5, 4, 3, 2, 1]
    .map((m) => {
      const y = getY(m);
      const mood = MOOD_BY_VALUE[m];
      return `
        <line x1="${padL - 8}" y1="${y.toFixed(1)}" x2="${W - padR + 4}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1" stroke-dasharray="${m === 4 ? "4 4" : "none"}" opacity="0.8"/>
        <text x="${padL - 18}" y="${(y + 5).toFixed(1)}" text-anchor="end" font-size="14">${mood.emoji}</text>
      `;
    })
    .join("");

  // Period vertical soft bands
  const periodBands = points
    .map((pt, i) => {
      if (!pt.period) return "";
      const x = getX(i) - slotW / 2;
      return `<rect x="${Math.max(padL - 4, x).toFixed(1)}" y="${padT - 6}" width="${slotW.toFixed(1)}" height="${(plotH + 12).toFixed(1)}" rx="6" fill="var(--period)" opacity="0.18"/>`;
    })
    .join("");

  // Connected line segments
  const segments = [];
  let current = [];
  for (let i = 0; i < points.length; i += 1) {
    const pt = points[i];
    if (pt.value !== null && pt.value !== undefined) {
      current.push(`${getX(i).toFixed(1)},${getY(pt.value).toFixed(1)}`);
    } else if (current.length > 1) {
      segments.push(current.join(" "));
      current = [];
    } else {
      current = [];
    }
  }
  if (current.length > 1) segments.push(current.join(" "));

  const lineSvg = segments
    .map(
      (pts) =>
        `<polyline points="${pts}" fill="none" stroke="var(--text-muted)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" opacity="0.65"/>`
    )
    .join("");

  // Dots colored with exact Stimmung.pdf palette
  const dotRadius = n <= 12 ? 7 : n <= 31 ? 4.8 : 6;
  const dots = points
    .map((pt, i) => {
      if (pt.value === null || pt.value === undefined) return "";
      const rounded = Math.min(6, Math.max(1, Math.round(pt.value)));
      const mood = MOOD_BY_VALUE[rounded];
      const cx = getX(i);
      const cy = getY(pt.value);
      const title = `${pt.label}: ${pt.value.toFixed(Number.isInteger(pt.value) ? 0 : 1)} / 6`;
      return `
        <g>
          <title>${escapeHtml(title)}</title>
          <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${dotRadius + 1.5}" fill="var(--surface)" stroke="rgba(128,128,128,0.4)" stroke-width="1"/>
          <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${dotRadius}" fill="${mood.color}" stroke="rgba(0,0,0,0.35)" stroke-width="1"/>
        </g>
      `;
    })
    .join("");

  // X-axis labels (thin out on dense month view)
  const labelEvery = n <= 12 ? 1 : n <= 20 ? 2 : 5;
  const xLabels = points
    .map((pt, i) => {
      if (i % labelEvery !== 0 && i !== n - 1) return "";
      const x = getX(i);
      return `<text x="${x.toFixed(1)}" y="${(plotBottom + 24).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--text-muted)">${escapeHtml(pt.label)}</text>`;
    })
    .join("");

  // Clean integrated workout dot row anchored on a subtle baseline (replaces detached floating green bars)
  let workoutSvg = "";
  if (showWorkouts) {
    const dividerY = plotBottom + 36;
    const laneY = dividerY + 20;
    const isDense = n > 14;
    const dotR = isDense ? 4.2 : 5.2;
    workoutSvg = `
      <line x1="${padL - 8}" y1="${dividerY}" x2="${W - padR + 4}" y2="${dividerY}" stroke="var(--border)" stroke-width="1"/>
      <text x="${padL - 18}" y="${(laneY + 4).toFixed(1)}" text-anchor="end" font-size="13">💪🏻</text>
      ${points
        .map((pt, i) => {
          const count = pt.workouts || 0;
          const cx = getX(i);
          if (count <= 0) {
            return `<circle cx="${cx.toFixed(1)}" cy="${laneY.toFixed(1)}" r="1.8" fill="var(--border-strong)" opacity="0.5"/>`;
          }
          if (count === 1 || n > 20) {
            const labelText = count > 1 && !isDense ? String(count) : "";
            return `
              <g>
                <title>${escapeHtml(pt.label)}: ${count} workout${count === 1 ? "" : "s"}</title>
                <circle cx="${cx.toFixed(1)}" cy="${laneY.toFixed(1)}" r="${(dotR + (count > 1 && isDense ? 1.4 : 0)).toFixed(1)}" fill="var(--accent)"/>
                ${labelText ? `<text x="${cx.toFixed(1)}" y="${(laneY + 3.5).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="800" fill="#ffffff">${labelText}</text>` : ""}
              </g>
            `;
          }
          // Stacked crisp badge pill showing exact workout count (week/year views)
          return `
            <g>
              <title>${escapeHtml(pt.label)}: ${count} workouts</title>
              <circle cx="${cx.toFixed(1)}" cy="${laneY.toFixed(1)}" r="${(dotR + 3.2).toFixed(1)}" fill="var(--accent)"/>
              <text x="${cx.toFixed(1)}" y="${(laneY + 3.4).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#ffffff">${count}</text>
            </g>
          `;
        })
        .join("")}
    `;
  }

  return `
    <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Mood trend chart">
      ${guides}
      ${periodBands}
      ${lineSvg}
      ${dots}
      ${xLabels}
      ${workoutSvg}
    </svg>
  `;
}

export function renderMonthCalendar(
  year,
  monthIndex,
  entries,
  todayKey,
  lang,
  { moodFilter = null, showSymbols = { period: true, workout: true, note: true } } = {}
) {
  const keys = getMonthKeys(year, monthIndex);
  const firstOffset = mondayIndex(parseDateKey(keys[0]));
  const weekdays = t(lang, "weekdaysShort");
  const filterActive = moodFilter instanceof Set && moodFilter.size > 0 && moodFilter.size < 6;

  const headerHtml = weekdays.map((d) => `<div class="cal-weekday">${d}</div>`).join("");
  const blanks = Array.from({ length: firstOffset }, () => `<div class="cal-cell is-empty"></div>`).join("");

  const cells = keys
    .map((key) => {
      const dayNum = Number(key.slice(-2));
      const entry = entries[key];
      const mood = entry?.mood ? MOOD_BY_VALUE[entry.mood] : null;
      const isToday = key === todayKey;
      const hasPeriod = Boolean(entry?.period);
      const wCount = entry?.workouts?.length || 0;
      const hasNote = Boolean(entry?.note && entry.note.trim());
      const matchesFilter = !filterActive || (mood && moodFilter.has(mood.value));

      const style = mood ? `background:${mood.color};color:${mood.ink};border-color:rgba(0,0,0,0.22);` : "";
      const cls = [
        "cal-cell",
        isToday ? "is-today" : "",
        hasPeriod && showSymbols.period ? "has-period" : "",
        filterActive && !matchesFilter ? "is-dimmed" : ""
      ]
        .filter(Boolean)
        .join(" ");

      const badges = [];
      if (hasPeriod && showSymbols.period) {
        badges.push(`<span class="cal-sym" aria-label="Period">🩸</span>`);
      }
      if (wCount > 0 && showSymbols.workout) {
        badges.push(`<span class="cal-sym" aria-label="Workout">💪🏻${wCount > 1 ? wCount : ""}</span>`);
      }
      if (hasNote && showSymbols.note) {
        badges.push(`<span class="cal-sym" aria-label="Note">🖊️</span>`);
      }

      return `
        <button type="button" class="${cls}" style="${style}" data-action="jump-date" data-date="${key}" aria-label="${key}">
          <span class="cal-cell-num">${dayNum}</span>
          <span class="cal-cell-emoji">${mood ? mood.emoji : ""}</span>
          <span class="cal-cell-syms">${badges.join("")}</span>
        </button>
      `;
    })
    .join("");

  return `<div class="cal-weekdays">${headerHtml}</div><div class="cal-grid">${blanks}${cells}</div>`;
}

export function renderYearPixels(year, entries, todayKey, lang, { moodFilter = null } = {}) {
  const months = t(lang, "monthsShort");
  const filterActive = moodFilter instanceof Set && moodFilter.size > 0 && moodFilter.size < 6;
  return `
    <div class="year-grid">
      ${months
        .map((mName, mIdx) => {
          const keys = getMonthKeys(year, mIdx);
          const firstOffset = mondayIndex(parseDateKey(keys[0]));
          const moodVals = keys.map((k) => entries[k]?.mood).filter((v) => v !== null && v !== undefined);
          const avg = moodVals.length ? (moodVals.reduce((a, b) => a + b, 0) / moodVals.length).toFixed(1) : "–";

          const blanks = Array.from({ length: firstOffset }, () => `<div class="year-pixel is-empty"></div>`).join("");
          const pixels = keys
            .map((key) => {
              const e = entries[key];
              const mood = e?.mood ? MOOD_BY_VALUE[e.mood] : null;
              const matches = !filterActive || (mood && moodFilter.has(mood.value));
              const style = mood ? `background:${mood.color};border-color:rgba(0,0,0,0.22);` : "";
              const cls = [
                "year-pixel",
                e?.period ? "has-period" : "",
                e?.workouts?.length ? "has-workout" : "",
                key === todayKey ? "is-today" : "",
                filterActive && !matches ? "is-dimmed" : ""
              ]
                .filter(Boolean)
                .join(" ");
              return `<button type="button" class="${cls}" style="${style}" data-action="jump-date" data-date="${key}" title="${key}" aria-label="${key}"></button>`;
            })
            .join("");

          return `
            <div class="year-month">
              <div class="year-month-head">
                <span>${mName}</span>
                <span class="year-month-avg">${avg}</span>
              </div>
              <div class="year-pixels">${blanks}${pixels}</div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function formatStatVal(count, total, valueMode, suffix = "") {
  if (valueMode === "percent") {
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    return `${pct}%`;
  }
  return `${count}${suffix}`;
}

// items: Array<{ label, emoji, count, color, isDarkSlice? }>
export function renderPieChartSVG(items, { valueMode = "count", unit = "", emptyLabel = "0" } = {}) {
  const positive = items.filter((item) => item.count > 0);
  const total = positive.reduce((sum, item) => sum + item.count, 0);

  if (total === 0) {
    return `<div class="empty-state" style="padding:16px 8px"><p class="card-hint">${escapeHtml(emptyLabel)}</p></div>`;
  }

  const size = 200;
  const cx = size / 2;
  const cy = size / 2;
  const r = 74;
  const innerR = 40;

  let startAngle = -Math.PI / 2;
  const slices = positive.map((item) => {
    const fraction = item.count / total;
    const pct = Math.round(fraction * 100);
    const valStr = valueMode === "percent" ? `${pct}%` : `${item.count}${unit}`;
    const title = `${item.label}: ${item.count}${unit} (${pct}%)`;

    if (fraction >= 0.9999) {
      return `
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="${item.color}" stroke="${item.isDarkSlice ? "rgba(255,255,255,0.45)" : "var(--surface)"}" stroke-width="2">
          <title>${escapeHtml(title)}</title>
        </circle>
      `;
    }

    const angle = fraction * Math.PI * 2;
    const endAngle = startAngle + angle;
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const largeArc = angle > Math.PI ? 1 : 0;
    const path = `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;

    startAngle = endAngle;
    return `
      <path d="${path}" fill="${item.color}" stroke="${item.isDarkSlice ? "rgba(255,255,255,0.45)" : "var(--surface)"}" stroke-width="2" stroke-linejoin="round">
        <title>${escapeHtml(title)}</title>
      </path>
    `;
  });

  const legend = items
    .map((item) => {
      const valStr = formatStatVal(item.count, total, valueMode, unit);
      return `
        <div class="pie-legend-row ${item.count === 0 ? "is-zero" : ""}">
          <span class="pie-dot" style="background:${item.color};${item.isDarkSlice ? "border-color:rgba(255,255,255,0.55);" : ""}"></span>
          <span class="pie-label">${escapeHtml(item.emoji)} ${escapeHtml(item.label)}</span>
          <span class="pie-val">${valStr}</span>
        </div>
      `;
    })
    .join("");

  return `
    <div class="pie-layout">
      <svg class="pie-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="Breakdown pie chart">
        ${slices.join("")}
        <circle cx="${cx}" cy="${cy}" r="${innerR}" fill="var(--surface)" stroke="var(--border)" stroke-width="1"/>
        <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="20" font-weight="850" fill="var(--text)">${total}</text>
        <text x="${cx}" y="${cy + 15}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--text-muted)">${valueMode === "percent" ? "100%" : "total"}</text>
      </svg>
      <div class="pie-legend">${legend}</div>
    </div>
  `;
}

export function renderDistributionBars(counts, _total, lang, { moodFilter = null, valueMode = "count" } = {}) {
  const list = MOODS.filter((m) => !moodFilter || moodFilter.size === 0 || moodFilter.has(m.value));
  const filteredTotal = list.reduce((sum, m) => sum + (counts[m.value] || 0), 0);
  const safeTotal = Math.max(1, filteredTotal);
  return `
    <div class="bar-list">
      ${list
        .map((m) => {
          const count = counts[m.value] || 0;
          const pct = filteredTotal > 0 ? Math.round((count / safeTotal) * 100) : 0;
          const display = formatStatVal(count, filteredTotal, valueMode);
          return `
            <div class="bar-row">
              <div class="bar-label">
                <span>${m.emoji}</span>
                <span>${escapeHtml(moodLabel(m, lang))}</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${pct}%;background:${m.color}"></div>
              </div>
              <div class="bar-value">${display}</div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

export function renderWorkoutBars(workouts, counts, lang, { workoutFilter = null, valueMode = "count" } = {}) {
  const list = workouts.filter((w) => !workoutFilter || workoutFilter.size === 0 || workoutFilter.has(w.id));
  const filteredTotal = list.reduce((sum, w) => sum + (counts[w.id] || 0), 0);
  const max = Math.max(1, ...list.map((w) => counts[w.id] || 0));
  const unit = t(lang, "timesUnit");
  return `
    <div class="bar-list">
      ${list
        .map((w, idx) => {
          const count = counts[w.id] || 0;
          const pctBar = valueMode === "percent"
            ? (filteredTotal > 0 ? Math.round((count / filteredTotal) * 100) : 0)
            : Math.round((count / max) * 100);
          const display = formatStatVal(count, filteredTotal, valueMode, unit);
          const origIdx = workouts.findIndex((orig) => orig.id === w.id);
          const color = WORKOUT_COLORS[(origIdx >= 0 ? origIdx : idx) % WORKOUT_COLORS.length];
          return `
            <div class="bar-row">
              <div class="bar-label">
                <span>${escapeHtml(w.icon)}</span>
                <span>${escapeHtml(w.name)}</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${pctBar}%;background:${color}"></div>
              </div>
              <div class="bar-value">${display}</div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}
