"use client";

import { useRouter } from "next/navigation";
import { ChartPie, GraduationCap, Building2 } from "lucide-react";
import { StatusPieChart } from "@/components/charts/status-pie-chart";
import { StatusBarChart } from "@/components/charts/status-bar-chart";
import { ChartCard } from "@/components/shared/chart-card";

interface StatusDatum {
  name: string;
  key: string;
  value: number;
  color: string;
}

interface CourseDatum {
  name: string;
  value: number;
  color: string;
}

interface CompanyDatum {
  label: string;
  value: number;
  color: string;
}

export function DashboardCharts({
  statusData,
  courseData,
  companyData,
}: {
  statusData: StatusDatum[];
  courseData: CourseDatum[];
  companyData: CompanyDatum[];
}) {
  const router = useRouter();

  function handleStatusClick(data: { name: string }) {
    const item = statusData.find((d) => d.name === data.name);
    if (item?.key) {
      router.push(`/admin/dashboard/status/${encodeURIComponent(item.key)}`);
    }
  }

  function handleCourseClick(data: { name: string }) {
    router.push(`/admin/dashboard/course/${encodeURIComponent(data.name)}`);
  }

  function handleCompanyClick(data: { label: string }) {
    router.push(`/admin/dashboard/company/${encodeURIComponent(data.label)}`);
  }

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Students by Status"
          description="Current OJT status distribution"
          className="overflow-hidden border-t-2 border-t-blue-500 bg-linear-to-b from-blue-50/50 via-card to-card shadow-sm dark:from-blue-950/20"
          action={<div className="rounded-lg bg-blue-50 p-2 text-blue-700 dark:bg-blue-950 dark:text-blue-300"><ChartPie className="size-4" aria-hidden="true" /></div>}
        >
          <StatusPieChart data={statusData} onClick={handleStatusClick} />
        </ChartCard>
        <ChartCard
          title="Students by Course"
          description="Distribution across courses"
          className="overflow-hidden border-t-2 border-t-teal-500 bg-linear-to-b from-teal-50/50 via-card to-card shadow-sm dark:from-teal-950/20"
          action={<div className="rounded-lg bg-teal-50 p-2 text-teal-700 dark:bg-teal-950 dark:text-teal-300"><GraduationCap className="size-4" aria-hidden="true" /></div>}
        >
          <StatusPieChart data={courseData} onClick={handleCourseClick} />
        </ChartCard>
      </div>

      <ChartCard
        title="Students by Company"
        description="Number of students deployed per company"
        className="overflow-hidden border-t-2 border-t-indigo-400 bg-linear-to-b from-indigo-50/40 via-card to-card shadow-sm dark:from-indigo-950/20"
        action={<div className="rounded-lg bg-indigo-50 p-2 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"><Building2 className="size-4" aria-hidden="true" /></div>}
      >
        {companyData.length > 0 ? (
          <StatusBarChart data={companyData} height={280} onClick={handleCompanyClick} />
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">No companies have been added yet.</p>
        )}
      </ChartCard>
    </>
  );
}
