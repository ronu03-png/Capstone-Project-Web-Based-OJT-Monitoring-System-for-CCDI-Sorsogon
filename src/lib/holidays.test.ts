import assert from "node:assert/strict";
import test from "node:test";
import { canManageHolidayCompany, getHolidayPolicy, holidayAttendanceState, holidayKey, mergeHolidaySettings, validCalendarDate, type HolidayEntry } from "./holidays";
import { hasAttendancePunches, isPendingDtr, isPendingHoliday, isUnverifiedAbsence } from "./attendance";
import { approvedDtrHours } from "./ojt-hours";

const reference: HolidayEntry = { date: "2026-11-02", name: "All Souls' Day", companyId: null, observed: null };
const observed: HolidayEntry = { ...reference, companyId: "company-a", observed: true };
const working: HolidayEntry = { ...reference, companyId: "company-b", observed: false };

test("company decisions override reference holidays without assuming all companies close", () => {
  const entries = [reference, observed, working];
  assert.equal(getHolidayPolicy(entries, "company-a", reference.date), observed);
  assert.equal(getHolidayPolicy(entries, "company-b", reference.date), working);
  assert.equal(getHolidayPolicy(entries, "company-c", reference.date), reference);
  assert.equal(holidayAttendanceState(entries, "company-a", reference.date).holiday, true);
  assert.equal(holidayAttendanceState(entries, "company-b", reference.date).holiday, false);
  assert.match(holidayAttendanceState(entries, "company-c", reference.date).remarks!, /needs confirmation/);
  assert.equal(holidayAttendanceState(entries, "company-a", "2026-11-03").holiday, false);
});

test("company and date keys keep independent choices; settings survive JSON round trips", () => {
  const rows = [observed, working].map((entry) => ({ key: holidayKey(entry.date, entry.companyId), value: JSON.stringify(entry) }));
  const restored = mergeHolidaySettings(rows);
  assert.deepEqual(getHolidayPolicy(restored, "company-a", reference.date), observed);
  assert.deepEqual(getHolidayPolicy(restored, "company-b", reference.date), working);
  assert.equal(getHolidayPolicy(mergeHolidaySettings([]), "company-a", reference.date)?.observed, null);
  assert.equal(getHolidayPolicy(restored, "company-a", "2027-11-02"), null);
  assert.equal(getHolidayPolicy(restored, "company-a", "2026-02-25")?.observed, false);
});

test("invalid dates and corrupted calendar rows fail instead of creating assumed absences", () => {
  for (const date of ["2026-02-30", "2026-13-01", "2026-2-1", "invalid"]) assert.equal(validCalendarDate(date), false);
  assert.equal(validCalendarDate("2028-02-29"), true);
  assert.throws(() => mergeHolidaySettings([{ key: holidayKey(reference.date, null), value: "invalid" }]));
  assert.throws(() => mergeHolidaySettings([{ key: holidayKey(reference.date, "other-company"), value: JSON.stringify(observed) }]));
});

test("holiday review is separate from absence and actual DTR submission counts", () => {
  const record = { status: "HOLIDAY", approval_status: "PENDING", time_in: null, time_out: null, pm_time_in: null, pm_time_out: null };
  assert.equal(isPendingHoliday(record), true);
  assert.equal(isUnverifiedAbsence(record), false);
  assert.equal(isPendingDtr(record), false);
  assert.equal(isPendingHoliday({ ...record, approval_status: "SUPERVISOR_APPROVED" }), false);
  const attended = { ...record, status: "PRESENT", time_in: "2026-11-02T00:00:00Z" };
  assert.equal(hasAttendancePunches(attended), true);
  assert.equal(isPendingHoliday(attended), false);
  assert.equal(isPendingDtr(attended), true);
});

test("non-working holidays earn no hours; actual approved attendance on a holiday still counts", () => {
  const record = { student_id: "student", date: reference.date, total_hours: 8, approval_status: "SUPERVISOR_APPROVED", status: "HOLIDAY" };
  assert.equal(approvedDtrHours([record]), 0);
  assert.equal(approvedDtrHours([{ ...record, status: "PRESENT" }]), 8);
});

test("Admin can manage only explicitly classified School/CCDI placements", () => {
  const companies = [{ id: "external", is_school_placement: false }, { id: "ccdi-library", is_school_placement: true }];
  assert.equal(canManageHolidayCompany("ADMIN", companies, "ccdi-library"), true);
  assert.equal(canManageHolidayCompany("ADMIN", companies, "external"), false);
  assert.equal(canManageHolidayCompany("ADMIN", companies, "missing"), false);
  assert.equal(canManageHolidayCompany("ADMIN", companies, null), false);
  assert.equal(canManageHolidayCompany("ADMIN", [], "ccdi-library"), false);
});

test("supervisors retain access only to assigned placements and cannot edit global references", () => {
  const assigned = [{ id: "company-a", is_school_placement: false }];
  assert.equal(canManageHolidayCompany("SUPERVISOR", assigned, "company-a"), true);
  assert.equal(canManageHolidayCompany("SUPERVISOR", assigned, "company-b"), false);
  assert.equal(canManageHolidayCompany("SUPERVISOR", assigned, null), false);
  assert.equal(canManageHolidayCompany("STUDENT", assigned, "company-a"), false);
  assert.equal(canManageHolidayCompany("UNKNOWN", [{ id: "school", is_school_placement: true }], "school"), false);
});

test("missing or removed school classification fails closed", () => {
  assert.equal(canManageHolidayCompany("ADMIN", [{ id: "CCDI School Library", is_school_placement: false }], "CCDI School Library"), false);
  // A legacy or incomplete record must never gain school permissions from its name.
  assert.equal(canManageHolidayCompany("ADMIN", [{ id: "school", is_school_placement: undefined as unknown as boolean }], "school"), false);
});

test("a calamity suspension marks only the selected company as non-working and keeps the reason", () => {
  const entry: HolidayEntry = { date: "2026-11-18", name: "Typhoon", companyId: "company-a", observed: true, workSuspended: true };
  const entries = mergeHolidaySettings([{ key: holidayKey(entry.date, entry.companyId), value: JSON.stringify(entry) }]);
  const state = holidayAttendanceState(entries, "company-a", entry.date);
  assert.equal(state.holiday, true);
  assert.match(state.remarks!, /^Work suspended due to calamity: Typhoon/);
  assert.equal(holidayAttendanceState(entries, "company-b", entry.date).holiday, false);
});
