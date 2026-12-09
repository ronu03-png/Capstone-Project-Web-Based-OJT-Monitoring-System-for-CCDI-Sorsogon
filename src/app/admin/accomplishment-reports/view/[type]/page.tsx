import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, GraduationCap } from "lucide-react";

import { getAdminOfficialReports } from "@/services/weekly-reports";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function OfficialReportsListPage({ params, searchParams }: {
  params: Promise<{ type: string }>;
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  const { type } = await params;
  if (type !== "official" && type !== "students") notFound();

  const sp = await searchParams;
  const companyFilter = typeof sp.company === "string" ? sp.company : "";
  const reports = (await getAdminOfficialReports()).filter((report) => {
    const student = Array.isArray(report.student) ? report.student[0] : report.student;
    const company = student?.company_id ?? (student?.company_name ? `name:${student.company_name}` : "unassigned");
    return !companyFilter || company === companyFilter;
  });
  const backHref = `/admin/accomplishment-reports${companyFilter ? `?company=${encodeURIComponent(companyFilter)}` : ""}`;
  const students = new Map<string, {
    id: string; name: string; studentNumber: string; course: string | null; company: string | null; reportCount: number;
  }>();
  for (const report of reports) {
    const student = Array.isArray(report.student) ? report.student[0] : report.student;
    const existing = students.get(report.student_id);
    if (existing) {
      existing.reportCount++;
    } else {
      students.set(report.student_id, {
        id: report.student_id,
        name: student ? `${student.last_name}, ${student.first_name}` : "Student unavailable",
        studentNumber: student?.student_id ?? "-",
        course: student?.course ?? null,
        company: student?.company_name ?? null,
        reportCount: 1,
      });
    }
  }
  const studentList = [...students.values()].sort((a, b) => a.name.localeCompare(b.name));
  const official = type === "official";
  const count = official ? reports.length : studentList.length;
  const courseGroups = new Map<string, { students: typeof studentList; reports: typeof reports }>();
  for (const student of studentList) {
    const course = student.course?.trim() || "Course not specified";
    const group = courseGroups.get(course) ?? { students: [], reports: [] };
    group.students.push(student);
    courseGroups.set(course, group);
  }
  for (const report of reports) {
    const course = students.get(report.student_id)?.course?.trim() || "Course not specified";
    courseGroups.get(course)!.reports.push(report);
  }
  const sortedGroups = [...courseGroups.entries()].sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="space-y-6">
      <PageHeader
        title={official ? "Official Reports" : "Students with Reports"}
        description={official ? "Official OJT reports grouped by course." : "Students with official OJT reports, grouped by course."}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={backHref}><ArrowLeft className="mr-2 h-4 w-4" />Back to reports</Link>
          </Button>
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        {official && <div className="rounded-lg bg-muted px-4 py-2 text-sm"><span className="font-medium">{reports.length}</span> report{reports.length === 1 ? "" : "s"}</div>}
        <div className="rounded-lg bg-muted px-4 py-2 text-sm"><span className="font-medium">{studentList.length}</span> student{studentList.length === 1 ? "" : "s"}</div>
        <div className="rounded-lg bg-muted px-4 py-2 text-sm"><span className="font-medium">{sortedGroups.length}</span> course{sortedGroups.length === 1 ? "" : "s"}</div>
      </div>
      {sortedGroups.map(([course, group]) => (
      <Card key={course} className="overflow-hidden">
        <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-3">
          <GraduationCap className="size-5 text-blue-600" aria-hidden="true" />
          <h2 className="text-base font-semibold">{course}</h2>
          <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs font-medium">{official ? group.reports.length : group.students.length} {official ? group.reports.length === 1 ? "report" : "reports" : group.students.length === 1 ? "student" : "students"}</span>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>Company</TableHead>
              <TableHead>Official Reports</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {group.students.map((student) => (
              <TableRow key={student.id}>
                <TableCell>
                  <p className="font-semibold">{student.name}</p>
                  <p className="text-xs text-muted-foreground">{student.studentNumber}</p>
                </TableCell>
                <TableCell className="max-w-sm whitespace-normal">{student.company ?? ""}</TableCell>
                <TableCell><span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{student.reportCount}</span></TableCell>
                <TableCell className="text-right">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/admin/accomplishment-reports/student/${student.id}?from=${type}${companyFilter ? `&company=${encodeURIComponent(companyFilter)}` : ""}`} aria-label={`View reports for ${student.name}`}>View reports</Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      ))}
      {count === 0 && (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          {official ? "No official reports available yet." : "No students with official reports yet."}
        </Card>
      )}
    </div>
  );
}
