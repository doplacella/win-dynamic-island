import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  computeDayProgress,
  computeLauncherFanMetrics,
  getLauncherFanTransform,
  LAUNCHER_CAROUSEL_VISIBLE,
  LAUNCHER_SINGLE_ROW_MAX,
  MAX_CUSTOM_LAUNCHER_ITEMS,
  sliceLauncherCarousel,
  splitLauncherRows,
  stepLauncherCarouselOffset,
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

test("sanitizeCustomLauncherItems filters unsafe schemes, keeps file kind, deduplicates, and caps at 16", () => {
  const cleaned = sanitizeCustomLauncherItems([
    { id: "a", label: "GitHub", path: "https://github.com", kind: "url" },
    { id: "dup", label: "Dup", path: "HTTPS://GITHUB.COM", kind: "url" },
    { id: "bad", label: "XSS", path: "javascript:alert(1)", kind: "url" },
    { id: "bad2", label: "File", path: "file:///C:/Windows/win.ini", kind: "url" },
    { id: "b", label: "", path: "C:\\Tools\\App1.exe", kind: "app" },
    { id: "c", label: "Docs", path: "C:\\Docs", kind: "folder" },
    { id: "f1", label: "Report.pdf", path: "C:\\Docs\\Report.pdf", kind: "file" },
    ...Array.from({ length: 13 }, (_, idx) => ({
      id: `extra-${idx}`,
      label: idx === 12 ? "Overflow" : `App${idx + 2}`,
      path: `C:\\Tools\\App${idx + 2}.exe`,
      kind: "app",
    })),
  ]);
  assert.equal(MAX_CUSTOM_LAUNCHER_ITEMS, 16);
  assert.equal(cleaned.length, 16);
  assert.equal(cleaned[0].kind, "url");
  assert.equal(cleaned[1].label, "App1");
  assert.equal(cleaned[2].kind, "folder");
  assert.equal(cleaned[3].kind, "file");
  assert.equal(cleaned[3].label, "Report.pdf");
  assert.ok(!cleaned.some((item) => item.label === "Overflow"));
});

test("splitLauncherRows and computeLauncherFanMetrics keep rows balanced inside width", () => {
  assert.equal(LAUNCHER_SINGLE_ROW_MAX, 8);
  assert.deepEqual(splitLauncherRows([]), []);
  assert.deepEqual(splitLauncherRows([1, 2, 3, 4, 5, 6]), [[1, 2, 3, 4, 5, 6]]);
  assert.deepEqual(splitLauncherRows([1, 2, 3, 4, 5, 6, 7, 8, 9]), [
    [1, 2, 3, 4, 5],
    [6, 7, 8, 9],
  ]);
  assert.deepEqual(
    splitLauncherRows(Array.from({ length: 16 }, (_, i) => i)).map((r) => r.length),
    [8, 8]
  );

  const single = computeLauncherFanMetrics(1, false, 316);
  assert.equal(single.overlapPx, 0);
  const six = computeLauncherFanMetrics(6, false, 316);
  assert.equal(six.tilePx, 46);
  assert.equal(six.iconPx, 30);
  assert.ok(six.tilePx + 5 * (six.tilePx - six.overlapPx) <= 316);
  const eightTwoRow = computeLauncherFanMetrics(8, true, 316);
  assert.equal(eightTwoRow.tilePx, 42);
  assert.ok(eightTwoRow.tilePx + 7 * (eightTwoRow.tilePx - eightTwoRow.overlapPx) <= 316);
});

test("getLauncherFanTransform elevates center card when idle and parts neighbors on hover", () => {
  const idle = [0, 1, 2, 3, 4, 5].map((i) => getLauncherFanTransform(i, 6, null));
  assert.equal(idle[3].zIndex, 20);
  assert.equal(idle[3].rotateDeg, 0);
  assert.ok(idle[0].zIndex < idle[3].zIndex);
  assert.ok(idle[0].rotateDeg < 0);
  assert.ok(idle[5].rotateDeg > 0);

  const hovered = [0, 1, 2, 3, 4, 5].map((i) => getLauncherFanTransform(i, 6, 1));
  assert.equal(hovered[1].zIndex, 50);
  assert.equal(hovered[1].rotateDeg, 0);
  assert.equal(hovered[1].scale, 1.14);
  assert.ok(hovered[0].translateX < 0);
  assert.ok(hovered[2].translateX > 0);
  assert.equal(getLauncherFanTransform(0, 1, null).rotateDeg, 0);
});

test("stepLauncherCarouselOffset wraps forward and backward across bounds safely", () => {
  assert.equal(stepLauncherCarouselOffset(0, 1, 0), 0);
  assert.equal(stepLauncherCarouselOffset(0, 1, 12), 1);
  assert.equal(stepLauncherCarouselOffset(11, 1, 12), 0);
  assert.equal(stepLauncherCarouselOffset(0, -1, 12), 11);
  assert.equal(stepLauncherCarouselOffset(2, -5, 12), 9);
  assert.equal(stepLauncherCarouselOffset(Number.NaN, 1, 10), 1);
  assert.equal(stepLauncherCarouselOffset(3, Number.NaN, 10), 3);
});

test("sliceLauncherCarousel keeps single row and wraps circularly past end of list", () => {
  assert.equal(LAUNCHER_CAROUSEL_VISIBLE, 7);
  assert.deepEqual(sliceLauncherCarousel([], 3), []);
  assert.deepEqual(sliceLauncherCarousel([1, 2, 3, 4, 5], 3), [1, 2, 3, 4, 5]);

  const twelve = Array.from({ length: 12 }, (_, i) => i);
  assert.deepEqual(sliceLauncherCarousel(twelve, 0), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(sliceLauncherCarousel(twelve, 9), [9, 10, 11, 0, 1, 2, 3]);
  assert.deepEqual(sliceLauncherCarousel(twelve, -2), [10, 11, 0, 1, 2, 3, 4]);
  const carMetrics = computeLauncherFanMetrics(7, false, 268);
  assert.ok(carMetrics.tilePx + 6 * (carMetrics.tilePx - carMetrics.overlapPx) <= 268);
});
