// Canonical mood definitions directly from Stimmung.pdf
export const MOODS = [
  {
    value: 6,
    emoji: "😁",
    color: "#069a2e",
    ink: "#0f1610",
    colorName: { en: "Dark green", de: "Dunkelgrün" },
    label: { en: "Very good", de: "Sehr gut" }
  },
  {
    value: 5,
    emoji: "😊",
    color: "#bbe33d",
    ink: "#111411",
    colorName: { en: "Light green", de: "Hellgrün" },
    label: { en: "Good", de: "Gut" }
  },
  {
    value: 4,
    emoji: "😐",
    color: "#ffff00",
    ink: "#111411",
    colorName: { en: "Yellow", de: "Gelb" },
    label: { en: "Neutral", de: "Neutral" }
  },
  {
    value: 3,
    emoji: "😒",
    color: "#ff8000",
    ink: "#111411",
    colorName: { en: "Orange", de: "Orange" },
    label: { en: "So-so", de: "Geht so" }
  },
  {
    value: 2,
    emoji: "🙁",
    color: "#ff0000",
    ink: "#111411",
    colorName: { en: "Red", de: "Rot" },
    label: { en: "Bad", de: "Schlecht" }
  },
  {
    value: 1,
    emoji: "😭",
    color: "#000000",
    ink: "#ffffff",
    colorName: { en: "Black", de: "Schwarz" },
    label: { en: "Very bad", de: "Sehr schlecht" }
  }
];

export const MOOD_BY_VALUE = Object.fromEntries(MOODS.map((m) => [m.value, m]));

export const DEFAULT_WORKOUTS = {
  en: [
    { id: "w1", name: "Walk", icon: "🚶" },
    { id: "w2", name: "Strength", icon: "💪" },
    { id: "w3", name: "Cardio", icon: "🏃" },
    { id: "w4", name: "Yoga", icon: "🧘" },
    { id: "w5", name: "Stretch", icon: "🤸" },
    { id: "w6", name: "Cycle", icon: "🚴" },
    { id: "w7", name: "Core", icon: "🔥" }
  ],
  de: [
    { id: "w1", name: "Spazieren", icon: "🚶" },
    { id: "w2", name: "Kraft", icon: "💪" },
    { id: "w3", name: "Cardio", icon: "🏃" },
    { id: "w4", name: "Yoga", icon: "🧘" },
    { id: "w5", name: "Dehnen", icon: "🤸" },
    { id: "w6", name: "Radfahren", icon: "🚴" },
    { id: "w7", name: "Core", icon: "🔥" }
  ]
};

export const FLOW_LEVELS = ["light", "medium", "heavy"];

export const DEFAULT_SETTINGS = {
  language: "en",
  theme: "auto",
  workouts: DEFAULT_WORKOUTS.en.map((w) => ({ ...w }))
};

