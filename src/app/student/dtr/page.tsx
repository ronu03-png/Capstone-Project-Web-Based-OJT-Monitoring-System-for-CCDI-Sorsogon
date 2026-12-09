import { isCalamitySuspension } from "@/lib/holidays";
import { attendanceDate, isUnverifiedAbsence, isPendingHoliday, isOfficialDtr } from "@/lib/attendance";
import { redirect } from "next/navigation";
import { Clock } from "lucide-react";

import { getCurrentUser } from "@/lib/auth/dal";
import { supabaseAdmin } from "@/lib/db/supabase";
import { formatDate, formatTime } from "@/lib/format";
import { autoCloseStaleDtrRecords, autoFlagAbsentDtrDays } from "@/services/dtr";

import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { DtrToday } from "./dtr-today";
import { DtrHistorySection } from "./history-section";
import { AdjustmentHistory } from "@/components/attendance/adjustment-history";

const APPROVAL_LABEL: Record<string, { label: string; className: string }> = {
  PENDING: { label: "Pending", className: "bg-status-warning-bg text-status-warning" },
  RESUBMITTED: { label: "Resubmitted", className: "bg-status-info-bg text-status-info" },
  SUPERVISOR_APPROVED: { label: "Approved", className: "bg-status-success-bg text-status-success" },
  ADMIN_APPROVED: { label: "Approved", className: "bg-status-success-bg text-status-success" },
  REJECTED: { label: "Rejected", className: "bg-status-danger-bg text-status-danger" },
};

function parseTime(t: string | null): { h: number; m: number } | null {
  if (!t) return null;
  const m = String(t).match(/(\d{1,2})[:.](\d{2})/);
  if (!m) return null;
  return { h: Number(m[1]), m: Number(m[2]) };
}

// "07:30" -> "7:30 AM", "17:00" -> "5:00 PM"
function to12h(t: string | null): string {
  const p = parseTime(t);
  if (!p) return "—";
  const period = p.h >= 12 ? "PM" : "AM";
  const h12 = p.h % 12 || 12;
  return `${h12}:${String(p.m).padStart(2, "0")} ${period}`;
}

