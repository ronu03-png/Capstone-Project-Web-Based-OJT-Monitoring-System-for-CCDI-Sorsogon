import assert from "node:assert/strict";
import test from "node:test";
import { getRecordedDtrWeek } from "./dtr-week";

const first = {
  student_id: "jeff", date: "2026-10-08", total_hours: 2.96,
  approval_status: "SUPERVISOR_APPROVED", status: "LATE",
  time_in: "2026-10-08T01:13:48Z", time_out: "2026-10-08T04:11:11Z",
  pm_time_in: "2026-10-08T05:00:25Z", pm_time_out: "2026-10-08T05:00:32Z",
};
const missing = {
  ...first, date: "2026-10-01", total_hours: 0, status: "ABSENT", approval_status: "PENDING",
  time_in: null, time_out: null, pm_time_in: null, pm_time_out: null,
};

test("Week 1 contains the first recorded DTR, ignoring generated missing attendance", () => {
  const week = getRecordedDtrWeek([missing, first], "jeff", 1)!;
  assert.equal(week.startDate, "2026-10-05");
  assert.equal(week.endDate, "2026-10-11");
  assert.equal(week.approvedHours, 2.96);
  assert.deepEqual(week.entries, [first]);
});

test("a student without punches has no recorded DTR week", () => {
  assert.equal(getRecordedDtrWeek([missing, first], "brandon", 1), null);
  assert.equal(getRecordedDtrWeek([missing], "jeff", 1), null);
});

test("pending and rejected punches remain visible but never count as approved hours", () => {
  const records = [first, { ...first, date: "2026-10-09", approval_status: "PENDING" },
    { ...first, date: "2026-10-10", approval_status: "REJECTED" }];
  const week = getRecordedDtrWeek(records, "jeff", 1)!;
  assert.equal(week.entries.length, 3);
  assert.equal(week.approvedHours, 2.96);
});

test("calendar weeks include Sunday and preserve empty weeks and student boundaries", () => {
  const sunday = { ...first, date: "2026-10-11", total_hours: 1 };
  const later = { ...first, date: "2026-10-19", total_hours: 8 };
  const otherStudent = { ...first, student_id: "brandon", date: "2026-09-01" };
  const records = [later, otherStudent, sunday, first];
  assert.equal(getRecordedDtrWeek(records, "jeff", 1)!.approvedHours, 3.96);
  assert.equal(getRecordedDtrWeek(records, "jeff", 2)!.entries.length, 0);
  assert.equal(getRecordedDtrWeek(records, "jeff", 3)!.approvedHours, 8);
  assert.equal(getRecordedDtrWeek(records, "jeff", 0), null);
});
