import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  computeDayProgress,
  MAX_CUSTOM_LAUNCHER_ITEMS,
  formatPomodoroClock,
  getLauncherShortcuts,
  inferLauncherLabelFromPath,
  normalizeDashboardPrefs,
  sanitizeCustomLauncherItems,
  pickDashboardMeetings,
  pickDashboardMessages,
  pickDashboardTodos,
} = require("../.tmp-tests/src/utils/dashboardCore.js");

const FALLBACK_PREFS = {
  activeProfile: "work",
  workStartHour: 9,
  workEndHour: 18,
  personalStartHour: 8,
  personalEndHour: 23,
};

test("normalizeDashboardPrefs clamps invalid hours and preserves valid profiles", () => {
  assert.deepEqual(normalizeDashboardPrefs(null, FALLBACK_PREFS), FALLBACK_PREFS);
  assert.deepEqual(normalizeDashboardPrefs(["bad"], FALLBACK_PREFS), FALLBACK_PREFS);

  const normalized = normalizeDashboardPrefs(
    {
      activeProfile: "personal",
      workStartHour: 18,
      workEndHour: 10,
      personalStartHour: -3,
      personalEndHour: 99,
    },
    FALLBACK_PREFS
  );
  assert.equal(normalized.activeProfile, "personal");
  assert.equal(normalized.workStartHour, 18);
  assert.equal(normalized.workEndHour, 19);
  assert.equal(normalized.personalStartHour, 0);
  assert.equal(normalized.personalEndHour, 23);
});

test("computeDayProgress handles before, active, and after ranges cleanly", () => {
  const before = computeDayProgress(8 * 60 + 15, 9, 18);
  assert.equal(before.phase, "before");
  assert.equal(before.percent, 0);
  assert.equal(before.remainingLabel, "Inizio tra 45m");
  assert.equal(before.rangeLabel, "09:00 - 18:00");

  const active = computeDayProgress(12 * 60 + 30, 9, 18);
  assert.equal(active.phase, "active");
  assert.equal(active.percent, 39);
  assert.equal(active.remainingLabel, "5h 30m rimasti");

  const after = computeDayProgress(20 * 60, 9, 18);
  assert.equal(after.phase, "after");
  assert.equal(after.percent, 100);
  assert.equal(after.remainingLabel, "Giornata conclusa");
});

test("pickDashboardMeetings excludes past events and prioritizes today", () => {
  const events = [
    { id: "past", title: "Vecchia", dateIso: "2026-12-20", endDateIso: "2026-12-20", timeRange: "08:00 - 09:00", startsInMinutes: -120, isAllDay: false, isPast: true, meetLink: null, htmlLink: null },
    { id: "tom", title: "Domani", dateIso: "2026-12-21", endDateIso: "2026-12-21", timeRange: "10:00 - 11:00", startsInMinutes: 600, isAllDay: false, isPast: false, meetLink: null, htmlLink: null },
    { id: "late", title: "Pomeriggio", dateIso: "2026-12-20", endDateIso: "2026-12-20", timeRange: "16:00 - 17:00", startsInMinutes: 180, isAllDay: false, isPast: false, meetLink: null, htmlLink: null },
    { id: "soon", title: "Standup", dateIso: "2026-12-20", endDateIso: "2026-12-20", timeRange: "13:30 - 14:00", startsInMinutes: 30, isAllDay: false, isPast: false, meetLink: null, htmlLink: null },
  ];
  assert.deepEqual(
    pickDashboardMeetings(events, "2026-12-20", 2).map((e) => e.id),
    ["soon", "late"]
  );
});

