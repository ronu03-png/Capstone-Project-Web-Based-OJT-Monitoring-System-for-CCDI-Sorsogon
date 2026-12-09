import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Building2, GraduationCap } from "lucide-react";
import { supabaseAdmin } from "@/lib/db/supabase";
import { getAdminOfficialReports } from "@/services/weekly-reports";
import { formatDate, formatHours } from "@/lib/format";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function StudentReportsPage({ params, searchParams }: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<{ from?: string | string[]; company?: string | string[] }>;
}) {
  const { studentId } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(studentId)) notFound();
  const sp = await searchParams;
  const source = sp.from === "students" ? "students" : "official";
  const companyFilter = typeof sp.company === "string" ? sp.company : "";
  const backHref = `/admin/accomplishment-reports/view/${source}${companyFilter ? `?company=${encodeURIComponent(companyFilter)}` : ""}`;
  const [{ data: student, error }, reportList] = await Promise.all([
    supabaseAdmin.from("students")
      .select("id, student_id, first_name, last_name, course, company_name, company:companies(name)")
      .eq("id", studentId).eq("archived", false).maybeSingle(),
    getAdminOfficialReports(studentId),
  ]);
  if (error) throw new Error("Could not load the student. Please try again.");
  if (!student) notFound();
  const company = Array.isArray(student.company) ? student.company[0] : student.company;
  const name = `${student.first_name} ${student.last_name}`;
  const reports = [...reportList].sort((a, b) => a.week_number - b.week_number || a.week_start_date.localeCompare(b.week_start_date) || a.id.localeCompare(b.id));

  return (
    <div className="space-y-6">
      <PageHeader title="Student Reports" description="Official accomplishment reports approved by the supervisor."
        actions={<Button asChild variant="outline" size="sm"><Link href={backHref}><ArrowLeft className="mr-1 size-4" aria-hidden="true" />Back to {source === "students" ? "students" : "official reports"}</Link></Button>} />

      <Card className="gap-3 border-l-[3px] border-l-primary p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">{name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{student.student_id}</p>
          </div>
          <span className="rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary">{reports.length} official report{reports.length === 1 ? "" : "s"}</span>
        </div>
        <dl className="grid gap-3 border-t pt-3 sm:grid-cols-2">
          <div className="flex items-start gap-2.5">
            <GraduationCap className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <div><dt className="text-xs text-muted-foreground">Course:</dt><dd className="mt-0.5 min-h-5 text-sm font-medium">{student.course ?? ""}</dd></div>
          </div>
          <div className="flex items-start gap-2.5">
            <Building2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <div><dt className="text-xs text-muted-foreground">Company:</dt><dd className="mt-0.5 min-h-5 text-sm font-medium">{company?.name ?? student.company_name ?? ""}</dd></div>
          </div>
        </dl>
      </Card>

      <Card className="gap-0 overflow-hidden">
        <div className="border-b bg-muted/30 px-4 py-3"><h2 className="text-sm font-semibold">Accomplishment Reports</h2></div>
        <Table>
          <TableHeader><TableRow>
            <TableHead>Week</TableHead><TableHead>Report Dates</TableHead><TableHead>Reported Hours</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {reports.map((report) => (
              <TableRow key={report.id}>
                <TableCell className="font-medium">Week {report.week_number}</TableCell>
                <TableCell>{formatDate(report.week_start_date)} - {formatDate(report.week_end_date)}</TableCell>
                <TableCell>{formatHours(report.total_hours ?? 0)}</TableCell>
                <TableCell><StatusBadge status={report.status} /></TableCell>
                <TableCell className="text-right"><Button asChild variant="outline" size="sm">
                  <Link href={`/admin/students/${student.id}/weekly-reports/${report.id}/print`} target="_blank" rel="noopener noreferrer" aria-label={`Open week ${report.week_number} report for ${name} in a new tab`}>Open report</Link>
                </Button></TableCell>
              </TableRow>
            ))}
            {!reports.length && <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">No official reports available for this student yet.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
