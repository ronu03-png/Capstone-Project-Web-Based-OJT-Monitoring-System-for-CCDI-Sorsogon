import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calculateVerifiedAttendance, canAdjustAttendance, validateSessionStatuses, verifiedAttendanceStatus } from "./attendance-adjustment";
import { approvedDtrHours } from "./ojt-hours";

const now = new Date("2026-11-12T10:00:00Z");
const calculate = (times: string[], reason = "Verified against the company logbook") => calculateVerifiedAttendance("2026-11-11", times, reason, now);
test("credits a verified half day with no invented afternoon punches", () => {
  const result = calculate(["08:00", "12:00", "", ""]);
  assert.equal(result.total_hours, 4);
  assert.equal(result.time_in, "2026-11-11T00:00:00.000Z");
  assert.equal(result.pm_time_in, null);
  assert.equal(approvedDtrHours([{ student_id: "s", date: "2026-11-11", ...result, status: "PRESENT", approval_status: "SUPERVISOR_APPROVED" }]), 4);
});
test("excludes the break and supports afternoon-only work", () => {
  assert.equal(calculate(["08:00", "12:00", "13:00", "17:00"]).total_hours, 8);
  assert.equal(calculate(["08:00", "12:00", "13:00", "17:00"]).break_minutes, 60);
  assert.equal(calculate(["", "", "13:00", "16:30"]).total_hours, 3.5);
});
test("rejects incomplete, empty, reversed, malformed and overlapping times", () => {
  for (const times of [["08:00", "", "", ""], ["", "", "", ""], ["12:00", "08:00", "", ""], ["25:00", "26:00", "", ""], ["08:00", "14:00", "13:00", "17:00"]]) assert.throws(() => calculate(times));
});
test("requires a reason and rejects future times and invalid dates", () => {
  assert.throws(() => calculate(["08:00", "12:00", "", ""], " "));
  assert.throws(() => calculate(["08:00", "12:00", "", ""], "x".repeat(1001)));
  assert.throws(() => calculateVerifiedAttendance("2026-11-13", ["08:00", "12:00", "", ""], "Verified", now));
  assert.throws(() => calculateVerifiedAttendance("2026-02-30", ["08:00", "12:00", "", ""], "Verified", now));
});
test("only allows pending working attendance and approved zero-hour excused records", () => {
  const base = { status: "EXCUSED", approval_status: "SUPERVISOR_APPROVED", total_hours: 0 };
  assert.equal(canAdjustAttendance(base), true);
  assert.equal(canAdjustAttendance({ ...base, status: "PRESENT", approval_status: "PENDING" }), true);
  for (const changed of [{ status: "HOLIDAY", approval_status: "PENDING" }, { status: "ABSENT" }, { status: "PRESENT" }, { approval_status: "ADMIN_APPROVED" }, { approval_status: "REJECTED" }, { total_hours: 8 }]) assert.equal(canAdjustAttendance({ ...base, ...changed }), false);
});

test("morning present and afternoon absent credits only the morning, without a full-day absence", () => {
  const sessions = validateSessionStatuses("PRESENT", "ABSENT");
  const verified = calculateVerifiedAttendance("2026-11-11", ["08:00", "12:00", "", ""], "Confirmed half-day attendance", now, sessions);
  assert.equal(verified.total_hours, 4);
  assert.equal(verified.pm_time_in, null);
  assert.equal(verifiedAttendanceStatus("2026-11-11", verified, sessions), "PRESENT");
});

test("afternoon present credits the afternoon and uses its schedule for late status", () => {
  const sessions = validateSessionStatuses("ABSENT", "PRESENT");
  const verified = calculateVerifiedAttendance("2026-11-11", ["", "", "13:05", "17:00"], "Verified afternoon shift", now, sessions);
  assert.equal(verified.total_hours, 3.92);
  assert.equal(verifiedAttendanceStatus("2026-11-11", verified, sessions), "LATE");
  assert.equal(verifiedAttendanceStatus("2026-11-11", verified, sessions, "08:00", "13:30"), "PRESENT");
});

test("both absent and both not scheduled remain distinct zero-hour days", () => {
  for (const [morning, afternoon, expected] of [["ABSENT", "ABSENT", "ABSENT"], ["NOT_SCHEDULED", "NOT_SCHEDULED", "EXCUSED"], ["NOT_SCHEDULED", "ABSENT", "ABSENT"], ["EXCUSED", "EXCUSED", "EXCUSED"], ["EXCUSED", "ABSENT", "ABSENT"]]) {
    const sessions = validateSessionStatuses(morning, afternoon);
    const verified = calculateVerifiedAttendance("2026-11-11", ["", "", "", ""], "Confirmed session schedule", now, sessions);
    assert.equal(verified.total_hours, 0);
    assert.equal(verifiedAttendanceStatus("2026-11-11", verified, sessions), expected);
  }
});

test("not scheduled and present credits worked hours without inventing an absence", () => {
  const sessions = validateSessionStatuses("NOT_SCHEDULED", "PRESENT");
  const verified = calculateVerifiedAttendance("2026-11-11", ["", "", "13:00", "17:00"], "Afternoon only schedule", now, sessions);
  assert.equal(verified.total_hours, 4);
  assert.equal(sessions.morning, "NOT_SCHEDULED");
  assert.equal(verifiedAttendanceStatus("2026-11-11", verified, sessions), "PRESENT");
});

test("requires explicit valid session statuses and rejects punches in non-present sessions", () => {
  for (const status of ["", "HOLIDAY", "present", "__proto__"]) assert.throws(() => validateSessionStatuses(status, "PRESENT"));
  for (const status of ["ABSENT", "EXCUSED", "NOT_SCHEDULED"]) assert.throws(() => calculateVerifiedAttendance("2026-11-11", ["08:00", "12:00", "", ""], "Verified", now, { morning: status, afternoon: "ABSENT" }));
  assert.throws(() => calculateVerifiedAttendance("2026-11-11", ["", "", "", ""], "Verified", now, { morning: "PRESENT", afternoon: "ABSENT" }));
  assert.throws(() => calculateVerifiedAttendance("2026-11-13", ["", "", "", ""], "Verified", now, { morning: "ABSENT", afternoon: "ABSENT" }));
});

test("an excused session credits only hours worked in the other session", () => {
  const sessions = validateSessionStatuses("EXCUSED", "PRESENT");
  const verified = calculateVerifiedAttendance("2026-11-11", ["", "", "13:00", "17:00"], "Approved appointment", now, sessions);
  assert.equal(verified.total_hours, 4);
  assert.equal(verified.time_in, null);
  assert.equal(verifiedAttendanceStatus("2026-11-11", verified, sessions), "PRESENT");
});
