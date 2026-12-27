// Local-timezone-safe date helpers (never shifts days due to UTC offsets)

export function pad2(n) {
  return String(n).padStart(2, "0");
}

export function toDateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function isValidDateKey(key) {
  if (typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const d = parseDateKey(key);
  return toDateKey(d) === key;
}

export function addDays(key, delta) {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + delta);
  return toDateKey(d);
}

export function diffDays(aKey, bKey) {
  const a = parseDateKey(aKey);
  const b = parseDateKey(bKey);
  return Math.round((b - a) / 86400000);
}

export function mondayIndex(date) {
  // 0 = Monday ... 6 = Sunday
  return (date.getDay() + 6) % 7;
}

export function startOfWeek(key) {
  const d = parseDateKey(key);
  d.setDate(d.getDate() - mondayIndex(d));
  return toDateKey(d);
}

export function getWeekKeys(anchorKey) {
  const start = startOfWeek(anchorKey);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function getLastNDaysKeys(endKey, n) {
  return Array.from({ length: n }, (_, i) => addDays(endKey, i - (n - 1)));
}

export function getMonthKeys(year, monthIndex) {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  return Array.from({ length: daysInMonth }, (_, i) => `${year}-${pad2(monthIndex + 1)}-${pad2(i + 1)}`);
}

export function getISOWeekNumber(key) {
  const d = parseDateKey(key);
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dayNr = (target.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const firstDayNr = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - firstDayNr + 3);
  return 1 + Math.round((target - firstThursday) / 604800000);
}

export function formatLongDate(key, lang = "en") {
  const d = parseDateKey(key);
  const locale = lang === "de" ? "de-DE" : "en-US";
  return d.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function formatShortDate(key, lang = "en") {
  const d = parseDateKey(key);
  const locale = lang === "de" ? "de-DE" : "en-US";
  return d.toLocaleDateString(locale, { day: "numeric", month: "short" });
}

export function formatWeekRange(weekKeys, lang = "en") {
  const a = formatShortDate(weekKeys[0], lang);
  const b = formatShortDate(weekKeys[6], lang);
  const y = weekKeys[6].slice(0, 4);
  return `${a} – ${b}, ${y}`;
}

export function formatDateTime(iso, lang = "en") {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const locale = lang === "de" ? "de-DE" : "en-US";
  return d.toLocaleString(locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

// Period cycle helpers
export function getPeriodDayNumber(entries, dateKey) {
  if (!entries[dateKey]?.period) return 0;
  let day = 1;
  let cursor = addDays(dateKey, -1);
  while (entries[cursor]?.period && day < 60) {
    day += 1;
    cursor = addDays(cursor, -1);
  }
  return day;
}

export function getPeriodStarts(entries) {
  const periodDays = Object.keys(entries)
    .filter((k) => entries[k]?.period)
    .sort();
  const starts = [];
  for (let i = 0; i < periodDays.length; i += 1) {
    const key = periodDays[i];
    if (i === 0 || diffDays(periodDays[i - 1], key) > 1) {
      starts.push(key);
    }
  }
  return starts;
}

export function getCycleStats(entries) {
  const starts = getPeriodStarts(entries);
  const lastStart = starts.length ? starts[starts.length - 1] : null;
  const lengths = [];
  for (let i = 1; i < starts.length; i += 1) {
    const gap = diffDays(starts[i - 1], starts[i]);
    if (gap >= 15 && gap <= 60) lengths.push(gap);
  }
  const avgLength = lengths.length ? Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length) : null;
  return { starts, lastStart, avgLength };
}
