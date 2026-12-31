# Foxabit

A simple, calm, ADHD-friendly, mobile-first Progressive Web App (PWA) for tracking daily mood, menstrual period days, and 7 customizable workouts — stored 100% privately on your device.

## Features

- **Today Screen (default view)** — Big, high-contrast, thumb-friendly buttons that auto-save on every tap:
  - **6-level mood scale** using the exact colors, emojis, and numbers from `Stimmung.pdf`.
  - **Period tracker** with a large toggle, automatic cycle day counter (`Day 1`, `Day 2`, ...), and optional flow level (`Light`, `Medium`, `Heavy`).
  - **7 customizable workouts** — tap any workout completed today; rename or change emojis in Settings.
  - **Optional daily note** (collapsed by default to keep the screen uncluttered).
  - **Easy date navigation** so you can log or fix past days in two taps.
- **Dashboard** — Calm snapshot of today, a tappable 7-day strip, 7-day average mood, weekly workout ring, cycle status, and gentle 30-day check-in rhythm.
- **Reports** — Switch between **Week**, **Month**, and **Year** overviews:
  - Case-insensitive **Search notes** across all saved entries (with highlighted matches and one-tap jump to the day)
  - Mood trend SVG chart with period highlight bands and an integrated workout dot lane
  - Tappable monthly calendar heatmap with **mood filters**, visible **🩸 period**, **💪🏻 workout**, and **🖊️ note** symbols, and **symbol visibility toggles**
  - Yearly "Year in Pixels" overview (12 mini-month grids) with mood filters
  - Mood & workout breakdowns with **multi-select filters**, **Count / % toggle**, and **Bars / Pie chart** toggle
- **Backup & Multi-Format Export** —
  - Lossless `.json` backup & restore (**Merge** or **Replace**; also imports older Moodmeter backups).
  - Offline client-side exports to **CSV**, **TXT**, **XLSX**, and **ODS** (zero external dependencies).
- **Installable Android PWA** — Offline-first service worker, `manifest.webmanifest`, transparent Foxabit favicon/`any` icons (plus platform-safe opaque maskable & Apple touch icons), and transparent Foxabit logo on mobile and desktop.
- **Bilingual (English / Deutsch)**, **Auto / Light / Dark** theme, and an inline **Google-style Font & Background color picker** (HSV 2D picker, hue slider, editable HEX + copy, RGB/CMYK/HSV/HSL readouts, Default Light/Dark buttons, and live contrast check).

## Mood Scale (`Stimmung.pdf`)

| Score | Emoji | German (`Stimmung.pdf`) | English | Color | Hex |
|---|---|---|---|---|---|
| 6 | 😁 | Sehr gut | Very good | Dunkelgrün | `#069a2e` |
| 5 | 😊 | Gut | Good | Hellgrün | `#bbe33d` |
| 4 | 😐 | Neutral | Neutral | Gelb | `#ffff00` |
| 3 | 😒 | Geht so | So-so | Orange | `#ff8000` |
| 2 | 🙁 | Schlecht | Bad | Rot | `#ff0000` |
| 1 | 😭 | Sehr schlecht | Very bad | Schwarz | `#000000` |

## How Local Storage Works

All entries and settings stay inside your browser's **IndexedDB** (`moodmeter_db`, retained internally for seamless upgrades from earlier Moodmeter versions) — nothing is ever sent to any server. On startup, the app also asks the browser for persistent storage (`navigator.storage.persist()`) so Android resists clearing your data. Because browser storage is tied to that device and browser, exporting a JSON backup periodically from **Settings → Backup & Restore** is recommended.

## Running Locally

Because ES modules and service workers require HTTP(S) rather than `file://`, serve the folder with any static server:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Installing on Android Phones & Tablets

Browsers only allow installing a PWA over **HTTPS** (or `localhost`). To install it on Android:

1. Host this static folder on any free HTTPS host (e.g., GitHub Pages, Netlify, or Cloudflare Pages). Zero build step is required.
2. Open the URL in **Chrome** or **Edge** on your Android phone or tablet.
3. Tap the **Install Foxabit** button in **Settings** (or open the browser menu `⋮` → **Install app** / **Add to Home screen**).
4. Once installed, Foxabit launches full-screen like a native app and works offline.
