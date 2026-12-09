"use client";

import { useOptimistic } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { FileText, Printer, Eye, Pencil, AlertCircle, Loader2 } from "lucide-react";
import { useTransition } from "react";

import { cancelWeeklyReportAction } from "./actions";

import { formatDate, formatHours } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

interface Activity {
  id?: string;
  date: Date | string;
  activity: string;
  description?: string | null;
  skillsLearned?: string | null;
  remarks?: string | null;
  hoursSpent?: number | null;
}

interface Report {
  id: string;
  weekNumber: number;
  weekStartDate: Date | string;
  weekEndDate: Date | string;
  totalHours: number;
  verifiedHours: number;
  hoursMismatch: boolean;
  activities: Activity[];
  status: string;
  rejectionReason: string | null;
}

function CancelButton({ reportId, onCancel }: { reportId: string; onCancel: (id: string) => void }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleCancel() {
    if (!window.confirm("Cancel this weekly report submission? It will be removed and you can create a new one.")) return;
    onCancel(reportId);
    startTransition(async () => {
      try {
        const res = await cancelWeeklyReportAction(reportId);
        if (res?.error) {
          alert(res.error);
        }
        router.refresh();
      } catch {
        alert("Connection failed. Please check your network and try again.");
      }
    });
  }

  return (
    <Button variant="outline" size="sm" disabled={isPending} onClick={handleCancel}>
      {isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <AlertCircle className="mr-1 h-4 w-4" />}
      {isPending ? "Cancelling..." : "Cancel"}
    </Button>
  );
}

export function ReportsTableClient({ reports }: { reports: Report[] }) {
  const [optimisticReports, removeOptimistic] = useOptimistic(
    reports,
    (state, idToRemove: string) => state.filter((r) => r.id !== idToRemove)
  );

  const displayReports = optimisticReports;

  if (displayReports.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-12 text-center">
        <FileText className="mx-auto h-10 w-10 text-muted-foreground" />
        <h3 className="mt-3 text-lg font-medium">No Weekly Reports Yet</h3>
        <p className="mt-1 text-sm text-muted-foreground">Create your first weekly accomplishment report.</p>
        <Button asChild className="mt-4">
          <Link href="/student/weekly-reports/create">Create Report</Link>
        </Button>
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-[90px]">Week</TableHead>
          <TableHead>Period</TableHead>
          <TableHead>Reported Hours</TableHead>
          <TableHead>Verified DTR Hours</TableHead>
          <TableHead className="w-[110px]">Activities</TableHead>
          <TableHead className="w-[130px]">Status</TableHead>
          <TableHead className="w-[220px] text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {displayReports.map((report) => (
          <TableRow key={report.id}>
            <TableCell className="align-top font-medium">Week {report.weekNumber}</TableCell>
            <TableCell className="align-top">
              {formatDate(report.weekStartDate)} – {formatDate(report.weekEndDate)}
            </TableCell>
            <TableCell className="align-top">{formatHours(report.totalHours)}</TableCell>
            <TableCell className="align-top">{formatHours(report.verifiedHours)}{report.hoursMismatch && <p className="text-xs text-amber-700">Hours mismatch</p>}</TableCell>
            <TableCell className="align-top text-muted-foreground">
              {report.activities.length} {report.activities.length === 1 ? "entry" : "entries"}
            </TableCell>
            <TableCell className="align-top">
              <StatusBadge status={report.status} />
              {report.status === "REJECTED" && report.rejectionReason && (
                <p className="mt-1 max-w-[220px] text-xs text-red-600">{report.rejectionReason}</p>
              )}
            </TableCell>
            <TableCell className="align-top">
              <div className="flex justify-end gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link href={`/student/weekly-reports/${report.id}`}>
                    <Eye className="mr-1 h-4 w-4" /> View
                  </Link>
                </Button>
                {report.status === "REJECTED" && (
                  <Button asChild size="sm">
                    <Link href={`/student/weekly-reports/${report.id}/edit`}>
                      <Pencil className="mr-1 h-4 w-4" /> Revise
                    </Link>
                  </Button>
                )}
                {(report.status === "SUBMITTED" || report.status === "RESUBMITTED") && (
                  <CancelButton reportId={report.id} onCancel={removeOptimistic} />
                )}
                {report.status !== "DRAFT" && report.status !== "REJECTED" && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/student/weekly-reports/${report.id}/print`}>
                      <Printer className="mr-1 h-4 w-4" /> Print
                    </Link>
                  </Button>
                )}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