export const I18N = {
  en: {
    appName: "Moodmeter",
    navToday: "Today",
    navDashboard: "Dashboard",
    navReports: "Reports",
    navSettings: "Settings",

    todayWord: "Today",
    yesterdayWord: "Yesterday",
    jumpToday: "Today",
    savedToast: "Saved ✓",
    clearedMoodToast: "Mood cleared",

    howAreYou: "How was your day?",
    tapToSetHint: "Tap a mood — saves instantly",
    tapAgainClear: "Tap selected mood again to clear.",

    periodSection: "Period",
    periodToggleTitle: "Period active",
    periodOffDesc: "Tap if your period is active on this day",
    periodOnDesc: "Marked active",
    cycleDayPrefix: "Day",
    ofPeriod: "of period",
    flowLabel: "Flow (optional):",
    flowLight: "Light",
    flowMedium: "Medium",
    flowHeavy: "Heavy",

    workoutsSection: "Workouts",
    workoutsDoneOf: "done",
    workoutsHint: "Tap every workout you did today",

    noteAdd: "Add a quick note (optional)",
    noteHide: "Hide note",
    notePlaceholder: "Anything worth remembering about today...",

    dashboardTitle: "Dashboard",
    dashboardSubtitle: "Your calm snapshot at a glance",
    loggedToday: "Logged today",
    notLoggedYet: "Not logged yet",
    logNowBtn: "Log today",
    editTodayBtn: "Edit today",
    last7Days: "Last 7 days",
    thisWeekAvg: "7-day mood",
    workoutsThisWeek: "Workouts (7d)",
    workoutsGoalSub: "workouts completed",
    cycleStatus: "Period",
    cycleActiveNow: "Active",
    cycleNotActive: "Not active",
    lastPeriodStart: "Last start",
    avgCycleLength: "Avg cycle",
    daysUnit: "days",
    noDataYet: "No entries yet",
    noDataHint: "Start on Today — it only takes a few seconds.",
    recentCheckins: "Check-in rhythm",
    last30Days: "last 30 days",
    gentleNote: "Every day counts — skipping a day is completely okay.",
    moodScaleTitle: "Mood scale",
    totalLogged: "Total days logged",

    reportsTitle: "Reports",
    reportsSubtitle: "See how mood, period & workouts change over time",
    rangeWeek: "Week",
    rangeMonth: "Month",
    rangeYear: "Year",
    avgMood: "Avg mood",
    moodDays: "Mood days",
    periodDays: "Period days",
    totalWorkouts: "Workouts",
    moodTrend: "Mood trend",
    periodBandLegend: "Period active",
    workoutCountLegend: "Workouts done",
    moodDistribution: "Mood breakdown",
    workoutBreakdown: "Workout breakdown",
    calendarOverview: "Month overview",
    yearInPixels: "Year in pixels",
    monthlyAvgTrend: "Monthly average mood",
    tapDayToEdit: "Tap any day to view or edit it.",
    noEntriesInRange: "No logs in this period yet.",
    timesUnit: "x",

    settingsTitle: "Settings",
    settingsSubtitle: "Customize, install & back up your data",
    installTitle: "Install as an Android app",
    installDesc: "Add Moodmeter to your home screen for instant, offline access.",
    installBtn: "Install Moodmeter",
    installAlready: "App is installed or running in standalone mode.",
    installHelpAndroid:
      "On Android Chrome or Edge: open the browser menu (⋮) and tap “Install app” or “Add to Home screen”.",

    appearanceTitle: "Language & Theme",
    languageLabel: "Language",
    themeLabel: "Theme",
    themeAuto: "Auto",
    themeLight: "Light",
    themeDark: "Dark",

    customizeWorkoutsTitle: "Your 7 workouts",
    customizeWorkoutsDesc: "Change the emoji or name to match your real workouts.",
    saveWorkoutsBtn: "Save workout names",
    resetWorkoutsBtn: "Reset defaults",
    workoutsSavedToast: "Workouts updated ✓",

    backupTitle: "Backup & Restore (JSON)",
    backupDesc: "Your data lives privately in this browser's local storage (IndexedDB). Export a JSON backup anytime to keep a safe copy or move to another device.",
    exportBtn: "Export JSON backup",
    importBtn: "Import JSON backup",
    lastBackupLabel: "Last backup:",
    neverBackedUp: "Never",
    storageStatusLabel: "Storage:",
    storageProtected: "Protected (persistent)",
    storageStandard: "Standard local storage",
    exportedToast: "Backup downloaded ✓",
    invalidFileToast: "That file is not a valid Moodmeter backup.",
    importModalTitle: "Import backup?",
    importFoundPrefix: "Found",
    importEntriesWord: "daily entries",
    importExportedOn: "Exported on",
    importMergeBtn: "Merge (keep newer entries)",
    importReplaceBtn: "Replace everything",
    importCancelBtn: "Cancel",
    importSuccessToast: "Backup restored ✓",

    demoTitle: "Preview reports",
    demoDesc: "Want to see how the weekly, monthly, and yearly reports look right away? Load sample data (you can remove it anytime).",
    loadDemoBtn: "Load 90-day sample data",
    demoLoadedToast: "Sample data loaded ✓",
    dangerTitle: "Clear data",
    dangerDesc: "Permanently deletes all daily logs from this device.",
    clearAllBtn: "Delete all entries",
    confirmClearTitle: "Delete all entries?",
    confirmClearBody: "This removes every saved mood, period, and workout log on this device. Consider exporting a JSON backup first.",
    confirmClearBtn: "Yes, delete everything",
    clearedAllToast: "All entries deleted",
    moodRefTitle: "Color key (from Stimmung.pdf)",

    weekdaysShort: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    monthsShort: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    monthsLong: [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ],
    weekPrefix: "W"
  },
  de: {
    appName: "Moodmeter",
    navToday: "Heute",
    navDashboard: "Übersicht",
    navReports: "Berichte",
    navSettings: "Einstellungen",

    todayWord: "Heute",
    yesterdayWord: "Gestern",
    jumpToday: "Heute",
    savedToast: "Gespeichert ✓",
    clearedMoodToast: "Stimmung entfernt",

    howAreYou: "Wie war dein Tag?",
    tapToSetHint: "Tippe eine Stimmung an — speichert sofort",
    tapAgainClear: "Erneut antippen zum Entfernen.",

    periodSection: "Periode",
    periodToggleTitle: "Periode aktiv",
    periodOffDesc: "Tippen, falls deine Periode heute aktiv ist",
    periodOnDesc: "Als aktiv markiert",
    cycleDayPrefix: "Tag",
    ofPeriod: "der Periode",
    flowLabel: "Stärke (optional):",
    flowLight: "Leicht",
    flowMedium: "Mittel",
    flowHeavy: "Stark",

    workoutsSection: "Workouts",
    workoutsDoneOf: "erledigt",
    workoutsHint: "Tippe jedes erledigte Workout an",

    noteAdd: "Kurze Notiz hinzufügen (optional)",
    noteHide: "Notiz einklappen",
    notePlaceholder: "Was war heute besonders wichtig...",

    dashboardTitle: "Übersicht",
    dashboardSubtitle: "Dein ruhiger Blick auf die letzten Tage",
    loggedToday: "Heute eingetragen",
    notLoggedYet: "Heute noch offen",
    logNowBtn: "Heute eintragen",
    editTodayBtn: "Heute ändern",
    last7Days: "Letzte 7 Tage",
    thisWeekAvg: "7-Tage-Schnitt",
    workoutsThisWeek: "Workouts (7T)",
    workoutsGoalSub: "Workouts erledigt",
    cycleStatus: "Periode",
    cycleActiveNow: "Aktiv",
    cycleNotActive: "Nicht aktiv",
    lastPeriodStart: "Letzter Start",
    avgCycleLength: "Ø Zyklus",
    daysUnit: "Tage",
    noDataYet: "Noch keine Einträge",
    noDataHint: "Starte bei Heute — dauert nur wenige Sekunden.",
    recentCheckins: "Check-in-Rhythmus",
    last30Days: "letzte 30 Tage",
    gentleNote: "Jeder Tag zählt — mal einen Tag auszulassen ist völlig okay.",
    moodScaleTitle: "Stimmungsskala",
    totalLogged: "Eingetragene Tage",

    reportsTitle: "Berichte",
    reportsSubtitle: "Verlauf von Stimmung, Periode & Workouts",
    rangeWeek: "Woche",
    rangeMonth: "Monat",
    rangeYear: "Jahr",
    avgMood: "Ø Stimmung",
    moodDays: "Stimmungstage",
    periodDays: "Periodentage",
    totalWorkouts: "Workouts",
    moodTrend: "Stimmungsverlauf",
    periodBandLegend: "Periode aktiv",
    workoutCountLegend: "Workouts erledigt",
    moodDistribution: "Stimmungsverteilung",
    workoutBreakdown: "Workout-Übersicht",
    calendarOverview: "Monatskalender",
    yearInPixels: "Jahr in Pixeln",
    monthlyAvgTrend: "Monatsdurchschnitt",
    tapDayToEdit: "Tippe einen Tag an, um ihn zu bearbeiten.",
    noEntriesInRange: "In diesem Zeitraum gibt es noch keine Einträge.",
    timesUnit: "×",

    settingsTitle: "Einstellungen",
    settingsSubtitle: "Anpassen, installieren & Daten sichern",
    installTitle: "Als Android-App installieren",
    installDesc: "Füge Moodmeter zum Startbildschirm hinzu für schnellen Offline-Zugriff.",
    installBtn: "Moodmeter installieren",
    installAlready: "Die App ist bereits installiert.",
    installHelpAndroid:
      "In Chrome oder Edge auf Android: Menü (⋮) öffnen und „App installieren“ oder „Zum Startbildschirm“ tippen.",

    appearanceTitle: "Sprache & Design",
    languageLabel: "Sprache",
    themeLabel: "Design",
    themeAuto: "Auto",
    themeLight: "Hell",
    themeDark: "Dunkel",

    customizeWorkoutsTitle: "Deine 7 Workouts",
    customizeWorkoutsDesc: "Passe Emoji oder Name an deine eigenen Workouts an.",
    saveWorkoutsBtn: "Workout-Namen speichern",
    resetWorkoutsBtn: "Standard wiederherstellen",
    workoutsSavedToast: "Workouts gespeichert ✓",

    backupTitle: "Backup & Wiederherstellung (JSON)",
    backupDesc: "Deine Daten liegen privat im lokalen Browserspeicher (IndexedDB). Exportiere regelmäßig ein JSON-Backup zur Sicherheit oder für ein neues Gerät.",
    exportBtn: "JSON-Backup exportieren",
    importBtn: "JSON-Backup importieren",
    lastBackupLabel: "Letztes Backup:",
    neverBackedUp: "Nie",
    storageStatusLabel: "Speicher:",
    storageProtected: "Geschützt (persistent)",
    storageStandard: "Standard-Browserspeicher",
    exportedToast: "Backup heruntergeladen ✓",
    invalidFileToast: "Diese Datei ist kein gültiges Moodmeter-Backup.",
    importModalTitle: "Backup importieren?",
    importFoundPrefix: "Gefunden:",
    importEntriesWord: "Tageseinträge",
    importExportedOn: "Exportiert am",
    importMergeBtn: "Zusammenführen (neuere behalten)",
    importReplaceBtn: "Alles ersetzen",
    importCancelBtn: "Abbrechen",
    importSuccessToast: "Backup wiederhergestellt ✓",

    demoTitle: "Berichte testen",
    demoDesc: "Möchtest du direkt sehen, wie Wochen-, Monats- und Jahresberichte aussehen? Lade Beispieldaten (jederzeit löschbar).",
    loadDemoBtn: "90 Tage Beispieldaten laden",
    demoLoadedToast: "Beispieldaten geladen ✓",
    dangerTitle: "Daten löschen",
    dangerDesc: "Löscht alle gespeicherten Einträge dauerhaft von diesem Gerät.",
    clearAllBtn: "Alle Einträge löschen",
    confirmClearTitle: "Alle Einträge löschen?",
    confirmClearBody: "Dadurch werden alle Stimmungen, Perioden- und Workout-Daten auf diesem Gerät entfernt. Exportiere vorher am besten ein JSON-Backup.",
    confirmClearBtn: "Ja, alles löschen",
    clearedAllToast: "Alle Einträge gelöscht",
    moodRefTitle: "Farblegende (aus Stimmung.pdf)",

    weekdaysShort: ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"],
    monthsShort: ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"],
    monthsLong: [
      "Januar", "Februar", "März", "April", "Mai", "Juni",
      "Juli", "August", "September", "Oktober", "November", "Dezember"
    ],
    weekPrefix: "KW"
  }
};

export function t(lang, key) {
  return (I18N[lang] && I18N[lang][key] !== undefined) ? I18N[lang][key] : I18N.en[key];
}

export function moodLabel(moodObj, lang) {
  return moodObj.label[lang] || moodObj.label.en;
}

export function moodColorName(moodObj, lang) {
  return moodObj.colorName[lang] || moodObj.colorName.en;
}
