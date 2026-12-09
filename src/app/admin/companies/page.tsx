import Link from "next/link";
import { Building2, Users } from "lucide-react";

import { supabaseAdmin } from "@/lib/db/supabase";

import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

import { AddCompanyForm } from "./add-company-form";
import { CompanyFilters } from "./filter";
import { companyLocationParts } from "@/lib/company-location";

export default async function AdminCompaniesPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; location?: string }>;
}) {
  const sp = await searchParams;
  const type = sp.type ?? "";
  const location = sp.location ?? "";

  const [{ data: companies }, { data: students }] = await Promise.all([
    supabaseAdmin.from("companies").select("id, name, location, industry, is_it_company").order("name", { ascending: true }),
    supabaseAdmin.from("students").select("company_name"),
  ]);

  const companyList = companies ?? [];
  const studentList = students ?? [];

  // Deduplicate companies by name
  const uniqueCompanies = new Map<string, typeof companyList[0]>();
  companyList.forEach((c) => {
    if (!uniqueCompanies.has(c.name)) uniqueCompanies.set(c.name, c);
  });
  const allCompanies = Array.from(uniqueCompanies.values());

  // Filter by industry
  let filtered = allCompanies;
  if (type) {
    filtered = filtered.filter((c) =>
      type === "Other"
        ? !c.industry || c.industry === "Other"
        : c.industry === type || (type === "Information Technology" && c.is_it_company)
    );
  }

  if (location === "sorsogon") filtered = filtered.filter((c) => companyLocationParts(c.location).region === "Within Sorsogon");
  else if (location === "outside") filtered = filtered.filter((c) => companyLocationParts(c.location).region === "Outside Sorsogon");

  const studentCounts = new Map<string, number>();
  studentList.forEach((s) => {
    if (s.company_name) {
      studentCounts.set(s.company_name, (studentCounts.get(s.company_name) ?? 0) + 1);
    }
  });

  const totalDeployed = Array.from(studentCounts.values()).reduce((sum, n) => sum + n, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Companies"
        description="Manage company placements and view deployment statistics."
        actions={<AddCompanyForm />}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Total Companies" value={allCompanies.length} icon={Building2} className="h-full" />
        <StatCard label="Total Deployed" value={totalDeployed} icon={Users} tone="success" className="h-full" />
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <CompanyFilters type={type} location={location} />
          <p className="shrink-0 text-xs text-muted-foreground">{filtered.length} compan{filtered.length === 1 ? "y" : "ies"}</p>
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        {filtered.map((company) => {
          const deployedCount = studentCounts.get(company.name) ?? 0;
          return (
            <Card key={company.id} className="company-card flex min-w-0 flex-col gap-0 overflow-hidden">
              <div className="flex-1 border-b bg-primary/[0.03] p-4">
                <div className="flex items-start gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary dark:bg-[var(--soft-blue-bg)] dark:text-[var(--soft-blue-text)]">
                    <Building2 className="size-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <h2 className="text-base font-semibold leading-snug break-words">{company.name}</h2>
                    {(company.industry || company.is_it_company) && (
                      <span className="inline-block max-w-full rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 dark:border-[var(--soft-blue-border)] dark:bg-[var(--soft-blue-bg)] dark:text-[var(--soft-blue-text)]">
                        {company.industry || "Information Technology"}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/20 px-4 py-2.5">
                <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                  <Users className="size-4 shrink-0" aria-hidden="true" />
                  <span><span className="font-semibold text-foreground">{deployedCount}</span> student{deployedCount === 1 ? "" : "s"} deployed</span>
                </p>
                <div className="flex items-center gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/admin/companies/${company.id}`} aria-label={`View details for ${company.name}`}>View Details</Link>
                  </Button>
                </div>
              </div>
            </Card>
          );
        })}

        {filtered.length === 0 && (
          <div className="rounded-xl border border-dashed p-12 text-center xl:col-span-2">
            <Building2 className="mx-auto h-10 w-10 text-muted-foreground" />
            <h3 className="mt-3 text-lg font-medium">No Companies Found</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Try adjusting your filters or add a new company.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
