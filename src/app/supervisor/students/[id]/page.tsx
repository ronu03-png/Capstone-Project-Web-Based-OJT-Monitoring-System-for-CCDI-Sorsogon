import { readStudentGmail } from "@/lib/student-gmail";
import { AttendanceMonth } from "./attendance-month";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, UserRound } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/dal";
import { supabaseAdmin } from "@/lib/db/supabase";
import { getApprovedHoursRecords } from "@/services/ojt-hours";
import { approvedDtrHours } from "@/lib/ojt-hours";
import { isOfficialDtr, isUnverifiedAbsence } from "@/lib/attendance";
import { formatDate, formatHours } from "@/lib/format";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AdjustmentHistory } from "@/components/attendance/adjustment-history";

function punch(value: string | null) {
  return value ? new Date(value).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" }) : "-";
}
function scheduleTime(value: string | null) {
  return value ? punch(`2000-01-01T${value}+08:00`) : "-";
}

export default async function SupervisorStudentProfile({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (user.role !== "SUPERVISOR") redirect("/unauthorized");
  const { id } = await params;
  // Authorize before loading contact information, attendance, or reports.
  const { data: student, error } = await supabaseAdmin.from("students")
    .select("id, student_id, first_name, last_name, course, year_level, section, contact_number, gmail_address_encrypted, company_name, designation, start_date, expected_end_date, actual_end_date, schedule_time_in, schedule_break_start, schedule_break_end, schedule_time_out, required_hours, status, account:users!students_user_id_fkey(email)")
    .eq("id", id).eq("supervisor_id", user.id).maybeSingle();
  if (error) throw new Error("Could not load student profile.");
  if (!student) notFound();

  const [approved, attendance, weekly] = await Promise.all([
    getApprovedHoursRecords([student.id]),
    supabaseAdmin.from("dtr_records")
      .select("id, date, time_in, time_out, pm_time_in, pm_time_out, total_hours, status, approval_status, attendance_adjustments")
      .eq("student_id", student.id).order("date", { ascending: false }).limit(100),
    supabaseAdmin.from("weekly_reports")
      .select("id, week_number, week_start_date, week_end_date, total_hours, status, activities:weekly_report_activities(id, date, activity, hours_spent)")
      .eq("student_id", student.id).neq("status", "DRAFT").order("week_number", { ascending: false }).limit(100),
  ]);
  if (attendance.error || weekly.error) throw new Error("Could not load student attendance or reports.");
  const attendanceMonths = new Map<string, NonNullable<typeof attendance.data>>();
  for (const record of attendance.data ?? []) {
    const month = record.date.slice(0, 7);
    const records = attendanceMonths.get(month) ?? [];
    records.push(record);
    attendanceMonths.set(month, records);
  }
  const months = [...attendanceMonths.entries()].sort(([a], [b]) => b.localeCompare(a));
  const hours = approvedDtrHours(approved, student.id);
  const percentage = student.required_hours > 0 ? Math.min(100, Math.max(0, hours / student.required_hours * 100)) : 0;
  const fields = [
    ["Company", student.company_name], ["Designation", student.designation],
    ["Start Date", formatDate(student.start_date)], ["Expected End Date", formatDate(student.expected_end_date)],
    ["Actual End Date", student.status === "COMPLETED" ? formatDate(student.actual_end_date) : "-"],
    ["Morning Schedule", `${scheduleTime(student.schedule_time_in ?? "08:00")} - ${scheduleTime(student.schedule_break_start ?? "12:00")}`],
    ["Afternoon Schedule", `${scheduleTime(student.schedule_break_end ?? "13:00")} - ${scheduleTime(student.schedule_time_out ?? "17:00")}`],
    ["Contact Number", student.contact_number],
    ["Sign-in Email", student.account?.email],
    ["Gmail Address", await readStudentGmail(student.gmail_address_encrypted, student.id)],
  ];
  return <div className="space-y-8">
    <PageHeader title="Student Profile" description="Student details, deployment, and OJT records." actions={<Button asChild variant="outline" size="sm"><Link href="/supervisor/students"><ArrowLeft aria-hidden="true" />Back to My Students</Link></Button>} />
    <Card className="gap-0 overflow-hidden">
      <div className="flex flex-wrap items-center gap-4 border-b px-6 py-5">
        <div className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary"><UserRound className="size-7" aria-hidden="true" /></div>
        <div className="min-w-0 flex-1"><h2 className="text-xl font-semibold">{student.first_name} {student.last_name}</h2><p className="mt-1 text-sm text-muted-foreground">{student.student_id} &bull; {student.course} - Year {student.year_level}{student.section ? ` / ${student.section}` : ""}</p></div>
        <StatusBadge status={student.status} />
      </div>
      <div className="space-y-3 p-6"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Verified OJT Progress</h3><span className="text-sm font-semibold">{formatHours(hours)} / {formatHours(student.required_hours)}</span></div><Progress value={percentage} aria-label="Verified OJT progress" /><p className="text-xs text-muted-foreground">{percentage.toFixed(1)}% complete &bull; {formatHours(Math.max(0, student.required_hours - hours))} remaining. Only verified attendance contributes to completed hours.</p></div>
    </Card>
    <Card className="gap-0 overflow-hidden"><div className="border-b px-6 py-4"><h2 className="font-semibold">Deployment and Contact Information</h2></div><dl className="grid gap-5 p-6 sm:grid-cols-2 lg:grid-cols-3">{fields.map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 wrap-anywhere text-sm font-medium">{value || "-"}</dd></div>)}</dl></Card>
    <Tabs defaultValue="attendance" className="space-y-4">
      <TabsList><TabsTrigger value="attendance">Attendance</TabsTrigger><TabsTrigger value="weekly">Weekly Reports</TabsTrigger></TabsList>
      <TabsContent value="attendance"><Card className="gap-0 overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b px-6 py-4"><div><h2 className="font-semibold">Attendance History</h2><p className="mt-1 text-xs text-muted-foreground">Up to 100 recent records, grouped by month. Open a month to view its attendance.</p></div><Button asChild variant="outline" size="sm"><Link href="/supervisor/dtr-approval">Open DTR Approval</Link></Button></div>
        <div className="space-y-4 p-4 sm:p-6">
          {months.map(([month, records], index) => (
            <AttendanceMonth key={month} initiallyOpen={index === 0} count={records.length}
              label={new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}>
        <Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Morning (In - Out)</TableHead><TableHead>Afternoon (In - Out)</TableHead><TableHead>Recorded Hours</TableHead><TableHead>Review Status</TableHead></TableRow></TableHeader><TableBody>
          {records.map(record => <TableRow key={record.id}><TableCell>{formatDate(record.date)}</TableCell><TableCell>{punch(record.time_in)} - {punch(record.time_out)}</TableCell><TableCell>{punch(record.pm_time_in)} - {punch(record.pm_time_out)}</TableCell><TableCell>{formatHours(record.total_hours)}</TableCell><TableCell className="min-w-52 whitespace-normal">{record.status === "EXCUSED" && !isOfficialDtr(record) ? <span className="text-xs text-status-warning">Awaiting Working-Time Verification</span> : isUnverifiedAbsence(record) ? <span className="text-xs text-status-warning">Unverified Absence</span> : <div className="flex flex-wrap gap-1"><StatusBadge status={record.approval_status} /><StatusBadge status={record.status} /></div>}<AdjustmentHistory entries={record.attendance_adjustments} /></TableCell></TableRow>)}

        </TableBody></Table>
            </AttendanceMonth>
          ))}
          {!months.length && <p className="py-8 text-center text-sm text-muted-foreground">No attendance records yet.</p>}
        </div>
      </Card></TabsContent>
      <TabsContent value="weekly"><Card className="gap-0 overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b px-6 py-4"><div><h2 className="font-semibold">Submitted Weekly Reports</h2><p className="mt-1 text-xs text-muted-foreground">Up to 100 recent submissions. Expand a report to view its activities.</p></div><Button asChild variant="outline" size="sm"><Link href="/supervisor/weekly-reports">Open Weekly Report Review</Link></Button></div><div className="space-y-4 p-6">
        {(weekly.data ?? []).map(report => <details key={report.id} className="rounded-lg border"><summary className="cursor-pointer px-4 py-3"><span className="font-semibold">Week {report.week_number}</span><span className="ml-3 text-sm text-muted-foreground">{formatDate(report.week_start_date)} - {formatDate(report.week_end_date)}</span><span className="ml-3 inline-flex"><StatusBadge status={report.status} /></span><p className="mt-1 text-xs text-muted-foreground">Reported: {formatHours(report.total_hours)} &bull; Verified DTR: {formatHours(approvedDtrHours(approved, student.id, report.week_start_date, report.week_end_date))}</p></summary><div className="border-t"><Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Activity</TableHead><TableHead>Reported Hours</TableHead></TableRow></TableHeader><TableBody>{[...(report.activities ?? [])].sort((a, b) => a.date.localeCompare(b.date)).map(activity => <TableRow key={activity.id}><TableCell>{formatDate(activity.date)}</TableCell><TableCell className="whitespace-normal">{activity.activity}</TableCell><TableCell>{formatHours(activity.hours_spent ?? 0)}</TableCell></TableRow>)}{!report.activities?.length && <TableRow><TableCell colSpan={3} className="py-6 text-center text-muted-foreground">No activities attached.</TableCell></TableRow>}</TableBody></Table></div></details>)}
        {!weekly.data?.length && <p className="py-6 text-center text-sm text-muted-foreground">No submitted weekly reports yet.</p>}
      </div></Card></TabsContent>
    </Tabs>
  </div>;
}
