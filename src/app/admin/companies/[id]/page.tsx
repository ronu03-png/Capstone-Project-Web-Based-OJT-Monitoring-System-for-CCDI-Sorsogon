import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Users, MapPin, Monitor, Phone, Mail, Pencil } from "lucide-react";

import { supabaseAdmin } from "@/lib/db/supabase";
import { formatDate } from "@/lib/format";
import { companyLocationParts } from "@/lib/company-location";

import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function CompanyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const [{ data: company }, { data: students }] = await Promise.all([
    supabaseAdmin.from("companies").select("*").eq("id", id).single(),
    supabaseAdmin.from("students").select("id, student_id, first_name, last_name, course, status, start_date, expected_end_date").eq("company_id", id).order("last_name", { ascending: true }),
  ]);

  if (!company) notFound();

  const studentList = students ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={company.name}
        description="Company details and deployed students."
        actions={
          <div className="flex flex-wrap gap-2">
          <Button asChild size="sm"><Link href={`/admin/companies/${company.id}/edit`}><Pencil className="mr-1 size-4" aria-hidden="true" />Edit Company</Link></Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/companies">
              <ArrowLeft className="mr-1 size-4" aria-hidden="true" />
              Back to Companies
            </Link>
          </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-muted-foreground" />
            <span className="text-xs text-muted-foreground">Location</span>
          </div>
          <p className="mt-1 text-sm font-medium">{companyLocationParts(company.location).region}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <Monitor className="h-4 w-4 text-muted-foreground" />
            <span className="text-xs text-muted-foreground">Type</span>
          </div>
          <p className="mt-1 text-sm font-medium">{company.industry || (company.is_it_company ? "Information Technology" : "Non-IT")}</p>
        </Card>
        <Link
          href={`/admin/students?company=${encodeURIComponent(company.name)}&deployment=deployed`}
          className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          aria-label={`View deployed students at ${company.name}`}
        >
          <Card className="h-full p-4 transition group-hover:border-primary/40 group-hover:shadow-md">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">Deployed Students</span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-3">
              <p className="text-sm font-medium">{studentList.length}</p>
              <span className="text-xs font-medium text-primary">View students →</span>
            </div>
          </Card>
        </Link>
      </div>

      <Card className="gap-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4">
          <h2 className="font-semibold">Company Information</h2>
          {company.is_school_placement && <span className="rounded-md border border-primary/20 bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">School/CCDI placement</span>}
        </div>
        <dl className="grid gap-4 p-5 sm:grid-cols-2">
          <div className="flex min-w-0 gap-3 rounded-lg border bg-muted/25 p-3 sm:col-span-2">
            <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0"><dt className="text-xs text-muted-foreground">Address:</dt><dd className="mt-1 min-h-5 break-words text-sm font-medium">{company.address ?? ""}</dd></div>
          </div>
          <div className="flex min-w-0 gap-3 rounded-lg border bg-muted/25 p-3">
            <Phone className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0"><dt className="text-xs text-muted-foreground">Phone:</dt><dd className="mt-1 min-h-5 break-words text-sm font-medium">{company.contact_number ?? ""}</dd></div>
          </div>
          <div className="flex min-w-0 gap-3 rounded-lg border bg-muted/25 p-3">
            <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0"><dt className="text-xs text-muted-foreground">Email:</dt><dd className="mt-1 min-h-5 text-sm font-medium [overflow-wrap:anywhere]">{company.email ?? ""}</dd></div>
          </div>
        </dl>
      </Card>

      <div className="space-y-4">
        <h2 className="text-lg font-semibold">Deployed Students</h2>
        {studentList.map((student) => (
          <Card key={student.id} className="p-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Link href={`/admin/students/${student.id}`} className="rounded-sm text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" aria-label={`View profile of ${student.first_name} ${student.last_name}`}>
                  {student.last_name}, {student.first_name}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {student.student_id} &bull; {student.course}
                </p>
              </div>
              <div className="text-right text-xs text-muted-foreground">
                <p>Start: {formatDate(student.start_date)}</p>
                <p>End: {formatDate(student.expected_end_date)}</p>
                <span
                  className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                    student.status === "ONGOING"
                      ? "bg-blue-100 text-blue-700"
                      : student.status === "COMPLETED"
                      ? "bg-green-100 text-green-700"
                      : "bg-gray-100 text-gray-700"
                  }`}
                >
                  {student.status.replace("_", " ")}
                </span>
              </div>
            </div>
          </Card>
        ))}

        {studentList.length === 0 && (
          <p className="text-center text-sm text-muted-foreground">No students deployed to this company yet.</p>
        )}
      </div>
    </div>
  );
}
