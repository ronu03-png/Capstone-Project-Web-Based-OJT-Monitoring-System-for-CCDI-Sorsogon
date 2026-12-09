import Link from "next/link";
import { Users, TrendingUp, Building2, Percent } from "lucide-react";

import { getAdminDashboardStats } from "@/services/dashboard";

import { StatCard } from "@/components/shared/stat-card";
import { DashboardHeader } from "@/components/shared/dashboard-header";
import { DashboardCharts } from "./dashboard-charts";

const VARIANT_COLOR: Record<string, string> = {
  success: "var(--color-status-success)",
  warning: "var(--color-status-warning)",
  danger: "var(--color-status-danger)",
  info: "var(--color-status-info)",
  neutral: "var(--color-status-neutral)",
};

export default async function AdminDashboardPage() {
  const stats = await getAdminDashboardStats();

  const statusData = [
    { name: "Not Started", key: "NOT_STARTED", value: stats.notStartedCount, color: VARIANT_COLOR["neutral"] },
    { name: "Ongoing", key: "ONGOING", value: stats.ongoingCount, color: VARIANT_COLOR["info"] },
    { name: "Completed", key: "COMPLETED", value: stats.completedCount, color: VARIANT_COLOR["success"] },
    { name: "Failed", key: "FAILED", value: stats.failedCount, color: VARIANT_COLOR["danger"] },
  ];

  const chartPalette = ["#2563eb", "#0d9488", "#7c3aed", "#d97706", "#db2777", "#475569", "#0891b2", "#be123c"];
  const courseData = stats.courseStats.map((course, index) => ({
    name: course.course,
    value: course.count,
    color: chartPalette[index % chartPalette.length],
  }));
  const companyData = stats.companyStats.map((company, index) => ({
    label: company.name,
    value: company.count,
    color: chartPalette[(index + 1) % chartPalette.length],
  }));

  return (
    <div className="space-y-5">
      <DashboardHeader
        title="Admin Dashboard"
        description="An overview of student deployment and OJT progress."
        actionLabel="View Student OJT Records"
        actionHref="/admin/students"
      />

      {/* Essential Stats — 4 clean cards */}
      <div className="grid auto-rows-fr grid-cols-1 gap-4 min-[480px]:grid-cols-2 xl:grid-cols-4">
        <Link href="/admin/students" className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          <StatCard label="Total Deployed" value={stats.deployedCount} icon={Building2} tone="info" className="h-full transition group-hover:shadow-md" />
        </Link>
        <Link href="/admin/students/view/not-deployed" className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          <StatCard label="Not Deployed" value={stats.notDeployedCount} icon={Users} tone="default" className="h-full transition group-hover:shadow-md" />
        </Link>
        <Link href="/admin/students" className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          <StatCard
            label="Deployment Rate"
            value={`${stats.totalStudents > 0 ? ((stats.deployedCount / stats.totalStudents) * 100).toFixed(1) : 0}%`}
            icon={Percent}
            tone="success"
            className="h-full transition group-hover:shadow-md"
          />
        </Link>
        <Link href="/admin/reports" className="group block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          <StatCard label="Total Students" value={stats.totalStudents} icon={TrendingUp} tone="warning" className="h-full transition group-hover:shadow-md" />
        </Link>
      </div>

      {/* Charts */}
      <DashboardCharts statusData={statusData} courseData={courseData} companyData={companyData} />
    </div>
  );
}
