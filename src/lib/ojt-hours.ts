export type HoursRecord = {
  student_id: string;
  date: string;
  total_hours: number | null;
  approval_status: string;
  status: string;
};

export function approvedDtrHours(records: HoursRecord[], studentId?: string, start?: string, end?: string) {
  const hundredths = records.reduce((sum, record) => {
    if (studentId && record.student_id !== studentId) return sum;
    if (start && record.date < start.slice(0, 10)) return sum;
    if (end && record.date > end.slice(0, 10)) return sum;
    if (!["SUPERVISOR_APPROVED", "ADMIN_APPROVED"].includes(record.approval_status)) return sum;
    if (!["PRESENT", "LATE"].includes(record.status)) return sum;
    const hours = Number(record.total_hours);
    return sum + (Number.isFinite(hours) && hours > 0 ? Math.round(hours * 100) : 0);
  }, 0);
  return hundredths / 100;
}

export function hoursMatch(reported: number, verified: number) {
  return Math.round(reported * 100) === Math.round(verified * 100);
}

export function weeklyHoursIssue(report: {
  student_id: string; week_start_date: string; week_end_date: string; total_hours: number;
  activities: { date: string; hours_spent: number | null }[];
}, records: HoursRecord[]) {
  const verified = approvedDtrHours(records, report.student_id, report.week_start_date, report.week_end_date);
  if (!hoursMatch(report.total_hours, verified)) return `Reported ${report.total_hours.toFixed(2)} hours, but approved DTR attendance for this period totals ${verified.toFixed(2)} hours.`;
  const daily = new Map<string, number>();
  for (const activity of report.activities) {
    const hours = Number(activity.hours_spent ?? 0);
    if (!Number.isFinite(hours) || hours < 0 || activity.date < report.week_start_date || activity.date > report.week_end_date) return "An activity has invalid hours or a date outside the report period.";
    daily.set(activity.date, (daily.get(activity.date) ?? 0) + Math.round(hours * 100));
  }
  if (!hoursMatch([...daily.values()].reduce((sum, value) => sum + value, 0) / 100, report.total_hours)) return "Activity hours do not add up to the report total.";
  for (const [date, hundredths] of daily) {
    if (hundredths > Math.round(approvedDtrHours(records, report.student_id, date, date) * 100)) return `Activity hours on ${date} exceed approved DTR attendance for that day.`;
  }
  return null;
}
