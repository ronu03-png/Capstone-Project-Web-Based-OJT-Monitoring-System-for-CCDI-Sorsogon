import { hasAttendancePunches } from "./attendance";
import { approvedDtrHours, type HoursRecord } from "./ojt-hours";

type RecordedDtr = HoursRecord & {
  time_in: string | null;
  time_out: string | null;
  pm_time_in: string | null;
  pm_time_out: string | null;
};

/** Week 1 is the Monday–Sunday week containing the first actual check-in.
 * Generated missing-attendance rows must never establish the first DTR week.
 * Later weeks are consecutive calendar weeks, including weeks without punches.
 */
export function getRecordedDtrWeek<T extends RecordedDtr>(records: T[], studentId: string, weekNumber: number) {
  if (!Number.isInteger(weekNumber) || weekNumber < 1) return null;
  const studentRecords = records.filter((record) => record.student_id === studentId);
  const recorded = studentRecords.filter(hasAttendancePunches).sort((a, b) => a.date.localeCompare(b.date));
  if (!recorded.length) return null;

  const start = new Date(`${recorded[0].date.slice(0, 10)}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7 + (weekNumber - 1) * 7);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  const startDate = start.toISOString().slice(0, 10);
  const endDate = end.toISOString().slice(0, 10);
  const entries = studentRecords.filter((record) => record.date >= startDate && record.date <= endDate
    && (hasAttendancePunches(record) || ["SUPERVISOR_APPROVED", "ADMIN_APPROVED"].includes(record.approval_status)))
    .sort((a, b) => a.date.localeCompare(b.date));

  return { startDate, endDate, entries, approvedHours: approvedDtrHours(entries, studentId) };
}
