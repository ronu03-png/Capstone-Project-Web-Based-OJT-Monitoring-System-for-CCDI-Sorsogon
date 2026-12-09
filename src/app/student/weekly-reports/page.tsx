import { formatHours } from "@/lib/format";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth/dal";
import { getStudentWeeklyReports } from "@/services/weekly-reports";
import { getStudentDtrSummary } from "@/services/dtr";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChartCard } from "@/components/shared/chart-card";
import { ReportsTableClient } from "./reports-table-client";

export default async function StudentWeeklyReportsPage() {
  const user = await getCurrentUser();
  if (!user.student) redirect("/unauthorized");

  const [reports, dtrSummary] = await Promise.all([
    getStudentWeeklyReports(user.student.id),
    getStudentDtrSummary(user.student.id),
  ]);

  const remainingHours = Math.max(0, user.student.requiredHours - user.student.completedHours);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Weekly Accomplishment"
        description="View your weekly accomplishment reports and DTR attendance."
        actions={
          <Button asChild>
            <Link href="/student/weekly-reports/create">Create New Report</Link>
          </Button>
        }
      />

      {/* DTR / Attendance Summary */}
      <ChartCard title="Weekly DTR / Attendance" description="Your OJT attendance summary">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-lg border p-4 text-center">
            <p className="text-2xl font-bold text-green-600">{formatHours(user.student.completedHours)}</p>
            <p className="text-xs text-muted-foreground">Approved Hours</p>
          </div>
          <div className="rounded-lg border p-4 text-center">
            <p className="text-2xl font-bold text-orange-600">{formatHours(remainingHours)}</p>
            <p className="text-xs text-muted-foreground">Remaining Hours</p>
          </div>
          <div className="rounded-lg border p-4 text-center">
            <p className="text-2xl font-bold">{dtrSummary.recordCount}</p>
            <p className="text-xs text-muted-foreground">DTR Entries</p>
          </div>
          <div className="rounded-lg border p-4 text-center">
            <p className="text-2xl font-bold text-yellow-600">{dtrSummary.lateCount}</p>
            <p className="text-xs text-muted-foreground">Late Days</p>
          </div>
        </div>
      </ChartCard>

      {/* Weekly Reports List */}
      <Card className="p-6">
        <h2 className="mb-4 text-lg font-semibold">Weekly Accomplishment Reports</h2>
        <ReportsTableClient reports={reports} />
      </Card>
    </div>
  );
}
