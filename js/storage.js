import { DEFAULT_SETTINGS, FLOW_LEVELS } from "./constants.js";
import { addDays, isValidDateKey, toDateKey } from "./date.js";

const DB_NAME = "moodmeter_db";
const DB_VERSION = 1;
const ENTRIES_STORE = "entries";
const META_STORE = "meta";
const FALLBACK_KEY = "moodmeter_fallback_v1";

let dbInstance = null;
let usingFallback = false;

function openDB() {
  if (dbInstance) return Promise.resolve(dbInstance);
  if (usingFallback || typeof indexedDB === "undefined") {
    usingFallback = true;
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(ENTRIES_STORE)) {
          db.createObjectStore(ENTRIES_STORE, { keyPath: "date" });
        }
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: "key" });
        }
      };
      req.onsuccess = () => {
        dbInstance = req.result;
        resolve(dbInstance);
      };
      req.onerror = () => {
        usingFallback = true;
        resolve(null);
      };
    } catch {
      usingFallback = true;
      resolve(null);
    }
  });
}

function readFallback() {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return { entries: {}, meta: {} };
    const parsed = JSON.parse(raw);
    return { entries: parsed.entries || {}, meta: parsed.meta || {} };
  } catch {
    return { entries: {}, meta: {} };
  }
}

