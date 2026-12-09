/** Attendance dates and cutoffs use the campus timezone, regardless of server timezone. */
export const ATTENDANCE_OFFSET = "+08:00";
export const MISSING_ATTENDANCE_NOTE = "System-generated: no check-in recorded for this day - awaiting supervisor verification.";

// Older Unable to Check In decisions were approved before working-time verification.
// Keep those records available to the supervisor, but outside official Admin records.
export const OFFICIAL_DTR_FILTER = "status.neq.EXCUSED,attendance_adjustments.neq.[]";
export function isOfficialDtr(record: { approval_status: string; status: string; attendance_adjustments?: unknown[] | null }) {
  return ["SUPERVISOR_APPROVED", "ADMIN_APPROVED"].includes(record.approval_status)
    && (record.status !== "EXCUSED" || !!record.attendance_adjustments?.length);
}

export function missingAttendanceOutcome(decision: "absent" | "unable") {
  return decision === "unable"
    ? { status: "EXCUSED" as const, approval_status: "PENDING" as const, remarks: "Unable to check in - awaiting supervisor verification of working times; 0 OJT hours credited." }
    : { status: "ABSENT" as const, approval_status: "SUPERVISOR_APPROVED" as const, remarks: "Supervisor confirmed absence; 0 OJT hours credited." };
}

type Punches = {
  time_in: string | null;
  time_out: string | null;
  pm_time_in: string | null;
  pm_time_out: string | null;
};
type AttendanceRecord = Punches & { status: string; approval_status: string };

export function hasAttendancePunches(record: Punches) {
  return !!(record.time_in || record.time_out || record.pm_time_in || record.pm_time_out);
}

// Legacy generated records have ABSENT/EXCUSED status and no punches.
// Keep recognizing them without rewriting attendance or review history.
export function isGeneratedAttendance(record: AttendanceRecord) {
  return !hasAttendancePunches(record) && ["ABSENT", "EXCUSED", "HOLIDAY"].includes(record.status);
}

export function isUnverifiedAbsence(record: AttendanceRecord) {
  return ["ABSENT", "EXCUSED"].includes(record.status) && isGeneratedAttendance(record) && ["PENDING", "RESUBMITTED"].includes(record.approval_status);
}

export function isPendingHoliday(record: AttendanceRecord) {
  return record.status === "HOLIDAY" && !hasAttendancePunches(record) && ["PENDING", "RESUBMITTED"].includes(record.approval_status);
}

export function isPendingDtr(record: AttendanceRecord) {
  return hasAttendancePunches(record) && ["PENDING", "RESUBMITTED"].includes(record.approval_status);
}

export function attendanceDate(now = new Date()) {
  return new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
}

export function attendanceShiftEnd(date: string, time: string) {
  const match = time.match(/^(\d{1,2})[:.](\d{2})(?::\d{2})?$/);
  if (!match || +match[1] > 23 || +match[2] > 59) return null;
  return new Date(`${date}T${match[1].padStart(2, "0")}:${match[2]}:00${ATTENDANCE_OFFSET}`);
}

/** Current schedule model supports weekday shifts only; exceptions require review. */
export function missingAttendanceDates(student: {
  status: string;
  start_date: string | null;
  actual_end_date: string | null;
  schedule_time_out: string | null;
}, now = new Date(), lookbackDays = 7) {
  if (student.status !== "ONGOING" || !student.start_date || !student.schedule_time_out) return [];
  const today = attendanceDate(now);
  const dates: string[] = [];
  for (let back = 0; back < lookbackDays; back++) {
    const day = new Date(`${today}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() - back);
    if ([0, 6].includes(day.getUTCDay())) continue;
    const date = day.toISOString().slice(0, 10);
    if (date < student.start_date.slice(0, 10)) continue;
    if (student.actual_end_date && date > student.actual_end_date.slice(0, 10)) continue;
    const end = attendanceShiftEnd(date, student.schedule_time_out);
    if (end && now.getTime() > end.getTime() + 3_600_000) dates.push(date);
  }
  return dates;
}

export type CheckInSchedule = {
  schedule_time_in: string | null;
  schedule_break_start: string | null;
  schedule_break_end: string | null;
  schedule_time_out: string | null;
};

/** Schedule windows take precedence over clock labels (e.g. 12:30 PM early arrival). */
export function attendanceCheckInWindow(schedule: CheckInSchedule, date: string, now: Date) {
  const amStart = attendanceShiftEnd(date, schedule.schedule_time_in ?? "08:00");
  const amEnd = attendanceShiftEnd(date, schedule.schedule_break_start ?? "12:00");
  const pmStart = attendanceShiftEnd(date, schedule.schedule_break_end ?? "13:00");
  const pmEnd = attendanceShiftEnd(date, schedule.schedule_time_out ?? "17:00");
  const valid = !!(amStart && amEnd && pmStart && pmEnd && amStart < amEnd && amEnd <= pmStart && pmStart < pmEnd);
  const amOpens = amStart ? amStart.getTime() - 30 * 60_000 : 0;
  const pmOpens = pmStart ? pmStart.getTime() - 30 * 60_000 : 0;
  const closes = pmEnd ? Math.min(pmEnd.getTime() + 3_600_000, new Date(`${date}T23:59:59.999${ATTENDANCE_OFFSET}`).getTime() + 1) : 0;
  const sameDay = attendanceDate(now) === date;
  const closed = !valid || !sameDay || now.getTime() >= closes;
  const canPm = !closed && now.getTime() >= pmOpens;
  const canAm = !closed && !canPm && now.getTime() >= amOpens && now.getTime() <= amEnd!.getTime();
  return { session: canPm ? "afternoon" as const : canAm ? "morning" as const : null, canAm, canPm, closed, amOpens, pmOpens, closes };
}