test("pickDashboardTodos prioritizes pinned items and active profile tags", () => {
  const items = [
    { id: "done", text: "Fatto", isTodo: true, done: true, pinned: true, tag: "urgente", createdAtUnix: 100, timeLabel: "10:00" },
    { id: "note", text: "Nota", isTodo: false, done: false, pinned: true, tag: "lavoro", createdAtUnix: 200, timeLabel: "10:00" },
    { id: "pers", text: "Palestra", isTodo: true, done: false, pinned: false, tag: "personale", createdAtUnix: 300, timeLabel: "10:00" },
    { id: "work", text: "Report", isTodo: true, done: false, pinned: false, tag: "lavoro", createdAtUnix: 250, timeLabel: "10:00" },
    { id: "pin", text: "Call", isTodo: true, done: false, pinned: true, tag: "none", createdAtUnix: 150, timeLabel: "10:00" },
  ];
  assert.deepEqual(
    pickDashboardTodos(items, "work", 2).map((n) => n.id),
    ["pin", "work"]
  );
  assert.deepEqual(
    pickDashboardTodos(items, "personal", 2).map((n) => n.id),
    ["pin", "pers"]
  );
});

test("pickDashboardMessages puts unread first and sorts newest first", () => {
  const msgs = [
    { id: "m1", sender: "A", groupName: null, message: "Ciao", timeLabel: "09:00", timestampUnix: 100, unread: false, source: "desktop" },
    { id: "m2", sender: "B", groupName: null, message: "Urgente", timeLabel: "08:00", timestampUnix: 50, unread: true, source: "desktop" },
    { id: "m3", sender: "C", groupName: null, message: "Nuovo", timeLabel: "10:00", timestampUnix: 200, unread: true, source: "web" },
  ];
  assert.deepEqual(
    pickDashboardMessages(msgs, 2).map((m) => m.id),
    ["m3", "m2"]
  );
});

test("formatPomodoroClock and getLauncherShortcuts return expected formats and profile items", () => {
  assert.equal(formatPomodoroClock(1500), "25:00");
  assert.equal(formatPomodoroClock(65), "01:05");
  assert.equal(formatPomodoroClock(-12), "00:00");
  assert.equal(formatPomodoroClock(Number.NaN), "00:00");

  const workIds = getLauncherShortcuts("work").map((s) => s.id);
  const personalIds = getLauncherShortcuts("personal").map((s) => s.id);
  assert.equal(workIds.length, 5);
  assert.equal(personalIds.length, 5);
  assert.notDeepEqual(workIds, personalIds);
  assert.ok(workIds.includes("calendar") && workIds.includes("drive"));
  assert.ok(personalIds.includes("media") && personalIds.includes("weather"));
});

test("inferLauncherLabelFromPath extracts clean labels from URLs and Windows paths", () => {
  assert.equal(inferLauncherLabelFromPath("https://www.github.com/doplacella"), "github.com");
  assert.equal(inferLauncherLabelFromPath("C:\\Tools\\VSCode\\Code.exe"), "Code");
  assert.equal(inferLauncherLabelFromPath("C:\\Users\\demo\\Projects"), "Projects");
  assert.equal(inferLauncherLabelFromPath("   "), "App");
});

test("sanitizeCustomLauncherItems filters unsafe schemes, deduplicates, and caps at 5", () => {
  const cleaned = sanitizeCustomLauncherItems([
    { id: "a", label: "GitHub", path: "https://github.com", kind: "url" },
    { id: "dup", label: "Dup", path: "HTTPS://GITHUB.COM", kind: "url" },
    { id: "bad", label: "XSS", path: "javascript:alert(1)", kind: "url" },
    { id: "bad2", label: "File", path: "file:///C:/Windows/win.ini", kind: "url" },
    { id: "b", label: "", path: "C:\\Tools\\App1.exe", kind: "app" },
    { id: "c", label: "Docs", path: "C:\\Docs", kind: "folder" },
    { id: "d", label: "App2", path: "C:\\Tools\\App2.exe", kind: "app" },
    { id: "e", label: "App3", path: "C:\\Tools\\App3.exe", kind: "app" },
    { id: "f", label: "Overflow", path: "C:\\Tools\\App4.exe", kind: "app" },
  ]);
  assert.equal(MAX_CUSTOM_LAUNCHER_ITEMS, 5);
  assert.equal(cleaned.length, 5);
  assert.equal(cleaned[0].kind, "url");
  assert.equal(cleaned[1].label, "App1");
  assert.equal(cleaned[2].kind, "folder");
  assert.ok(!cleaned.some((item) => item.label === "Overflow"));
});