function writeFallback(data) {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function normalizeEntry(dateKey, raw) {
  const moodNum = raw && raw.mood !== null && raw.mood !== undefined ? Number(raw.mood) : null;
  const mood = Number.isInteger(moodNum) && moodNum >= 1 && moodNum <= 6 ? moodNum : null;
  const period = Boolean(raw?.period);
  const flow = period && FLOW_LEVELS.includes(raw?.flow) ? raw.flow : null;
  const workouts = Array.isArray(raw?.workouts)
    ? [...new Set(raw.workouts.filter((id) => typeof id === "string" && id.trim().length > 0))]
    : [];
  const note = typeof raw?.note === "string" ? raw.note.slice(0, 2000) : "";
  const updatedAt =
    typeof raw?.updatedAt === "string" && !Number.isNaN(new Date(raw.updatedAt).getTime())
      ? raw.updatedAt
      : new Date().toISOString();
  return { date: dateKey, mood, period, flow, workouts, note, updatedAt };
}

export function isEntryEmpty(entry) {
  if (!entry) return true;
  return entry.mood === null && !entry.period && (!entry.workouts || entry.workouts.length === 0) && !entry.note?.trim();
}

function normalizeHexColor(val) {
  if (typeof val !== "string") return null;
  const trimmed = val.trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(trimmed) ? trimmed : null;
}

export function normalizeSettings(raw) {
  const language = raw?.language === "de" ? "de" : "en";
  const theme = ["auto", "light", "dark"].includes(raw?.theme) ? raw.theme : "auto";
  const textColor = normalizeHexColor(raw?.textColor);
  const bgColor = normalizeHexColor(raw?.bgColor);
  const baseWorkouts = DEFAULT_SETTINGS.workouts;
  const workouts = baseWorkouts.map((def, i) => {
    const incoming = Array.isArray(raw?.workouts)
      ? raw.workouts.find((w) => w && w.id === def.id) || raw.workouts[i]
      : null;
    const name = typeof incoming?.name === "string" && incoming.name.trim() ? incoming.name.trim().slice(0, 28) : def.name;
    const icon = typeof incoming?.icon === "string" && incoming.icon.trim() ? incoming.icon.trim().slice(0, 4) : def.icon;
    return { id: def.id, name, icon };
  });
  return { language, theme, textColor, bgColor, workouts };
}

export async function loadAllData() {
  const db = await openDB();
  if (!db) {
    const fb = readFallback();
    const entries = {};
    for (const [k, v] of Object.entries(fb.entries)) {
      if (isValidDateKey(k)) entries[k] = normalizeEntry(k, v);
    }
    return {
      entries,
      settings: normalizeSettings(fb.meta.settings),
      lastBackupAt: fb.meta.lastBackupAt || null
    };
  }

  return new Promise((resolve) => {
    const tx = db.transaction([ENTRIES_STORE, META_STORE], "readonly");
    const entriesReq = tx.objectStore(ENTRIES_STORE).getAll();
    const metaReq = tx.objectStore(META_STORE).getAll();

    tx.oncomplete = () => {
      const entries = {};
      for (const item of entriesReq.result || []) {
        if (item && isValidDateKey(item.date)) {
          entries[item.date] = normalizeEntry(item.date, item);
        }
      }
      const metaMap = {};
      for (const m of metaReq.result || []) {
        metaMap[m.key] = m.value;
      }
      resolve({
        entries,
        settings: normalizeSettings(metaMap.settings),
        lastBackupAt: metaMap.lastBackupAt || null
      });
    };

    tx.onerror = () => {
      resolve({ entries: {}, settings: normalizeSettings(null), lastBackupAt: null });
    };
  });
}

export async function saveEntry(entry) {
  const db = await openDB();
  const clean = normalizeEntry(entry.date, { ...entry, updatedAt: new Date().toISOString() });

  if (!db) {
    const fb = readFallback();
    if (isEntryEmpty(clean)) {
      delete fb.entries[clean.date];
    } else {
      fb.entries[clean.date] = clean;
    }
    writeFallback(fb);
    return clean;
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(ENTRIES_STORE, "readwrite");
    const store = tx.objectStore(ENTRIES_STORE);
    if (isEntryEmpty(clean)) {
      store.delete(clean.date);
    } else {
      store.put(clean);
    }
    tx.oncomplete = () => resolve(clean);
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveMeta(key, value) {
  const db = await openDB();
  if (!db) {
    const fb = readFallback();
    fb.meta[key] = value;
    writeFallback(fb);
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(META_STORE, "readwrite");
    tx.objectStore(META_STORE).put({ key, value });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function replaceAllEntries(entriesMap) {
  const db = await openDB();
  if (!db) {
    const fb = readFallback();
    fb.entries = {};
    for (const [k, v] of Object.entries(entriesMap)) {
      if (isValidDateKey(k)) {
        const clean = normalizeEntry(k, v);
        if (!isEntryEmpty(clean)) fb.entries[k] = clean;
      }
    }
    writeFallback(fb);
    return;
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(ENTRIES_STORE, "readwrite");
    const store = tx.objectStore(ENTRIES_STORE);
    store.clear();
    for (const [k, v] of Object.entries(entriesMap)) {
      if (isValidDateKey(k)) {
        const clean = normalizeEntry(k, v);
        if (!isEntryEmpty(clean)) store.put(clean);
      }
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllEntries() {
  return replaceAllEntries({});
}

export async function checkAndRequestPersistence() {
  if (!navigator.storage || typeof navigator.storage.persisted !== "function") {
    return { supported: false, persisted: false };
  }
  try {
    let persisted = await navigator.storage.persisted();
    if (!persisted && typeof navigator.storage.persist === "function") {
      persisted = await navigator.storage.persist();
    }
    return { supported: true, persisted };
  } catch {
    return { supported: false, persisted: false };
  }
}

export function buildBackupPayload({ entries, settings }) {
  const sortedEntries = {};
  for (const key of Object.keys(entries).sort()) {
    const clean = normalizeEntry(key, entries[key]);
    if (!isEntryEmpty(clean)) {
      sortedEntries[key] = clean;
    }
  }
  return {
    app: "foxabit",
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings: normalizeSettings(settings),
    entries: sortedEntries
  };
}

export function parseAndValidateBackup(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { valid: false };
  }
  if (!parsed || typeof parsed !== "object") return { valid: false };
  if (parsed.app && parsed.app !== "foxabit" && parsed.app !== "moodmeter") return { valid: false };
  if (!parsed.entries || typeof parsed.entries !== "object") return { valid: false };

  const entries = {};
  const sourceEntries = Array.isArray(parsed.entries)
    ? Object.fromEntries(parsed.entries.filter((e) => e && e.date).map((e) => [e.date, e]))
    : parsed.entries;

  for (const [k, v] of Object.entries(sourceEntries)) {
    if (!isValidDateKey(k) || !v || typeof v !== "object") continue;
    const clean = normalizeEntry(k, v);
    if (!isEntryEmpty(clean)) {
      entries[k] = clean;
    }
  }

  return {
    valid: true,
    exportedAt: typeof parsed.exportedAt === "string" ? parsed.exportedAt : null,
    settings: parsed.settings ? normalizeSettings(parsed.settings) : null,
    entries,
    count: Object.keys(entries).length
  };
}

export function mergeEntries(existingMap, incomingMap) {
  const merged = { ...existingMap };
  for (const [dateKey, incoming] of Object.entries(incomingMap)) {
    const current = merged[dateKey];
    if (!current) {
      merged[dateKey] = incoming;
    } else {
      const curTime = new Date(current.updatedAt || 0).getTime();
      const incTime = new Date(incoming.updatedAt || 0).getTime();
      if (incTime >= curTime) {
        merged[dateKey] = incoming;
      }
    }
  }
  return merged;
}

// Optional 90-day realistic sample dataset for previewing reports
export function generateDemoEntries(workoutIds = ["w1", "w2", "w3", "w4", "w5", "w6", "w7"]) {
  const today = toDateKey(new Date());
  const demo = {};
  const weightedMoods = [6, 5, 5, 5, 4, 4, 3, 2, 1];
  for (let i = 89; i >= 0; i -= 1) {
    const key = addDays(today, -i);
    // Skip ~12% of days to feel realistic and human
    if (i > 0 && ((i * 17) % 23 === 0 || (i * 13) % 31 === 0)) continue;

    // Simulate ~28-day menstrual cycle with 5 active days
    const cyclePos = (89 - i) % 28;
    const period = cyclePos >= 10 && cyclePos <= 14;
    const flow = period ? (cyclePos === 10 || cyclePos === 14 ? "light" : cyclePos === 11 ? "heavy" : "medium") : null;

    // Mood slightly dips during heavy period days, gently lifts with workouts
    const baseIdx = Math.abs(Math.sin(i * 0.43) * 100) | 0;
    let mood = weightedMoods[baseIdx % weightedMoods.length];
    if (period && cyclePos <= 11 && mood > 4) mood -= 1;
    if (!period && (i % 7 === 5 || i % 7 === 6) && mood < 6) mood = Math.min(6, mood + 1);

    const workouts = [];
    const workoutRoll = (i * 7 + 3) % 10;
    if (workoutRoll < 6) {
      workouts.push(workoutIds[i % workoutIds.length]);
    }
    if (workoutRoll === 1 || workoutRoll === 4) {
      const second = workoutIds[(i + 3) % workoutIds.length];
      if (!workouts.includes(second)) workouts.push(second);
    }

    demo[key] = normalizeEntry(key, {
      date: key,
      mood,
      period,
      flow,
      workouts,
      note: i === 0 ? "Sample entry — edit or clear anytime in Settings." : "",
      updatedAt: new Date().toISOString()
    });
  }
  return demo;
}
