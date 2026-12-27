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

// points: Array<{ label, value (1..6 or null), period (bool), workouts (int), dateKey? }>
export function renderMoodTrendSVG(points, { showWorkouts = true } = {}) {
  if (!points || points.length === 0) return "";
  const W = 640;
  const H = showWorkouts ? 260 : 218;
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

  // Connected line segments (break across unlogged gaps? Connect softly with dashed or solid segments)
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
      return `<text x="${x.toFixed(1)}" y="${(plotBottom + 26).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--text-muted)">${escapeHtml(pt.label)}</text>`;
    })
    .join("");

  // Optional workout mini-bars row
  let workoutSvg = "";
  if (showWorkouts) {
    const maxW = Math.max(1, ...points.map((p) => p.workouts || 0));
    const baseY = H - 10;
    const barMaxH = 26;
    const barW = Math.max(4, Math.min(18, slotW * 0.6));
    workoutSvg = points
      .map((pt, i) => {
        const count = pt.workouts || 0;
        if (count <= 0) return "";
        const h = Math.max(5, (count / maxW) * barMaxH);
        const x = getX(i) - barW / 2;
        return `
          <rect x="${x.toFixed(1)}" y="${(baseY - h).toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="var(--accent)" opacity="0.88">
            <title>${escapeHtml(pt.label)}: ${count}</title>
          </rect>
        `;
      })
      .join("");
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

export function renderMonthCalendar(year, monthIndex, entries, todayKey, lang) {
  const keys = getMonthKeys(year, monthIndex);
  const firstOffset = mondayIndex(parseDateKey(keys[0]));
  const weekdays = t(lang, "weekdaysShort");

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
      const style = mood ? `background:${mood.color};color:${mood.ink};border-color:rgba(0,0,0,0.22);` : "";
      const cls = ["cal-cell", isToday ? "is-today" : "", hasPeriod ? "has-period" : ""].filter(Boolean).join(" ");
      return `
        <button type="button" class="${cls}" style="${style}" data-action="jump-date" data-date="${key}" aria-label="${key}">
          <span class="cal-cell-num">${dayNum}</span>
          <span class="cal-cell-emoji">${mood ? mood.emoji : hasPeriod ? "🩸" : ""}</span>
          ${wCount > 0 ? `<span class="cal-cell-dot">${wCount}×</span>` : `<span style="height:12px"></span>`}
        </button>
      `;
    })
    .join("");

  return `<div class="cal-weekdays">${headerHtml}</div><div class="cal-grid">${blanks}${cells}</div>`;
}

export function renderYearPixels(year, entries, todayKey, lang) {
  const months = t(lang, "monthsShort");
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
              const style = mood ? `background:${mood.color};border-color:rgba(0,0,0,0.22);` : "";
              const cls = [
                "year-pixel",
                e?.period ? "has-period" : "",
                e?.workouts?.length ? "has-workout" : "",
                key === todayKey ? "is-today" : ""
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

export function renderDistributionBars(counts, total, lang) {
  const safeTotal = Math.max(1, total);
  return `
    <div class="bar-list">
      ${MOODS.map((m) => {
        const count = counts[m.value] || 0;
        const pct = Math.round((count / safeTotal) * 100);
        return `
          <div class="bar-row">
            <div class="bar-label">
              <span>${m.emoji}</span>
              <span>${escapeHtml(moodLabel(m, lang))}</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill" style="width:${pct}%;background:${m.color}"></div>
            </div>
            <div class="bar-value">${count}</div>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

export function renderWorkoutBars(workouts, counts, lang) {
  const max = Math.max(1, ...workouts.map((w) => counts[w.id] || 0));
  const unit = t(lang, "timesUnit");
  return `
    <div class="bar-list">
      ${workouts
        .map((w) => {
          const count = counts[w.id] || 0;
          const pct = Math.round((count / max) * 100);
          return `
            <div class="bar-row">
              <div class="bar-label">
                <span>${escapeHtml(w.icon)}</span>
                <span>${escapeHtml(w.name)}</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${pct}%;background:var(--accent)"></div>
              </div>
              <div class="bar-value">${count}${unit}</div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}
