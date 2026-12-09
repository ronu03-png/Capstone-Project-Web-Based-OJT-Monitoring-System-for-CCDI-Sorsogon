import assert from "node:assert/strict";
import test from "node:test";
import { attendanceDate, attendanceShiftEnd, attendanceCheckInWindow, hasAttendancePunches, isPendingDtr, isUnverifiedAbsence, missingAttendanceDates, isOfficialDtr, missingAttendanceOutcome } from "./attendance";

const student = { status: "ONGOING", start_date: "2026-11-02", actual_end_date: null, schedule_time_out: "17:00" };
const generated = { status: "ABSENT", approval_status: "PENDING", time_in: null, time_out: null, pm_time_in: null, pm_time_out: null };

test("Unable to Check In stays pending until session attendance is verified", () => {
  const unable = { ...generated, ...missingAttendanceOutcome("unable"), attendance_adjustments: [] };
  assert.equal(unable.approval_status, "PENDING");
  assert.equal(isUnverifiedAbsence(unable), true);
  assert.equal(isOfficialDtr(unable), false);
  assert.equal(isOfficialDtr({ ...unable, approval_status: "SUPERVISOR_APPROVED" }), false);
  const verified = { ...unable, status: "PRESENT", approval_status: "SUPERVISOR_APPROVED", attendance_adjustments: [{ reason: "Verified morning session" }] };
  assert.equal(isOfficialDtr(verified), true);
});

test("confirmed absences and holidays remain official; pending submissions never do", () => {
  assert.equal(isOfficialDtr({ ...generated, ...missingAttendanceOutcome("absent") }), true);
  assert.equal(isOfficialDtr({ status: "HOLIDAY", approval_status: "SUPERVISOR_APPROVED" }), true);
  assert.equal(isOfficialDtr({ status: "LATE", approval_status: "SUPERVISOR_APPROVED" }), true);
  for (const approval_status of ["PENDING", "RESUBMITTED", "REJECTED"]) assert.equal(isOfficialDtr({ status: "PRESENT", approval_status }), false);
});

test("verified Not Scheduled days are distinct from legacy unverified Excused records", () => {
  assert.equal(isOfficialDtr({ status: "EXCUSED", approval_status: "SUPERVISOR_APPROVED" }), false);
  assert.equal(isOfficialDtr({ status: "EXCUSED", approval_status: "ADMIN_APPROVED", attendance_adjustments: [] }), false);
  assert.equal(isOfficialDtr({ status: "EXCUSED", approval_status: "SUPERVISOR_APPROVED", attendance_adjustments: [{ verified: { morning_status: "NOT_SCHEDULED", afternoon_status: "NOT_SCHEDULED" } }] }), true);
});

test("student submissions and generated records have separate counts", () => {
  const submission = { ...generated, status: "LATE", pm_time_in: "2026-11-06T05:10:00Z" };
  assert.equal(isUnverifiedAbsence(generated), true);
  assert.equal(isPendingDtr(generated), false);
  assert.equal(hasAttendancePunches(generated), false);
  assert.equal(isPendingDtr(submission), true);
  assert.equal(isPendingDtr({ ...submission, approval_status: "RESUBMITTED" }), true);
  assert.equal(isUnverifiedAbsence(submission), false);
  assert.equal(isUnverifiedAbsence({ ...generated, approval_status: "SUPERVISOR_APPROVED" }), false);
});

test("cutoff is strictly after shift end plus an hour in Philippine time", () => {
  assert.equal(attendanceShiftEnd("2026-11-06", "17:00")?.toISOString(), "2026-11-06T09:00:00.000Z");
  assert.equal(missingAttendanceDates(student, new Date("2026-11-06T10:00:00Z")).includes("2026-11-06"), false);
  assert.equal(missingAttendanceDates(student, new Date("2026-11-06T10:00:00.001Z")).includes("2026-11-06"), true);
  assert.equal(attendanceDate(new Date("2026-11-05T16:01:00Z")), "2026-11-06");
});

test("only ongoing, started weekday shifts are candidates", () => {
  const now = new Date("2026-11-08T12:00:00Z");
  assert.deepEqual(missingAttendanceDates(student, now), ["2026-11-06", "2026-11-05", "2026-11-04", "2026-11-03", "2026-11-02"]);
  for (const status of ["NOT_STARTED", "COMPLETED", "FAILED"]) {
    assert.deepEqual(missingAttendanceDates({ ...student, status }, now), []);
  }
  assert.deepEqual(missingAttendanceDates({ ...student, start_date: "2026-11-06" }, now), ["2026-11-06"]);
  assert.deepEqual(missingAttendanceDates({ ...student, actual_end_date: "2026-11-02" }, now), ["2026-11-02"]);
});

test("missing or invalid schedules do not create assumed absences", () => {
  const now = new Date("2026-11-06T12:00:00Z");
  assert.deepEqual(missingAttendanceDates({ ...student, start_date: null }, now), []);
  for (const schedule_time_out of [null, "", "25:00", "17:99", "invalid"]) {
    assert.deepEqual(missingAttendanceDates({ ...student, schedule_time_out }, now), []);
  }
});

const checkInSchedule = { schedule_time_in: "08:00", schedule_break_start: "12:00", schedule_break_end: "13:00", schedule_time_out: "17:00" };
const windowAt = (time: string, schedule = checkInSchedule) => attendanceCheckInWindow(schedule, "2026-11-12", new Date(`2026-11-12T${time}+08:00`));
test("check-in opens exactly 30 minutes early and ends at the afternoon cutoff", () => {
  assert.equal(windowAt("07:29:59").session, null);
  assert.equal(windowAt("07:30:00").session, "morning");
  assert.equal(windowAt("12:00:00").session, "morning");
  assert.equal(windowAt("12:00:01").session, null);
  assert.equal(windowAt("12:29:59").canPm, false);
  assert.equal(windowAt("12:30:00").session, "afternoon");
  assert.equal(windowAt("17:59:59").canPm, true);
  assert.equal(windowAt("18:00:00").closed, true);
  assert.equal(windowAt("23:59:59").session, null);
});
test("different schedules use their own opening and closing times", () => {
  const schedule = { ...checkInSchedule, schedule_time_in: "09:00", schedule_break_end: "14:00", schedule_time_out: "18:30" };
  assert.equal(windowAt("08:29:59", schedule).session, null);
  assert.equal(windowAt("08:30:00", schedule).session, "morning");
  assert.equal(windowAt("13:29:59", schedule).canPm, false);
  assert.equal(windowAt("13:30:00", schedule).canPm, true);
  assert.equal(windowAt("19:30:00", schedule).closed, true);
});
test("check-in is timezone independent and rejects stale days or invalid schedules", () => {
  assert.equal(attendanceCheckInWindow(checkInSchedule, "2026-11-12", new Date("2026-11-12T04:30:00Z")).session, "afternoon");
  assert.equal(attendanceCheckInWindow(checkInSchedule, "2026-11-11", new Date("2026-11-12T04:30:00Z")).session, null);
  assert.equal(windowAt("09:00:00", { ...checkInSchedule, schedule_time_in: "invalid" }).closed, true);
  assert.equal(windowAt("09:00:00", { ...checkInSchedule, schedule_break_end: "11:00" }).closed, true);
});
