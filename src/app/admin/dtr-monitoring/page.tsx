import { OFFICIAL_DTR_FILTER } from "@/lib/attendance";
import { HolidayCalendarSection } from "@/components/attendance/holiday-calendar-section";
import { withVerifiedCompletedHours } from "@/services/ojt-hours";
import { hasAttendancePunches } from "@/lib/attendance";
import Link from "next/link";
import { Clock, Users, TrendingUp } from "lucide-react";

import { supabaseAdmin } from "@/lib/db/supabase";
import { formatHours } from "@/lib/format";

import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Progress } from "@/components/ui/progress";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function AdminDtrMonitoringPage() {
  const [{ data: students, error: studentError }, { data: allDtr, error: dtrError }] = await Promise.all([
    supabaseAdmin.from("students").select("*").eq("archived", false).order("last_name", { ascending: true }),
    supabaseAdmin.from("dtr_records").select("student_id, status, approval_status, time_in, time_out, pm_time_in, pm_time_out")
      .in("approval_status", ["SUPERVISOR_APPROVED", "ADMIN_APPROVED"]).or(OFFICIAL_DTR_FILTER),
  ]);

  if (studentError || dtrError) throw new Error("Could not load attendance statistics. Please try again.");

  const studentList = await withVerifiedCompletedHours(students ?? []);
  const studentIds = new Set(studentList.map((s) => s.id));
  const dtrList = (allDtr ?? []).filter((d) => studentIds.has(d.student_id));

  const totalRecords = dtrList.filter(hasAttendancePunches).length;
  const lateCount = dtrList.filter((d) => d.status === "LATE").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="DTR Monitoring"
        description="Official attendance records verified by supervisors and approved OJT hours."
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Link href="/admin/dtr-monitoring/view/total" className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          <StatCard label="Total Students" value={studentList.length} icon={Users} className="h-full transition group-hover:border-primary/40 group-hover:shadow-md [&_p:first-child]:whitespace-normal" />
        </Link>
        <Link href="/admin/dtr-monitoring/view/entries" className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          <StatCard label="Approved DTR Entries" value={totalRecords} icon={Clock} className="h-full transition group-hover:border-primary/40 group-hover:shadow-md [&_p:first-child]:whitespace-normal" />
        </Link>
        <Link href="/admin/dtr-monitoring/view/late" className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          <StatCard label="Verified Late Entries" value={lateCount} icon={TrendingUp} tone="danger" className="h-full transition group-hover:border-primary/40 group-hover:shadow-md [&_p:first-child]:whitespace-normal" />
        </Link>
      </div>

      <HolidayCalendarSection />

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b px-5 py-4">
          <h2 className="font-semibold">Student attendance</h2>
          <span className="text-xs text-muted-foreground">{studentList.length} student{studentList.length === 1 ? "" : "s"}</span>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Student</TableHead>
              <TableHead>Course</TableHead>
              <TableHead>Company</TableHead>
              <TableHead className="min-w-[200px]">Approved Hours</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="pr-5 text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {studentList.map((student) => {
              const progress = student.required_hours > 0
                ? Math.min(100, Math.max(0, student.completed_hours / student.required_hours * 100))
                : 0;
              return (
                <TableRow key={student.id}>
                  <TableCell className="py-4 pl-5">
                    <p className="font-semibold">{student.last_name}, {student.first_name}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{student.student_id}</p>
                  </TableCell>
                  <TableCell>{student.course}</TableCell>
                  <TableCell className="max-w-[320px] min-w-[180px] whitespace-normal text-muted-foreground">
                    {student.company_name ?? "Not assigned"}
                  </TableCell>
                  <TableCell>
                    <div className="max-w-[210px] space-y-2">
                      <p className="text-sm tabular-nums">
                        <span className="font-medium">{formatHours(student.completed_hours)}</span>
                        <span className="text-xs text-muted-foreground"> / {formatHours(student.required_hours)}</span>
                      </p>
                      <Progress value={progress} className="h-1.5" aria-label={`OJT hours completed for ${student.first_name} ${student.last_name}`} />
                    </div>
                  </TableCell>
                  <TableCell><StatusBadge status={student.status} /></TableCell>
                  <TableCell className="pr-5 text-right">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/admin/students/${student.id}`} aria-label={`View details for ${student.first_name} ${student.last_name}`}>View Details</Link>
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
            {studentList.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-12 text-center text-muted-foreground">No students found.</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
