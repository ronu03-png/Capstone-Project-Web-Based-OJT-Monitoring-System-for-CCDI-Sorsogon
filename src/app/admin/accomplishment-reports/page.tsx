import { getRecordedDtrWeek } from "@/lib/dtr-week";
import { getHoursRecords } from "@/services/ojt-hours";
import { getAdminOfficialReports } from "@/services/weekly-reports";
import { formatDate, formatHours } from "@/lib/format";
import Link from "next/link";
import { Building2, ClipboardList, FileText, Printer, Users } from "lucide-react";
import { supabaseAdmin } from "@/lib/db/supabase";
import { CompanyFilter } from "./company-filter";

import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function AdminAccomplishmentReportsPage({ searchParams }: {
  searchParams: Promise<{ company?: string | string[] }>;
}) {
  const sp = await searchParams;
  const companyFilter = typeof sp.company === "string" ? sp.company : "";
  const [allReports, { data: companies, error }] = await Promise.all([
    getAdminOfficialReports(),
    supabaseAdmin.from("companies").select("id, name").order("name"),
  ]);
  if (error) throw new Error("Could not load companies. Please try again.");
  const companyNames = new Map((companies ?? []).map((company) => [company.id, company.name]));
  const reportCompany = (report: typeof allReports[number]) => {
    const student = Array.isArray(report.student) ? report.student[0] : report.student;
    return {
      id: student?.company_id ?? (student?.company_name ? `name:${student.company_name}` : "unassigned"),
      name: (student?.company_id ? companyNames.get(student.company_id) : null) ?? student?.company_name ?? "No company assigned",
    };
  };
  const companyOptions = new Map((companies ?? []).map((company) => [company.id, company]));
  allReports.forEach((report) => {
    const company = reportCompany(report);
    companyOptions.set(company.id, company);
  });
  const reportList = allReports.filter((report) => !companyFilter || reportCompany(report).id === companyFilter);
  const dtr = await getHoursRecords(reportList.map((report) => report.student_id));

  // Company first, then week, so students can be tracked within their placement.
  type CompanyGroup = { name: string; reports: typeof reportList; weeks: Map<number, typeof reportList> };
  const reportsByCompany = new Map<string, CompanyGroup>();
  for (const report of reportList) {
    const company = reportCompany(report);
    const group: CompanyGroup = reportsByCompany.get(company.id) ?? { name: company.name, reports: [], weeks: new Map<number, typeof reportList>() };
    group.reports.push(report);
    const existing = group.weeks.get(report.week_number) ?? [];
    existing.push(report);
    group.weeks.set(report.week_number, existing);
    reportsByCompany.set(company.id, group);
  }

  const studentsWithReports = new Set(reportList.map((report) => report.student_id)).size;
  const filterQuery = companyFilter ? `?company=${encodeURIComponent(companyFilter)}` : "";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Accomplishment Reports"
        description="Official OJT reports approved by supervisors."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Link href={`/admin/accomplishment-reports/view/official${filterQuery}`} className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          <StatCard label="Official Reports" value={reportList.length} icon={FileText} className="h-full transition group-hover:border-primary/40 group-hover:shadow-md" />
        </Link>
        <Link href={`/admin/accomplishment-reports/view/students${filterQuery}`} className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          <StatCard label="Students with Reports" value={studentsWithReports} icon={Users} tone="info" className="h-full transition group-hover:border-primary/40 group-hover:shadow-md" />
        </Link>
      </div>

      <Card className="p-4 sm:p-5">
        <CompanyFilter companies={[...companyOptions.values()].sort((a, b) => a.name.localeCompare(b.name))} value={companyFilter} />
      </Card>

      <div className="space-y-6">
        {[...reportsByCompany.entries()].sort(([, a], [, b]) => a.name.localeCompare(b.name)).map(([companyId, group]) => (
          <Card key={companyId} className="gap-0 overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-primary/[0.03] px-5 py-4 sm:px-6">
              <h2 className="flex min-w-0 items-center gap-3 font-semibold"><Building2 className="size-5 shrink-0 text-primary" />{group.name}</h2>
              <p className="text-xs text-muted-foreground">Students: {new Set(group.reports.map((report) => report.student_id)).size} · Reports: {group.reports.length}</p>
            </div>
            {[...group.weeks.entries()].sort(([a], [b]) => a - b).map(([weekNumber, reports]) => (
            <div key={weekNumber} className="p-5 sm:p-6">
            <h3 className="mb-3 text-sm font-semibold">Week {weekNumber}</h3>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead className="w-[100px]">Course</TableHead>
                  <TableHead>Reported Hours</TableHead>
                  <TableHead>Approved DTR Hours</TableHead>
                  <TableHead className="w-[160px]">Report Status</TableHead>
                  <TableHead className="w-[90px] text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...reports].sort((a, b) => {
                  const sa = Array.isArray(a.student) ? a.student[0] : a.student;
                  const sb = Array.isArray(b.student) ? b.student[0] : b.student;
                  return `${sa?.last_name}, ${sa?.first_name}`.localeCompare(`${sb?.last_name}, ${sb?.first_name}`);
                }).map((report) => {
                  const s = Array.isArray(report.student) ? report.student[0] : report.student;
                  const dtrWeek = getRecordedDtrWeek(dtr, report.student_id, weekNumber);
                  const statusLabel = report.status === "SUPERVISOR_APPROVED" ? "Supervisor approved" : "Approved";
                  const statusClass = "bg-green-100 text-green-700";
                  return (
                    <TableRow key={report.id}>
                      <TableCell className="font-semibold">
                        {s?.first_name} {s?.last_name}
                        <span className="ml-2 text-xs text-muted-foreground">{s?.student_id}</span>
                      </TableCell>
                      <TableCell>{s?.course ?? "—"}</TableCell>
                      <TableCell className="font-medium">{formatHours(report.total_hours ?? 0)}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={dtrWeek ? "font-medium" : "text-muted-foreground"}>
                            {dtrWeek ? formatHours(dtrWeek.approvedHours) : "No DTR yet"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusClass}`}>
                          {statusLabel}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <Dialog>
                          <DialogTrigger asChild>
                            <Button variant="outline" size="sm" aria-label={`View week ${weekNumber} report for ${s?.first_name} ${s?.last_name}`}>View</Button>
                          </DialogTrigger>
                          <DialogContent className="w-[calc(100vw_-_2rem)] sm:max-w-xl text-left">
                            <DialogHeader className="pr-6">
                              <DialogTitle>Week {weekNumber} report</DialogTitle>
                              <DialogDescription>{s?.first_name} {s?.last_name} - {s?.student_id} - {s?.course ?? "-"}</DialogDescription>
                            </DialogHeader>
                            <div className="grid grid-cols-2 gap-3">
                              <div className="rounded-lg border p-3">
                                <p className="text-xs text-muted-foreground">Reported hours</p>
                                <p className="mt-1 text-xl font-semibold">{formatHours(report.total_hours ?? 0)}</p>
                              </div>
                              <div className="rounded-lg border p-3">
                                <p className="text-xs text-muted-foreground">Approved DTR hours</p>
                                <p className="mt-1 text-xl font-semibold">{dtrWeek ? formatHours(dtrWeek.approvedHours) : "No DTR yet"}</p>
                              </div>
                            </div>
                            <div>
                              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusClass}`}>{statusLabel}</span>
                            </div>
                            <div className="space-y-4 rounded-lg border bg-muted/30 p-4 text-sm">
                              <div>
                                <p className="font-medium">Report dates</p>
                                <p className="mt-1 text-muted-foreground">{formatDate(report.week_start_date)} - {formatDate(report.week_end_date)}</p>
                              </div>
                              {dtrWeek ? (
                                <>
                                  <div>
                                    <p className="font-medium">DTR week</p>
                                    <p className="mt-1 text-muted-foreground">{formatDate(dtrWeek.startDate)} - {formatDate(dtrWeek.endDate)}</p>
                                  </div>
                                  {dtrWeek.entries.length ? (
                                    <ul className="space-y-2 border-t pt-2">
                                      {dtrWeek.entries.map((entry) => (
                                        <li key={entry.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                                          <span>{formatDate(entry.date)}: {formatHours(entry.total_hours ?? 0)}</span>
                                          <span className="text-muted-foreground">{entry.approval_status.replace(/_/g, " ").toLowerCase()}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  ) : <p className="text-muted-foreground">No attendance entries in this week.</p>}
                                </>
                              ) : <p className="text-muted-foreground">Week 1 starts with the first recorded attendance week.</p>}
                            </div>
                            <DialogFooter>
                              <Button asChild variant="outline">
                                <Link href={`/admin/students/${report.student_id}/weekly-reports/${report.id}/print`} target="_blank" rel="noopener">
                                  <Printer aria-hidden="true" /> Print Preview
                                </Link>
                              </Button>
                              <Button asChild variant="outline">
                                <Link href={`/admin/students/${report.student_id}`}>Student profile</Link>
                              </Button>
                              <DialogClose asChild>
                                <Button>Close</Button>
                              </DialogClose>
                            </DialogFooter>
                          </DialogContent>
                        </Dialog>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            </div>
            ))}
          </Card>
        ))}

        {reportList.length === 0 && (
          <div className="rounded-xl border border-dashed p-12 text-center">
            <ClipboardList className="mx-auto h-10 w-10 text-muted-foreground" />
            <h3 className="mt-3 text-lg font-medium">{companyFilter ? "No reports for this company" : "No Reports Yet"}</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {companyFilter ? "No supervisor-approved reports are available for the selected company yet." : "No official accomplishment reports are available yet."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
