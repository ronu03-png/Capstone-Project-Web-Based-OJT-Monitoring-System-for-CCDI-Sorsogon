import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { withVerifiedCompletedHours } from "@/services/ojt-hours";
import { formatHours } from "@/lib/format";
import { isPendingDtr, isUnverifiedAbsence } from "@/lib/attendance";
import { supabaseAdmin } from "@/lib/db/supabase";
import { verifySession } from "@/lib/auth/dal";
import { DashboardHeader } from "@/components/shared/dashboard-header";
import { StatCard } from "@/components/shared/stat-card";
import { Users, Clock, FileText, CheckCircle2, ChartNoAxesColumnIncreasing, ClipboardCheck, ChevronRight, UserRound, Building2, Target } from "lucide-react";

export default async function SupervisorDashboardPage() {
  const session = await verifySession();

  const { data: myStudents } = await supabaseAdmin
    .from("students")
    .select("*")
    .eq("supervisor_id", session.userId);

  const studentIds = (myStudents ?? []).map((s) => s.id);

  const [{ data: pendingDtr }, { data: pendingReports }] = await Promise.all([
    supabaseAdmin.from("dtr_records").select("*").in("student_id", studentIds).in("approval_status", ["PENDING", "RESUBMITTED"]),
    supabaseAdmin.from("weekly_reports").select("*").in("student_id", studentIds).in("status", ["SUBMITTED", "RESUBMITTED"]).limit(50),
  ]);

  const students = await withVerifiedCompletedHours(myStudents ?? []);

  const pendingCount = (pendingDtr ?? []).filter(isPendingDtr).length;
  const absenceCount = (pendingDtr ?? []).filter(isUnverifiedAbsence).length;
  const reportCount = (pendingReports ?? []).length;
  const checklist = [
    { label: "Attendance records to verify", count: absenceCount, icon: Clock, href: "/supervisor/dtr-approval?filter=absence" },
    { label: "Pending DTR submissions", count: pendingCount, icon: ClipboardCheck, href: "/supervisor/dtr-approval?filter=submission" },
    { label: "Pending weekly reports", count: reportCount, icon: FileText, href: "/supervisor/weekly-reports" },
  ];

  return (
    <div className="space-y-8">
      <DashboardHeader
        title="Supervisor Dashboard"
        description="Student OJT progress and items for your review."
        actionLabel="View My Students"
        actionHref="/supervisor/students"
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
        <Link href="/supervisor/students" className="block h-full rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"><StatCard label="My Students" value={students.length} icon={Users} /></Link>
        <Link href="/supervisor/dtr-approval?filter=submission" className="block h-full rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"><StatCard label="Pending DTR" value={pendingCount} icon={Clock} tone="warning" /></Link>
        <Link href="/supervisor/dtr-approval?filter=absence" className="block h-full rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"><StatCard label="Unverified Absences" value={absenceCount} icon={Clock} tone="warning" /></Link>
        <Link href="/supervisor/weekly-reports" className="block h-full rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"><StatCard label="Pending Reports" value={reportCount} icon={FileText} tone="warning" /></Link>
        <Link href="/supervisor/students?status=COMPLETED" className="block h-full rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"><StatCard label="Completed OJT" value={students.filter((s) => s.status === "COMPLETED").length} icon={CheckCircle2} tone="success" /></Link>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,1fr)]">
        <Card className="min-w-0 gap-0 overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b px-5 py-4 sm:px-6">
            <h2 className="flex items-center gap-2 text-base font-semibold"><ChartNoAxesColumnIncreasing className="size-4 text-primary" aria-hidden="true" />Student Progress</h2>
            <span className="text-xs text-muted-foreground">{students.length} {students.length === 1 ? "student" : "students"}</span>
          </div>
          <div className="divide-y">
            {students.map((student) => {
              const percent = student.required_hours > 0 ? Math.min(100, Math.max(0, student.completed_hours / student.required_hours * 100)) : 0;
              return <div key={student.id} className="grid gap-5 p-5 sm:p-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <div className="flex min-w-0 gap-3">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><UserRound className="size-5" aria-hidden="true" /></div>
                  <div className="min-w-0">
                    <Link href={`/supervisor/students/${student.id}`} className="text-sm font-semibold underline-offset-4 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring">{student.last_name}, {student.first_name}</Link>
                    <p className="mt-1 text-xs text-muted-foreground">{student.student_id} &bull; {student.course}</p>
                    <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground"><Building2 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{student.company_name ?? "No company assigned"}</p>
                  </div>
                </div>
                <div className="min-w-0 space-y-3 2xl:border-l 2xl:pl-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="font-medium">OJT Progress</span><span className="font-semibold tabular-nums">{percent.toFixed(1)}%</span></div>
                  <Progress value={percent} aria-label={`${student.first_name} ${student.last_name} verified OJT progress`} className="h-2" />
                  <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5"><Clock className="size-3.5" aria-hidden="true" />Completed: <span className="font-medium text-foreground">{formatHours(student.completed_hours)}</span></span>
                    <span className="flex items-center gap-1.5"><Target className="size-3.5" aria-hidden="true" />Required: <span className="font-medium text-foreground">{formatHours(student.required_hours)}</span></span>
                  </div>
                  <Button asChild size="sm" variant="outline" className="mt-1"><Link href={`/supervisor/students/${student.id}`}>View Profile<ChevronRight aria-hidden="true" /></Link></Button>
                </div>
              </div>;
            })}
            {!students.length && <div className="px-6 py-10 text-center"><Users className="mx-auto mb-3 size-8 text-muted-foreground" aria-hidden="true" /><p className="text-sm font-medium">No students assigned yet</p><p className="mt-1 text-xs text-muted-foreground">Assigned students and their verified progress will appear here.</p></div>}
          </div>
          <p className="border-t px-5 py-3 text-xs text-muted-foreground sm:px-6">Progress is based on verified attendance hours.</p>
        </Card>
        <Card className="gap-0 overflow-hidden">
          <div className="border-b px-5 py-4 sm:px-6"><h2 className="flex items-center gap-2 text-base font-semibold"><ClipboardCheck className="size-4 text-primary" aria-hidden="true" />Review Checklist</h2></div>
          <div className="divide-y">
            {checklist.map(({ label, count, icon: Icon, href }) => <Link key={label} href={href} className="flex items-center gap-3 px-5 py-5 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring sm:px-6">
              <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" /><span className="flex-1 text-sm font-medium">{label}</span>
              <span className={`min-w-8 rounded-full px-2 py-1 text-center text-xs font-semibold tabular-nums ${count ? "bg-status-warning-bg text-status-warning" : "bg-muted text-muted-foreground"}`}>{count}</span><ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>)}
          </div>
          <p className="border-t px-5 py-3 text-xs leading-relaxed text-muted-foreground sm:px-6">Open an item to review records for your assigned students.</p>
        </Card>
      </div>
    </div>
  );
}
