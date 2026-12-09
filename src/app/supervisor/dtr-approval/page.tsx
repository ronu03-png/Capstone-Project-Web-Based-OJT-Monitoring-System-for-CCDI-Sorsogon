import { HolidayCalendarSection } from "@/components/attendance/holiday-calendar-section";
import { isUnverifiedAbsence, isPendingHoliday } from "@/lib/attendance";
import { redirect } from "next/navigation";
import { CheckCircle2 } from "lucide-react";

import { getCurrentUser } from "@/lib/auth/dal";
import { supabaseAdmin } from "@/lib/db/supabase";
import { formatDate } from "@/lib/format";
import { autoCloseStaleDtrRecords, autoFlagAbsentDtrDays } from "@/services/dtr";

import { PageHeader } from "@/components/shared/page-header";
import { DtrReviewList } from "./review-list";
import { AdjustAttendanceButton } from "./adjust-attendance-button";
import { AdjustmentHistory } from "@/components/attendance/adjustment-history";

export default async function SupervisorDtrApprovalPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter } = await searchParams;
  const initialFilter = filter && ["submission", "absence", "holiday", "all"].includes(filter) ? filter : undefined;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // Auto-close punches left open 1hr+ past the scheduled shift end,
  // and flag days with no check-in as tentative absences
  await autoCloseStaleDtrRecords();
  await autoFlagAbsentDtrDays();

  // Get student IDs assigned to this supervisor
  const { data: students } = await supabaseAdmin
    .from("students")
    .select("id")
    .eq("supervisor_id", user.id);

  const studentIds = (students ?? []).map((s) => s.id);

  const { data: pendingDtrs, error: dtrError } = await supabaseAdmin
    .from("dtr_records")
    .select("id, student_id, date, updated_at, time_in, time_out, pm_time_in, pm_time_out, total_hours, remarks, attachment_url, status, approval_status, student:students(first_name, last_name, student_id, course, company_name)")
    .in("student_id", studentIds)
    .in("approval_status", ["PENDING", "RESUBMITTED"])
    .order("date", { ascending: false });

  const dtrList = (pendingDtrs ?? []).map((d) => {
    const s = Array.isArray(d.student) ? d.student[0] : d.student;
    return {
      studentId: d.student_id,
      studentNumber: s?.student_id ?? "",
      course: s?.course ?? "",
      companyName: s?.company_name ?? "",
      rawDate: d.date,
      version: d.updated_at ?? "",
      isUnverifiedAbsence: isUnverifiedAbsence(d),
      awaitingWorkingTimes: d.status === "EXCUSED",
      isHoliday: isPendingHoliday(d),
      id: d.id,
      date: formatDate(d.date),
      time_in: d.time_in,
      time_out: d.time_out,
      total_hours: d.total_hours,
      remarks: d.remarks,
      attachment_url: d.attachment_url,
      approvalStatus: d.approval_status,
      // Complete = afternoon out punched AND morning closed or never started
      isComplete: !!d.pm_time_out && (!!d.time_out || !d.time_in),
      pm_time_in: d.pm_time_in,
      pm_time_out: d.pm_time_out,
      studentName: `${s?.first_name ?? ""} ${s?.last_name ?? ""}`.trim() || "Unknown",
    };
  });

  const { data: reviewed, error: reviewedError } = await supabaseAdmin.from("dtr_records")
    .select("id, date, updated_at, status, total_hours, time_in, time_out, pm_time_in, pm_time_out, attendance_adjustments, student:students(first_name, last_name)")
    .in("student_id", studentIds).eq("approval_status", "SUPERVISOR_APPROVED")
    .or("status.eq.EXCUSED,attendance_adjustments.neq.[]").order("date", { ascending: false }).limit(100);

  return (
    <div className="space-y-8 lg:space-y-10">
      <PageHeader
        title="DTR Approval"
        description="Review student DTRs and verify system-generated missing attendance."
      />

      <HolidayCalendarSection />

      {dtrError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p className="font-medium">Could not load DTR submissions.</p>
          <p className="mt-1">{dtrError.message}</p>
          <p className="mt-1 text-xs">
            If this mentions a missing column, run supabase-workflow-migration.sql in the Supabase SQL Editor.
          </p>
        </div>
      )}

      {dtrError ? null : dtrList.length === 0 ? (
        <div className="rounded-xl border border-dashed p-12 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-green-500" />
          <h3 className="mt-3 text-lg font-medium">All Caught Up!</h3>
          <p className="mt-1 text-sm text-muted-foreground">No pending DTR records to approve.</p>
        </div>
      ) : (
        <DtrReviewList key={initialFilter ?? "default"} dtrs={dtrList} initialFilter={initialFilter} />
      )}
      <section className="overflow-hidden rounded-xl border bg-card">
        <div data-slot="section-header" className="space-y-1 border-b px-5 py-4">
        <h2 className="text-lg font-semibold">Attendance Adjustments</h2>
        <p className="text-sm text-muted-foreground">Finish verifying earlier Unable to Check In records, or view recent adjustment history. Incomplete records remain hidden from Admin. Up to 100 recent records.</p>
        </div>
        <div className="space-y-4 p-5 sm:p-6">
        {reviewedError && <p role="alert" className="text-sm text-destructive">Could not load adjustment records. Refresh and try again.</p>}
        {!reviewedError && !reviewed?.length && <p className="text-sm text-muted-foreground">No earlier Unable to Check In records or adjustments yet.</p>}
        {(reviewed ?? []).map((record) => {
          const student = Array.isArray(record.student) ? record.student[0] : record.student;
          const studentName = `${student?.first_name ?? ""} ${student?.last_name ?? ""}`.trim();
          return <div key={record.id} className="rounded-lg border bg-background/40 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold">{studentName}</p><p className="text-sm text-muted-foreground">{formatDate(record.date)} · {record.attendance_adjustments.length ? "Verified attendance" : "Unable to Check In — awaiting working-time verification"} · {(record.total_hours ?? 0).toFixed(2)} hrs</p></div>
              {record.status === "EXCUSED" && !record.total_hours && <AdjustAttendanceButton record={{ ...record, rawDate: record.date, version: record.updated_at ?? "", studentName }} />}
            </div><AdjustmentHistory entries={record.attendance_adjustments} />
          </div>;
        })}
        </div>
      </section>
    </div>
  );
}
