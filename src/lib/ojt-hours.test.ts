import assert from "node:assert/strict";
import test from "node:test";
import { approvedDtrHours, hoursMatch, weeklyHoursIssue, type HoursRecord } from "./ojt-hours";
import { formatHours } from "./format";

const entry: HoursRecord = { student_id: "jeff", date: "2026-10-08", total_hours: 2.96, status: "LATE", approval_status: "SUPERVISOR_APPROVED" };
const report = { student_id: "jeff", week_start_date: "2026-10-05", week_end_date: "2026-10-09", total_hours: 40, activities: [{ date: "2026-10-08", hours_spent: 40 }] };

test("profile preserves the recorded hundredths instead of rounding to 3 hours", () => {
  assert.equal(formatHours(approvedDtrHours([entry], "jeff")), "2.96 hrs");
  assert.equal(formatHours(500 - approvedDtrHours([entry], "jeff")), "497.04 hrs");
  assert.equal(formatHours(0), "0 hrs");
});

test("only approved attendance contributes to progress", () => {
  const records = [entry, { ...entry, approval_status: "PENDING" }, { ...entry, approval_status: "RESUBMITTED" }, { ...entry, approval_status: "REJECTED" }, { ...entry, status: "ABSENT" }, { ...entry, status: "EXCUSED" }];
  assert.equal(approvedDtrHours(records, "jeff"), 2.96);
  assert.equal(approvedDtrHours(records, "brandon"), 0);
  assert.equal(approvedDtrHours([{ ...entry, total_hours: -1 }]), 0);
  assert.equal(approvedDtrHours([{ ...entry, total_hours: NaN }]), 0);
});

test("weekly verified hours are restricted to the student and inclusive date range", () => {
  const records = [entry, { ...entry, student_id: "brandon", total_hours: 8 }, { ...entry, date: "2026-10-10", total_hours: 8 }];
  assert.equal(approvedDtrHours(records, "jeff", "2026-10-08", "2026-10-08"), 2.96);
  assert.equal(approvedDtrHours(records, "jeff", "2026-10-12", "2026-10-16"), 0);
});

test("the screenshot's 40-hour reports cannot pass DTR verification", () => {
  assert.match(weeklyHoursIssue(report, [entry])!, /2.96 hours/);
  assert.match(weeklyHoursIssue({ ...report, student_id: "brandon" }, [entry])!, /0.00 hours/);
  assert.equal(weeklyHoursIssue({ ...report, total_hours: 2.96, activities: [{ date: "2026-10-08", hours_spent: 2.96 }] }, [entry]), null);
});

test("matching totals cannot conceal activity hours assigned to an unrecorded day", () => {
  assert.match(weeklyHoursIssue({ ...report, total_hours: 2.96, activities: [{ date: "2026-10-09", hours_spent: 2.96 }] }, [entry])!, /exceed approved DTR/);
  assert.match(weeklyHoursIssue({ ...report, total_hours: 2.96, activities: [{ date: "2026-10-12", hours_spent: 2.96 }] }, [entry])!, /outside the report period/);
});

test("totals sum in hundredths and permit harmless floating point error", () => {
  assert.equal(approvedDtrHours([{ ...entry, total_hours: 0.1 }, { ...entry, total_hours: 0.2 }]), 0.3);
  assert.equal(hoursMatch(0.1 + 0.2, 0.3), true);
  assert.equal(hoursMatch(2.96, 3), false);
});
