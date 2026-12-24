import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  EYE_BREAK_INTERVAL_SECONDS,
  formatEyeBreakRemaining,
  getEyeBreakDueMilestone,
  normalizePomodoroTarget,
  pickTodayCalendarEvents,
  resolvePomodoroTargetDisplay,
} = require("../.tmp-tests/src/utils/pomodoroCore.js");

test("normalizePomodoroTarget validates discriminated unions safely", () => {
  assert.deepEqual(normalizePomodoroTarget(null), { kind: "auto" });
  assert.deepEqual(normalizePomodoroTarget("bad"), { kind: "auto" });
  assert.deepEqual(normalizePomodoroTarget({ kind: "none" }), { kind: "none" });
  assert.deepEqual(normalizePomodoroTarget({ kind: "todo", id: " t1 " }), {
    kind: "todo",
    id: "t1",
  });
  assert.deepEqual(normalizePomodoroTarget({ kind: "todo", id: "   " }), {
    kind: "auto",
  });
  assert.deepEqual(
    normalizePomodoroTarget({
      kind: "event",
      id: "ev-1",
      title: "  Standup  ",
      timeRange: "09:30 - 10:00",
    }),
    {
      kind: "event",
      id: "ev-1",
      title: "Standup",
      timeRange: "09:30 - 10:00",
    }
  );
  assert.deepEqual(normalizePomodoroTarget({ kind: "event", id: "ev-1" }), {
    kind: "auto",
  });
});

test("pickTodayCalendarEvents filters past/other-day events and puts timed events first", () => {
  const events = [
    { id: "past", title: "Passato", dateIso: "2026-12-24", endDateIso: "2026-12-24", timeRange: "08:00 - 09:00", startsInMinutes: -120, isAllDay: false, isPast: true, meetLink: null, htmlLink: null },
    { id: "tomorrow", title: "Domani", dateIso: "2026-12-25", endDateIso: "2026-12-25", timeRange: "10:00 - 11:00", startsInMinutes: 1400, isAllDay: false, isPast: false, meetLink: null, htmlLink: null },
    { id: "allday", title: "Festa", dateIso: "2026-12-24", endDateIso: "2026-12-24", timeRange: "Tutto il giorno", startsInMinutes: null, isAllDay: true, isPast: false, meetLink: null, htmlLink: null },
    { id: "late", title: "Review", dateIso: "2026-12-24", endDateIso: "2026-12-24", timeRange: "16:00 - 17:00", startsInMinutes: 240, isAllDay: false, isPast: false, meetLink: "https://meet.google.com/abc", htmlLink: null },
    { id: "multi", title: "Sprint", dateIso: "2026-12-23", endDateIso: "2026-12-25", timeRange: "14:00 - 15:00", startsInMinutes: 120, isAllDay: false, isPast: false, meetLink: null, htmlLink: null },
  ];
  assert.deepEqual(
    pickTodayCalendarEvents(events, "2026-12-24", 8).map((e) => e.id),
    ["multi", "late", "allday"]
  );
  assert.deepEqual(pickTodayCalendarEvents(events, "2026-12-24", 2).map((e) => e.id), [
    "multi",
    "late",
  ]);
});

test("resolvePomodoroTargetDisplay resolves auto, free focus, todo, and fallback cleanly", () => {
  const todos = [
    { id: "n1", text: "Solo nota", isTodo: false, done: false, pinned: true, createdAtUnix: 100, timeLabel: "09:00" },
    { id: "t1", text: "Chiudi budget", isTodo: true, done: false, pinned: false, tag: "lavoro", createdAtUnix: 90, timeLabel: "09:30" },
    { id: "t2", text: "Chiama Marco", isTodo: true, done: false, pinned: false, tag: "personale", createdAtUnix: 80, timeLabel: "10:00" },
  ];

  const autoRes = resolvePomodoroTargetDisplay({ kind: "auto" }, todos, []);
  assert.equal(autoRes.mode, "auto");
  assert.equal(autoRes.title, "Chiudi budget");

  const noneRes = resolvePomodoroTargetDisplay({ kind: "none" }, todos, []);
  assert.equal(noneRes.mode, "none");
  assert.equal(noneRes.isFreeFocus, true);
  assert.equal(noneRes.title, "Focus libero");

  const todoRes = resolvePomodoroTargetDisplay({ kind: "todo", id: "t2" }, todos, []);
  assert.equal(todoRes.mode, "todo");
  assert.equal(todoRes.title, "Chiama Marco");
  assert.ok(todoRes.subtitle.includes("Personale"));

  const missingTodoRes = resolvePomodoroTargetDisplay(
    { kind: "todo", id: "deleted" },
    todos,
    []
  );
  assert.equal(missingTodoRes.mode, "auto");
  assert.equal(missingTodoRes.title, "Chiudi budget");

  const emptyAuto = resolvePomodoroTargetDisplay({ kind: "auto" }, [], []);
  assert.equal(emptyAuto.title, "Nessun To-Do attivo");
});

test("resolvePomodoroTargetDisplay preserves Calendar event label even after sync changes", () => {
  const liveEvents = [
    { id: "e1", title: "Demo prodotto", dateIso: "2026-12-24", endDateIso: "2026-12-24", timeRange: "15:00 - 15:45", startsInMinutes: 60, isAllDay: false, isPast: false, meetLink: null, htmlLink: null },
  ];
  const live = resolvePomodoroTargetDisplay(
    { kind: "event", id: "e1", title: "Vecchio titolo", timeRange: "14:00 - 15:00" },
    [],
    liveEvents
  );
  assert.equal(live.isEvent, true);
  assert.equal(live.title, "Demo prodotto");
  assert.ok(live.subtitle.includes("15:00 - 15:45"));

  const stale = resolvePomodoroTargetDisplay(
    { kind: "event", id: "e99", title: "Riunione salvata", timeRange: "11:00 - 11:30" },
    [],
    liveEvents
  );
  assert.equal(stale.isEvent, true);
  assert.equal(stale.title, "Riunione salvata");
  assert.ok(stale.subtitle.includes("11:00 - 11:30"));
});

test("getEyeBreakDueMilestone triggers every 20m in Focus and skips final 30s or breaks", () => {
  assert.equal(EYE_BREAK_INTERVAL_SECONDS, 1200);
  // Short break never triggers
  assert.equal(getEyeBreakDueMilestone("shortBreak", 1500, 200, 0), null);
  // 25m focus before 20m elapsed
  assert.equal(getEyeBreakDueMilestone("focus", 1500, 301, 0), null);
  // 25m focus at exactly 20m elapsed -> milestone 1
  assert.equal(getEyeBreakDueMilestone("focus", 1500, 300, 0), 1);
  // Already acknowledged milestone 1
  assert.equal(getEyeBreakDueMilestone("focus", 1500, 290, 1), null);
  // 60m focus at 40m elapsed -> milestone 2
  assert.equal(getEyeBreakDueMilestone("focus", 3600, 1200, 1), 2);
  // Suppress within last 30s
  assert.equal(getEyeBreakDueMilestone("focus", 1500, 25, 0), null);
  // Exactly 20m session hits 1200s elapsed at 0s left -> suppressed (< 30s)
  assert.equal(getEyeBreakDueMilestone("focus", 1200, 0, 0), null);
});

test("formatEyeBreakRemaining clamps and formats seconds cleanly", () => {
  assert.equal(formatEyeBreakRemaining(20), "20s");
  assert.equal(formatEyeBreakRemaining(4.2), "5s");
  assert.equal(formatEyeBreakRemaining(-3), "0s");
  assert.equal(formatEyeBreakRemaining(Number.NaN), "0s");
});
