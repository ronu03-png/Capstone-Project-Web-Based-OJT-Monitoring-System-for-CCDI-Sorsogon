import Link from "next/link";
import { GraduationCap, Users, TrendingUp, Download, Building2 } from "lucide-react";

import { getAdminStudentList } from "@/services/admin";
import { supabaseAdmin } from "@/lib/db/supabase";

import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StudentsTableClient } from "./students-table-client";

export const dynamic = "force-dynamic";

export default async function AdminStudentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;

  const { students, total, courses, companies: companyNames, deployedCount, notDeployedCount, ongoingCount, completedCount } = await getAdminStudentList({ page: 1, pageSize: 1000 });

  const [{ data: companyList }, { data: supervisorList }] = await Promise.all([
    supabaseAdmin.from("companies").select("id, name").order("name", { ascending: true }),
    supabaseAdmin.from("users").select("id, first_name, last_name").eq("role", "SUPERVISOR").order("last_name", { ascending: true }),
  ]);

  const uniqueCompanies = new Map<string, { id: string; name: string }>();
  (companyList ?? []).forEach((c) => {
    if (!uniqueCompanies.has(c.name)) uniqueCompanies.set(c.name, c);
  });

  const companiesArray = Array.from(uniqueCompanies.values());
  const supervisorsArray = (supervisorList ?? []).map((s) => ({ id: s.id, name: `${s.first_name} ${s.last_name}` }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Student OJT Records"
        description="View and manage all student OJT records, deployment, and progress."
        actions={
          <Button asChild variant="outline" size="sm">
            <a href="/api/export/students" download><Download className="mr-1 h-4 w-4" /> Export CSV</a>
          </Button>
        }
      />

      <div className="grid auto-rows-fr grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3">
        <Link href="/admin/students/view/total" className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          <StatCard label="Total Students" value={total} icon={Users} className="h-full min-h-28 transition group-hover:border-primary/40 group-hover:shadow-md" />
        </Link>
        <Link href="/admin/students/view/deployed" className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          <StatCard label="Deployed" value={deployedCount} icon={Building2} tone="success" className="h-full min-h-28 transition group-hover:border-primary/40 group-hover:shadow-md" />
        </Link>
        <Link href="/admin/students/view/not-deployed" className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          <StatCard label="Not Deployed" value={notDeployedCount} icon={Building2} tone="default" className="h-full min-h-28 transition group-hover:border-primary/40 group-hover:shadow-md" />
        </Link>
        <Link href="/admin/students/view/ongoing" className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          <StatCard label="Ongoing" value={ongoingCount} icon={TrendingUp} tone="info" className="h-full min-h-28 transition group-hover:border-primary/40 group-hover:shadow-md" />
        </Link>
        <Link href="/admin/students/view/completed" className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          <StatCard label="Completed" value={completedCount} icon={TrendingUp} tone="success" className="h-full min-h-28 transition group-hover:border-primary/40 group-hover:shadow-md" />
        </Link>
        <StatCard label="Courses" value={courses.length} icon={GraduationCap} tone="info" className="h-full min-h-28" />
      </div>

      <Card className="p-4 sm:p-5">
        <StudentsTableClient
          allStudents={students}
          courses={courses}
          companyNames={companyNames}
          companies={companiesArray}
          supervisors={supervisorsArray}
          initialSearch={typeof sp.search === "string" ? sp.search : ""}
          initialStatus={typeof sp.status === "string" ? sp.status : ""}
          initialCourse={typeof sp.course === "string" ? sp.course : ""}
          initialCompany={typeof sp.company === "string" ? sp.company : ""}
          initialDeployment={typeof sp.deployment === "string" ? sp.deployment : ""}
          initialPage={typeof sp.page === "string" ? parseInt(sp.page, 10) || 1 : 1}
        />
      </Card>
    </div>
  );
}
