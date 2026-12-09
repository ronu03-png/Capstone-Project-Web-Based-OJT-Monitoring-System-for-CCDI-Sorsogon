import { OFFICIAL_DTR_FILTER } from "@/lib/attendance";
import { withVerifiedCompletedHours } from "@/services/ojt-hours";
import { hasAttendancePunches } from "@/lib/attendance";
import { approvedDtrHours } from "@/lib/ojt-hours";
import Link from "next/link";
import { ArrowLeft, Clock, TrendingUp, Calendar, GraduationCap } from "lucide-react";
import { notFound } from "next/navigation";

import { supabaseAdmin } from "@/lib/db/supabase";
import { formatHours } from "@/lib/format";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

const TYPE_CONFIG: Record<string, { title: string; description: string }> = {
  total: { title: "All Students", description: "Student OJT progress from approved attendance, grouped by course." },
  entries: { title: "Approved DTR Entries", description: "Supervisor-verified attendance entries and approved hours, grouped by course." },
  late: { title: "Verified Late Entries", description: "Supervisor-verified late attendance, grouped by student." },
};

interface DtrRecord {
  id: string;
  student_id: string;
  date: string;
  time_in: string | null;
  time_out: string | null;
  pm_time_in: string | null;
  pm_time_out: string | null;
  break_minutes: number;
  total_hours: number;
  status: string;
  approval_status: string;
  remarks: string | null;
}

interface Student {
  id: string;
  student_id: string;
  first_name: string;
  last_name: string;
  course: string;
  year_level: number;
  section: string | null;
  company_name: string | null;
  supervisor_name: string | null;
  completed_hours: number;
  required_hours: number;
  status: string;
}

