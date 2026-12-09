import Link from "next/link";
import { ArrowLeft, GraduationCap, Building2, Users, TrendingUp, AlertCircle } from "lucide-react";
import { notFound } from "next/navigation";

import { getAdminStudentList } from "@/services/admin";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Progress } from "@/components/ui/progress";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

export const dynamic = "force-dynamic";

const TYPE_CONFIG: Record<string, { title: string; description: string; filter?: string; filterValue?: string; groupBy: "course" | "company" }> = {
  total: { title: "All Students", description: "All students grouped by course.", groupBy: "course" },
  deployed: { title: "Deployed Students", description: "Students assigned to companies, grouped by company.", groupBy: "company" },
  "not-deployed": { title: "Not Deployed Students", description: "Students without company assignment, grouped by course.", groupBy: "course" },
  ongoing: { title: "Ongoing Students", description: "Students currently on OJT, grouped by company.", groupBy: "company" },
  completed: { title: "Completed Students", description: "Students who finished OJT, grouped by course.", groupBy: "course" },
};

interface Student {
  id: string;
  studentId: string;
  firstName: string;
  lastName: string;
  course: string;
  yearLevel: number;
  section: string | null;
  companyId: string | null;
  companyName: string | null;
  supervisorId: string | null;
  supervisorName: string | null;
  requiredHours: number;
  completedHours: number;
  startDate: string | null;
  expectedEndDate: string | null;
  status: string;
}

function formatDate(date: string | null) {
  if (!date) return "—";
  return new Date(date).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

function formatHours(hours: number) {
  return `${hours} hrs`;
}

export default async function GroupedStudentsPage({
  params,
}: {
  params: Promise<{ type: string }>;
}) {
  const { type } = await params;
  const config = TYPE_CONFIG[type];
  if (!config) notFound();

  const { students } = await getAdminStudentList({ page: 1, pageSize: 1000 });

  // Filter based on type
  let filtered: Student[] = students;
  if (type === "deployed") filtered = students.filter((s) => s.companyId);
  else if (type === "not-deployed") filtered = students.filter((s) => !s.companyId);
  else if (type === "ongoing") filtered = students.filter((s) => s.status === "ONGOING");
  else if (type === "completed") filtered = students.filter((s) => s.status === "COMPLETED");

  // Group
  const groups = new Map<string, Student[]>();
  filtered.forEach((s) => {
    const key = config.groupBy === "course" ? s.course : (s.companyName ?? "No Company");
    const existing = groups.get(key) ?? [];
    existing.push(s);
    groups.set(key, existing);
  });

  // Sort keys alphabetically
  const sortedKeys = Array.from(groups.keys()).sort((a, b) => a.localeCompare(b));

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/admin/students"><ArrowLeft className="mr-1 h-4 w-4" /> Back</Link>
        </Button>
      </div>

      <PageHeader
        title={config.title}
        description={config.description}
      />

      <div className="flex items-center gap-4">
        <div className="rounded-lg bg-muted px-4 py-2 text-sm">
          <span className="font-medium">{filtered.length}</span> student{filtered.length !== 1 ? "s" : ""} found
        </div>
        {sortedKeys.length > 0 && (
          <div className="rounded-lg bg-muted px-4 py-2 text-sm">
            <span className="font-medium">{sortedKeys.length}</span> {config.groupBy === "course" ? "course" : "company"}{sortedKeys.length !== 1 ? "s" : ""}
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <Card className="p-8 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-muted-foreground" />
          <h3 className="mt-3 text-lg font-medium">No students found</h3>
          <p className="mt-1 text-sm text-muted-foreground">There are no students matching this category.</p>
        </Card>
      ) : (
        <div className="space-y-6">
          {sortedKeys.map((key) => {
            const groupStudents = groups.get(key) ?? [];
            return (
              <Card key={key} className="overflow-hidden">
                <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-3">
                  {config.groupBy === "course" ? (
                    <GraduationCap className="h-5 w-5 text-blue-600" />
                  ) : (
                    <Building2 className="h-5 w-5 text-emerald-600" />
                  )}
                  <h3 className="text-base font-semibold">{key}</h3>
                  <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                    {groupStudents.length}
                  </span>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead>Details</TableHead>
                      <TableHead>Company / Supervisor</TableHead>
                      <TableHead>Progress</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Dates</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {groupStudents.map((student) => {
                      const progressPct = student.requiredHours > 0
                        ? Math.min(100, (student.completedHours / student.requiredHours) * 100)
                        : 0;
                      return (
                        <TableRow key={student.id}>
                          <TableCell>
                            <Link href={`/admin/students/${student.id}`} className="group">
                              <p className="text-sm font-semibold text-foreground group-hover:underline">
                                {student.firstName} {student.lastName}
                              </p>
                              <p className="text-xs text-muted-foreground">{student.studentId}</p>
                            </Link>
                          </TableCell>
                          <TableCell>
                            <p className="text-sm text-foreground">{student.course}</p>
                            <p className="text-xs text-muted-foreground">
                              Year {student.yearLevel}{student.section ? ` - ${student.section}` : ""}
                            </p>
                          </TableCell>
                          <TableCell>
                            <p className="text-sm text-foreground">{student.companyName ?? "Not deployed"}</p>
                            <p className="text-xs text-muted-foreground">{student.supervisorName ?? "No supervisor"}</p>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              <Progress value={progressPct} className="h-2 w-24" />
                              <p className="text-xs text-muted-foreground">
                                {formatHours(student.completedHours)} / {formatHours(student.requiredHours)}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell><StatusBadge status={student.status} /></TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            <div>Start: {formatDate(student.startDate)}</div>
                            <div>End: {formatDate(student.expectedEndDate)}</div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