export default async function StudentDtrPage() {
  const user = await getCurrentUser();
  if (!user.student) redirect("/unauthorized");

  // Auto-close punches left open 1hr+ past the scheduled shift end,
  // and flag days with no check-in as tentative absences
  await autoCloseStaleDtrRecords();
  await autoFlagAbsentDtrDays();

  const [{ data: student }, { data: dtrRecords }] = await Promise.all([
    supabaseAdmin
      .from("students")
      .select("id, schedule_time_in, schedule_time_out, schedule_break_start, schedule_break_end")
      .eq("id", user.student.id)
      .single(),
    supabaseAdmin
      .from("dtr_records")
      .select("*")
      .eq("student_id", user.student.id)
      .order("date", { ascending: false })
      .limit(50),
  ]);

  const now = new Date();
  const today = attendanceDate(now);

  const all = dtrRecords ?? [];
  const todayDtr = all.find((r) => r.date === today) ?? null;
  const history = all.filter((r) => r.date !== today);

  const morningShift = `${to12h(student?.schedule_time_in ?? "08:00")} – ${to12h(student?.schedule_break_start ?? "12:00")}`;
  const afternoonShift = `${to12h(student?.schedule_break_end ?? "13:00")} – ${to12h(student?.schedule_time_out ?? "17:00")}`;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Daily Time Record"
        description="Record your OJT attendance and view your history."
      />

      <Card className="gap-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 sm:px-6">
          <div><h2 className="text-base font-semibold">Today&apos;s OJT Attendance</h2><p className="mt-1 text-xs text-muted-foreground">Your shift schedule and recorded attendance for today.</p></div>
        </div>
        <div className="space-y-5 p-5 sm:p-6">
        {todayDtr && isUnverifiedAbsence(todayDtr) && (
          <p role="status" className="rounded-lg border border-status-warning/25 bg-status-warning-bg px-4 py-3 text-sm leading-relaxed text-status-warning">{todayDtr.status === "EXCUSED" ? "Unable to Check In: your working times still require supervisor verification. No OJT hours have been credited." : "Unverified absence: no check-in was recorded after your shift cutoff. Your supervisor must verify this record; no OJT hours are credited yet."}</p>
        )}
        {todayDtr?.status === "HOLIDAY" && (
          <p role="status" className="rounded-lg border border-status-info/25 bg-status-info-bg px-4 py-3 text-sm leading-relaxed text-status-info">{isCalamitySuspension(todayDtr.remarks) ? todayDtr.remarks : <>Holiday recorded for your company. {isPendingHoliday(todayDtr) ? "Your supervisor will confirm whether it is observed. If you are working, record your actual attendance." : "No OJT hours are credited for a non-working holiday."}</>}</p>
        )}
        <DtrToday
          dtr={todayDtr}
          todayLabel={new Date(`${today}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}
          attendanceDay={today}
          schedule={{ schedule_time_in: student?.schedule_time_in ?? "08:00", schedule_break_start: student?.schedule_break_start ?? "12:00", schedule_break_end: student?.schedule_break_end ?? "13:00", schedule_time_out: student?.schedule_time_out ?? "17:00" }}
          morningShift={morningShift}
          afternoonShift={afternoonShift}
        />
        <AdjustmentHistory entries={todayDtr?.attendance_adjustments} />
        </div>
      </Card>

      <DtrHistorySection count={history.length}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Morning (In – Out)</TableHead>
              <TableHead>Afternoon (In – Out)</TableHead>
              <TableHead>Hours</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {history.map((r) => {
              const unverified = isUnverifiedAbsence(r);
              const latest = r.attendance_adjustments?.at(-1)?.verified;
              const excusedLabel = latest?.morning_status === "EXCUSED" || latest?.afternoon_status === "EXCUSED"
                ? "Excused"
                : latest?.morning_status === "NOT_SCHEDULED" && latest.afternoon_status === "NOT_SCHEDULED"
                  ? "Not Scheduled"
                  : "Unable to Check In";
              const awaitingTimes = r.status === "EXCUSED" && !isOfficialDtr(r) && !r.attendance_adjustments?.length;
              const badge = awaitingTimes ? { label: "Awaiting Working-Time Verification", className: "bg-status-warning-bg text-status-warning" } : unverified ? { label: "Unverified Absence", className: "bg-status-warning-bg text-status-warning" } : APPROVAL_LABEL[r.approval_status] ?? { label: r.approval_status, className: "bg-status-neutral-bg text-status-neutral" };
              return (
                <TableRow key={r.id}>
                  <TableCell className="py-4 font-medium">{formatDate(r.date)}<AdjustmentHistory entries={r.attendance_adjustments} /></TableCell>
                  <TableCell className="tabular-nums">{r.time_in || r.time_out ? `${formatTime(r.time_in)} – ${formatTime(r.time_out)}` : "—"}</TableCell>
                  <TableCell>
                    {r.pm_time_in || r.pm_time_out
                      ? `${formatTime(r.pm_time_in)} – ${formatTime(r.pm_time_out)}`
                      : "—"}
                  </TableCell>
                  <TableCell className="tabular-nums">{(r.total_hours ?? 0).toFixed(2)} <span className="text-xs text-muted-foreground">hrs</span></TableCell>
                  <TableCell className="min-w-64 whitespace-normal">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${badge.className}`}>
                        {badge.label}
                      </span>
                      {r.status === "HOLIDAY" && <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">{isCalamitySuspension(r.remarks) ? "Work Suspended" : isPendingHoliday(r) ? "Holiday - awaiting verification" : "Holiday"}</span>}
                      {r.status === "ABSENT" && !unverified && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">Absent</span>
                      )}
                      {r.status === "EXCUSED" && (
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">{excusedLabel}</span>
                      )}
                    </div>
                    {r.status === "HOLIDAY" && isCalamitySuspension(r.remarks) && <p className="mt-1 text-xs text-muted-foreground">{r.remarks}</p>}
                    {unverified && <p className="mt-1 text-xs text-muted-foreground">System-generated; awaiting supervisor verification.</p>}
                    {r.approval_status === "REJECTED" && r.rejection_reason && (
                      <p className="mt-1 max-w-[200px] text-xs text-red-600">{r.rejection_reason}</p>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
            {history.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                  <Clock className="mx-auto mb-2 h-8 w-8 text-muted-foreground/40" />
                  No previous DTR records.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </DtrHistorySection>
    </div>
  );
}