function formatDate(date: string | null) {
  if (!date) return "—";
  return new Date(date).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

function formatTime(timeStr: string | null) {
  if (!timeStr) return "—";
  const date = new Date(timeStr);
  if (isNaN(date.getTime())) return timeStr;
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
}

export default async function DtrGroupedViewPage({
  params,
}: {
  params: Promise<{ type: string }>;
}) {
  const { type } = await params;
  const config = TYPE_CONFIG[type];
  if (!config) notFound();

  // Admin attendance lists contain only supervisor-verified official records.
  const [{ data: studentsData, error: studentError }, { data: dtrData, error: dtrError }] = await Promise.all([
    supabaseAdmin.from("students").select("*").eq("archived", false).order("last_name", { ascending: true }),
    supabaseAdmin.from("dtr_records").select("*").in("approval_status", ["SUPERVISOR_APPROVED", "ADMIN_APPROVED"]).or(OFFICIAL_DTR_FILTER).order("date", { ascending: false }),
  ]);

  if (studentError || dtrError) throw new Error("Could not load attendance records. Please try again.");

  const students = await withVerifiedCompletedHours((studentsData ?? []) as unknown as Student[]);
  const studentIds = new Set(students.map((s) => s.id));
  const allDtr = ((dtrData ?? []) as unknown as DtrRecord[]).filter((d) => studentIds.has(d.student_id));

  // Build student lookup map
  const studentMap = new Map<string, Student>();
  students.forEach((s) => studentMap.set(s.id, s));

  if (type === "total") {
    // Group by course
    const groups = new Map<string, Student[]>();
    students.forEach((s) => {
      const existing = groups.get(s.course) ?? [];
      existing.push(s);
      groups.set(s.course, existing);
    });
    const sortedKeys = Array.from(groups.keys()).sort();

    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="sm">
            <Link href="/admin/dtr-monitoring"><ArrowLeft className="mr-1 h-4 w-4" /> Back</Link>
          </Button>
        </div>
        <PageHeader title={config.title} description={config.description} />
        <div className="flex items-center gap-4">
          <div className="rounded-lg bg-muted px-4 py-2 text-sm">
            <span className="font-medium">{students.length}</span> student{students.length !== 1 ? "s" : ""}
          </div>
          <div className="rounded-lg bg-muted px-4 py-2 text-sm">
            <span className="font-medium">{sortedKeys.length}</span> course{sortedKeys.length !== 1 ? "s" : ""}
          </div>
        </div>
        {sortedKeys.map((course) => {
          const groupStudents = groups.get(course) ?? [];
          return (
            <Card key={course} className="overflow-hidden">
              <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-3">
                <GraduationCap className="h-5 w-5 text-blue-600" />
                <h3 className="text-base font-semibold">{course}</h3>
                <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs font-medium">{groupStudents.length}</span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Company / Supervisor</TableHead>
                    <TableHead>Progress</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {groupStudents.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell>
                        <Link href={`/admin/students/${s.id}`} className="group">
                          <p className="text-sm font-semibold group-hover:underline">{s.last_name}, {s.first_name}</p>
                          <p className="text-xs text-muted-foreground">{s.student_id} &bull; Year {s.year_level}{s.section ? ` - ${s.section}` : ""}</p>
                        </Link>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm">{s.company_name ?? "Not deployed"}</p>
                        <p className="text-xs text-muted-foreground">{s.supervisor_name ?? "No supervisor"}</p>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm font-medium">{formatHours(s.completed_hours)} / {formatHours(s.required_hours)}</p>
                      </TableCell>
                      <TableCell><StatusBadge status={s.status} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          );
        })}
      </div>
    );
  }

  if (type === "entries") {
    // Count approved student-recorded entries separately from generated attendance.
    const studentDtrStats = students.map((s) => {
      const studentDtr = allDtr.filter((d) => d.student_id === s.id && hasAttendancePunches(d));
      const entryCount = studentDtr.length;
      const totalHours = approvedDtrHours(studentDtr, s.id);
      return { student: s, entryCount, totalHours };
    }).filter((x) => x.entryCount > 0);

    // Group by course
    const groups = new Map<string, typeof studentDtrStats>();
    studentDtrStats.forEach((x) => {
      const existing = groups.get(x.student.course) ?? [];
      existing.push(x);
      groups.set(x.student.course, existing);
    });
    const sortedKeys = Array.from(groups.keys()).sort();

    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="sm">
            <Link href="/admin/dtr-monitoring"><ArrowLeft className="mr-1 h-4 w-4" /> Back</Link>
          </Button>
        </div>
        <PageHeader title={config.title} description={config.description} />
        <div className="flex items-center gap-4">
          <div className="rounded-lg bg-muted px-4 py-2 text-sm">
            <span className="font-medium">{studentDtrStats.length}</span> student{studentDtrStats.length !== 1 ? "s" : ""} with entries
          </div>
          <div className="rounded-lg bg-muted px-4 py-2 text-sm">
            <span className="font-medium">{allDtr.filter(hasAttendancePunches).length}</span> total entries
          </div>
        </div>
        {sortedKeys.map((course) => {
          const group = groups.get(course) ?? [];
          return (
            <Card key={course} className="overflow-hidden">
              <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-3">
                <GraduationCap className="h-5 w-5 text-blue-600" />
                <h3 className="text-base font-semibold">{course}</h3>
                <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs font-medium">{group.length}</span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Company / Supervisor</TableHead>
                    <TableHead>DTR Entries</TableHead>
                    <TableHead>Approved DTR Hours</TableHead>
                    <TableHead>Overall Progress</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {group.map(({ student: s, entryCount, totalHours }) => (
                    <TableRow key={s.id}>
                      <TableCell>
                        <Link href={`/admin/students/${s.id}`} className="group">
                          <p className="text-sm font-semibold group-hover:underline">{s.last_name}, {s.first_name}</p>
                          <p className="text-xs text-muted-foreground">{s.student_id}</p>
                        </Link>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm">{s.company_name ?? "Not deployed"}</p>
                        <p className="text-xs text-muted-foreground">{s.supervisor_name ?? "No supervisor"}</p>
                      </TableCell>
                      <TableCell>
                        <p className="text-lg font-semibold">{entryCount}</p>
                        <p className="text-xs text-muted-foreground">submitted</p>
                      </TableCell>
                      <TableCell>
                        <p className="text-lg font-semibold">{formatHours(totalHours)}</p>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm font-medium">{formatHours(s.completed_hours)} / {formatHours(s.required_hours)}</p>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          );
        })}
        {studentDtrStats.length === 0 && (
          <Card className="p-8 text-center">
            <Clock className="mx-auto h-10 w-10 text-muted-foreground" />
            <h3 className="mt-3 text-lg font-medium">No DTR entries found</h3>
            <p className="mt-1 text-sm text-muted-foreground">No student-recorded DTR entries yet.</p>
          </Card>
        )}
      </div>
    );
  }

  if (type === "late") {
    // Late DTR entries grouped by student
    const lateDtr = allDtr.filter((d) => d.status === "LATE");

    const groups = new Map<string, { dtr: DtrRecord; student: Student | undefined }[]>();
    lateDtr.forEach((d) => {
      const s = studentMap.get(d.student_id);
      const key = s ? `${s.last_name}, ${s.first_name}` : "Unknown";
      const existing = groups.get(key) ?? [];
      existing.push({ dtr: d, student: s });
      groups.set(key, existing);
    });
    const sortedKeys = Array.from(groups.keys()).sort();

    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="sm">
            <Link href="/admin/dtr-monitoring"><ArrowLeft className="mr-1 h-4 w-4" /> Back</Link>
          </Button>
        </div>
        <PageHeader title={config.title} description={config.description} />
        <div className="flex items-center gap-4">
          <div className="rounded-lg bg-muted px-4 py-2 text-sm">
            <span className="font-medium">{lateDtr.length}</span> late entr{lateDtr.length !== 1 ? "ies" : "y"}
          </div>
          <div className="rounded-lg bg-muted px-4 py-2 text-sm">
            <span className="font-medium">{sortedKeys.length}</span> student{sortedKeys.length !== 1 ? "s" : ""}
          </div>
        </div>
        {sortedKeys.map((studentName) => {
          const group = groups.get(studentName) ?? [];
          const s = group[0]?.student;
          return (
            <Card key={studentName} className="overflow-hidden">
              <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-3">
                <TrendingUp className="h-5 w-5 text-red-600" />
                <h3 className="text-base font-semibold">{studentName}</h3>
                {s && (
                  <span className="text-xs text-muted-foreground">
                    {s.student_id} &bull; {s.course} &bull; {s.company_name ?? "No company"}
                  </span>
                )}
                <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs font-medium">{group.length}</span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Morning</TableHead>
                    <TableHead>Afternoon</TableHead>
                    <TableHead>Hours</TableHead>
                    <TableHead>Remarks</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {group.map(({ dtr }) => (
                    <TableRow key={dtr.id}>
                      <TableCell>
                        <div className="flex items-center gap-1 text-sm">
                          <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                          {formatDate(dtr.date)}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatTime(dtr.time_in)} - {formatTime(dtr.time_out)}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatTime(dtr.pm_time_in)} - {formatTime(dtr.pm_time_out)}
                      </TableCell>
                      <TableCell className="text-sm font-medium">{formatHours(dtr.total_hours ?? 0)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{dtr.remarks ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          );
        })}
        {lateDtr.length === 0 && (
          <Card className="p-8 text-center">
            <TrendingUp className="mx-auto h-10 w-10 text-muted-foreground" />
            <h3 className="mt-3 text-lg font-medium">No late entries</h3>
            <p className="mt-1 text-sm text-muted-foreground">No supervisor-verified late attendance is available.</p>
          </Card>
        )}
      </div>
    );
  }

  notFound();
}
