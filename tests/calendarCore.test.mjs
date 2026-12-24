import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  WEEKDAY_SHORT,
  WEEKDAY_MED,
  isEventOnDate,
  toLocalIsoDate,
  enumerateIsoRange,
  getNextRoundedHalfHour,
  capitalize,
  formatShortItalianDate,
  getMondayOfWeek,
  parseTimeParts,
  buildMonthRail,
  buildMonthGridCells,
  buildWeekDays,
  filterDisplayedCalendarEvents,
} = require("../.tmp-tests/src/utils/calendarCore.js");

test("isEventOnDate and enumerateIsoRange support single-day and multi-day spans with cap", () => {
  const ev = {
    id: "e1",
    title: "Summit",
    dateIso: "2026-12-22",
    endDateIso: "2026-12-24",
    timeRange: "09:00 - 18:00",
    startsInMinutes: null,
    isAllDay: false,
    isPast: false,
    meetLink: null,
    htmlLink: null,
  };
  assert.equal(isEventOnDate(ev, "2026-12-21"), false);
  assert.equal(isEventOnDate(ev, "2026-12-22"), true);
  assert.equal(isEventOnDate(ev, "2026-12-23"), true);
  assert.equal(isEventOnDate(ev, "2026-12-24"), true);
  assert.equal(isEventOnDate(ev, "2026-12-25"), false);

  assert.deepEqual(enumerateIsoRange("2026-12-22", "2026-12-24"), [
    "2026-12-22",
    "2026-12-23",
    "2026-12-24",
  ]);
  assert.equal(enumerateIsoRange("2026-01-01", "2026-12-31").length, 62);
  assert.deepEqual(enumerateIsoRange("bad", "2026-12-24"), []);
});

test("toLocalIsoDate formats zero-padded local YYYY-MM-DD", () => {
  assert.equal(toLocalIsoDate(new Date(2026, 0, 5)), "2026-01-05");
  assert.equal(toLocalIsoDate(new Date(2026, 11, 24)), "2026-12-24");
});

test("getNextRoundedHalfHour rounds to next :30 or :00 cleanly", () => {
  assert.equal(getNextRoundedHalfHour(new Date(2026, 11, 24, 9, 10)), "09:30");
  assert.equal(getNextRoundedHalfHour(new Date(2026, 11, 24, 9, 30)), "10:00");
  assert.equal(getNextRoundedHalfHour(new Date(2026, 11, 24, 23, 45)), "00:00");
});

test("getMondayOfWeek returns Monday for Sunday, Monday, and mid-week dates", () => {
  // 2026-12-24 is Thursday, 2026-12-27 is Sunday, 2026-12-21 is Monday
  assert.equal(toLocalIsoDate(getMondayOfWeek(new Date(2026, 11, 24))), "2026-12-21");
  assert.equal(toLocalIsoDate(getMondayOfWeek(new Date(2026, 11, 27))), "2026-12-21");
  assert.equal(toLocalIsoDate(getMondayOfWeek(new Date(2026, 11, 21))), "2026-12-21");
});

test("parseTimeParts splits normal ranges and formats all-day events", () => {
  assert.deepEqual(
    parseTimeParts({
      id: "1",
      title: "Ferie",
      dateIso: "2026-12-24",
      endDateIso: "2026-12-24",
      timeRange: "Tutto il giorno",
      startsInMinutes: null,
      isAllDay: true,
      isPast: false,
      meetLink: null,
      htmlLink: null,
    }),
    { start: "Tutto", end: "giorno" }
  );
  assert.deepEqual(
    parseTimeParts({
      id: "2",
      title: "Call",
      dateIso: "2026-12-24",
      endDateIso: "2026-12-24",
      timeRange: "10:00 - 11:30",
      startsInMinutes: 30,
      isAllDay: false,
      isPast: false,
      meetLink: null,
      htmlLink: null,
    }),
    { start: "10:00", end: "11:30" }
  );
  assert.deepEqual(
    parseTimeParts({
      id: "3",
      title: "Ping",
      dateIso: "2026-12-24",
      endDateIso: "2026-12-24",
      timeRange: "14:00",
      startsInMinutes: 60,
      isAllDay: false,
      isPast: false,
      meetLink: null,
      htmlLink: null,
    }),
    { start: "14:00", end: "" }
  );
});

test("buildMonthGridCells returns full Monday-Sunday weeks covering every day of month", () => {
  const cells = buildMonthGridCells(new Date(2026, 11, 15));
  assert.equal(cells.length % 7, 0);
  const inMonth = cells.filter((c) => c.inMonth);
  assert.equal(inMonth.length, 31);
  assert.equal(inMonth[0].iso, "2026-12-01");
  assert.equal(inMonth[30].iso, "2026-12-31");
  assert.equal(cells[0].date.getDay(), 1); // Monday
  assert.equal(cells[cells.length - 1].date.getDay(), 0); // Sunday
});

test("buildMonthRail and buildWeekDays expose 3 months and 7 weekday labels", () => {
  assert.equal(WEEKDAY_SHORT.length, 7);
  assert.equal(WEEKDAY_MED.length, 7);
  const rail = buildMonthRail(new Date(2026, 11, 24));
  assert.equal(rail.length, 3);
  assert.deepEqual(rail.map((r) => r.num), ["11", "12", "01"]);
  assert.equal(rail[1].active, true);

  const week = buildWeekDays(new Date(2026, 11, 24));
  assert.equal(week.length, 7);
  assert.equal(week[0].iso, "2026-12-21");
  assert.equal(week[6].iso, "2026-12-27");
  assert.equal(week[0].dayName, "Lun");
  assert.equal(week[6].dayName, "Dom");
});

test("filterDisplayedCalendarEvents handles past-filtering, maxItems, and search queries", () => {
  const sample = [
    { id: "a", title: "Colazione team", dateIso: "2026-12-24", endDateIso: "2026-12-24", timeRange: "08:00 - 09:00", startsInMinutes: -60, isAllDay: false, isPast: true, calendarName: "Lavoro", meetLink: null, htmlLink: null },
    { id: "b", title: "Sprint review", dateIso: "2026-12-24", endDateIso: "2026-12-24", timeRange: "11:00 - 12:00", startsInMinutes: 60, isAllDay: false, isPast: false, calendarName: "Lavoro", meetLink: null, htmlLink: null },
    { id: "c", title: "Dentista", dateIso: "2026-12-28", endDateIso: "2026-12-28", timeRange: "16:00 - 17:00", startsInMinutes: 5000, isAllDay: false, isPast: false, calendarName: "Personale", meetLink: null, htmlLink: null },
  ];

  assert.deepEqual(
    filterDisplayedCalendarEvents(sample, {
      selectedIso: "2026-12-24",
      isTodaySelected: true,
      showPastEvents: false,
      maxItems: 5,
      searchQuery: "",
    }).map((e) => e.id),
    ["b"]
  );
  assert.deepEqual(
    filterDisplayedCalendarEvents(sample, {
      selectedIso: "2026-12-24",
      isTodaySelected: true,
      showPastEvents: true,
      maxItems: 5,
      searchQuery: "",
    }).map((e) => e.id),
    ["a", "b"]
  );
  assert.deepEqual(
    filterDisplayedCalendarEvents(sample, {
      selectedIso: "2026-12-24",
      isTodaySelected: true,
      showPastEvents: false,
      maxItems: 1,
      searchQuery: "personale",
    }).map((e) => e.id),
    ["c"]
  );
  assert.equal(capitalize("dicembre"), "Dicembre");
  assert.equal(formatShortItalianDate("bad"), "bad");
});
