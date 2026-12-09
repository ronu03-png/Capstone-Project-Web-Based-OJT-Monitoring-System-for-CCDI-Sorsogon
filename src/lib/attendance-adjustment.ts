export type VerifiedTimes = { time_in: string | null; time_out: string | null; pm_time_in: string | null; pm_time_out: string | null };
export type SessionStatus = "PRESENT" | "ABSENT" | "EXCUSED" | "NOT_SCHEDULED";
export const SESSION_STATUS_LABELS: Record<SessionStatus, string> = { PRESENT: "Present", ABSENT: "Absent", EXCUSED: "Excused", NOT_SCHEDULED: "Not Scheduled" };
export function validateSessionStatuses(morning: string, afternoon: string) {
  const valid = (value: string): value is SessionStatus => Object.hasOwn(SESSION_STATUS_LABELS, value);
  if (!valid(morning) || !valid(afternoon)) throw new Error("Choose a status for both morning and afternoon.");
  return { morning, afternoon };
}
export type AttendanceAdjustment = {
  reviewer_id: string; reviewer_name: string; adjusted_at: string; reason: string;
  before: VerifiedTimes & { status: string; approval_status: string; total_hours: number; remarks: string | null };
  verified: VerifiedTimes & { status: "PRESENT" | "LATE" | "ABSENT" | "EXCUSED"; total_hours: number; morning_status?: SessionStatus; afternoon_status?: SessionStatus };
};

export function canAdjustAttendance(record: { approval_status: string; status: string; total_hours: number | null }) {
  return ["PENDING", "RESUBMITTED"].includes(record.approval_status) && record.status !== "HOLIDAY"
    || record.approval_status === "SUPERVISOR_APPROVED" && record.status === "EXCUSED" && !record.total_hours;
}

// A verified day contains one or two complete, non-overlapping sessions in Philippine time.
export function calculateVerifiedAttendance(date: string, values: string[], reason: string, now = new Date(), sessions?: { morning: string; afternoon: string }) {
  if (!reason.trim() || reason.trim().length > 1000) throw new Error("Enter a verification reason (up to 1,000 characters).");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || values.length !== 4) throw new Error("Invalid attendance date or times.");
  const day = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) throw new Error("Invalid attendance date.");
  if (date > new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10)) throw new Error("Cannot verify attendance for a future date.");
  if (sessions) {
    const selected = validateSessionStatuses(sessions.morning, sessions.afternoon);
    for (const [index, status] of [selected.morning, selected.afternoon].entries()) {
      const hasIn = !!values[index * 2], hasOut = !!values[index * 2 + 1];
      if (status === "PRESENT" && (!hasIn || !hasOut)) throw new Error("Present sessions require both time in and time out.");
      if (status !== "PRESENT" && (hasIn || hasOut)) throw new Error("Absent, Excused, and Not Scheduled sessions must have blank working times.");
    }
  }
  const times = values.map((value) => {
    if (!value) return null;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Error("Use valid hours and minutes.");
    const timestamp = new Date(`${date}T${value}:00+08:00`);
    if (!Number.isFinite(timestamp.getTime()) || timestamp > now) throw new Error("Verified working times cannot be in the future.");
    return timestamp;
  });
  let milliseconds = 0;
  for (const start of [0, 2]) {
    const a = times[start], b = times[start + 1];
    if (!!a !== !!b) throw new Error("Enter both time in and time out for each worked session.");
    if (a && b) {
      if (b <= a) throw new Error("Time out must be later than time in.");
      milliseconds += b.getTime() - a.getTime();
    }
  }
  if (!milliseconds && !sessions) throw new Error("Enter at least one complete worked session.");
  if (times[1] && times[2] && times[2] < times[1]) throw new Error("Working sessions must not overlap.");
  return {
    time_in: times[0]?.toISOString() ?? null, time_out: times[1]?.toISOString() ?? null,
    pm_time_in: times[2]?.toISOString() ?? null, pm_time_out: times[3]?.toISOString() ?? null,
    total_hours: Math.round(milliseconds / 36_000) / 100,
    break_minutes: times[1] && times[2] ? Math.round((times[2].getTime() - times[1].getTime()) / 60_000) : 0,
  };
}

export function verifiedAttendanceStatus(date: string, times: VerifiedTimes, sessions: { morning: SessionStatus; afternoon: SessionStatus }, morningSchedule = "08:00", afternoonSchedule = "13:00") {
  const firstIn = times.time_in ?? times.pm_time_in;
  if (!firstIn) return sessions.morning === "ABSENT" || sessions.afternoon === "ABSENT" ? "ABSENT" as const : "EXCUSED" as const;
  const schedule = times.time_in ? morningSchedule : afternoonSchedule;
  return new Date(firstIn) > new Date(`${date}T${schedule.slice(0, 5)}:00+08:00`) ? "LATE" as const : "PRESENT" as const;
}
