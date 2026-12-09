"use server";

import { weeklyHoursIssue } from "@/lib/ojt-hours";
import { getApprovedHoursRecords } from "@/services/ojt-hours";
import { revalidatePath } from "next/cache";

import { supabaseAdmin } from "@/lib/db/supabase";
import { getCurrentUser } from "@/lib/auth/dal";
import { notifyUser, auditApproval, getStudentUserId } from "@/lib/workflow";

export async function approveWeeklyReportBatchAction(formData: FormData) {
  try {
    const user = await getCurrentUser();
    if (user.role !== "SUPERVISOR") return { error: "Supervisor access required." };
    const reportIds = [...new Set(formData.getAll("reportIds") as string[])];
    const action = formData.get("action") as string;
    const reason = (formData.get("reason") as string) || "";

    if (!["approve", "reject"].includes(action)) return { error: "Invalid review action." };
    if (!reportIds.length) return { error: "No reports selected." };
    if (action === "reject" && !reason.trim()) return { error: "A rejection reason is required." };

    const now = new Date().toISOString();

    const { data: reports } = await supabaseAdmin
      .from("weekly_reports")
      .select("id, student_id, week_number, week_start_date, week_end_date, total_hours, status, student:students(supervisor_id), activities:weekly_report_activities(date, hours_spent)")
      .in("id", reportIds);

    if (!reports?.length || reports.length !== reportIds.length) return { error: "Reports not found." };
    for (const report of reports) {
      const student = Array.isArray(report.student) ? report.student[0] : report.student;
      if (student?.supervisor_id !== user.id) return { error: "You can only review your assigned students." };
      if (!["SUBMITTED", "RESUBMITTED"].includes(report.status)) return { error: "A selected report has already been reviewed." };
    }

    if (action === "approve") {
      const dtr = await getApprovedHoursRecords(reports.map((report) => report.student_id));
      for (const report of reports) {
        const issue = weeklyHoursIssue(report, dtr);
        if (issue) return { error: "Week " + report.week_number + ": " + issue + " Verify attendance or return the report for correction before approving." };
      }
      const { error } = await supabaseAdmin
        .from("weekly_reports")
        .update({
          status: "SUPERVISOR_APPROVED",
          supervisor_approved_at: now,
          reviewed_by: user.id,
          reviewed_at: now,
          rejection_reason: null,
        })
        .in("id", reportIds);
      if (error) return { error: error.message };

      await Promise.all(
        reports.map(async (r) => {
          const uid = await getStudentUserId(r.student_id);
          if (uid) {
            await notifyUser(
              uid, "WEEKLY_REPORT", "Weekly Report Approved",
              `Your Week ${r.week_number} accomplishment report has been approved by your supervisor.`,
              "/student/weekly-reports",
            );
          }
          await auditApproval({
            userId: user.id,
            action: "WEEKLY_REPORT_APPROVED",
            description: `Approved Week ${r.week_number} accomplishment report`,
            entityType: "weekly_report",
            entityId: r.id,
          });
        }),
      );
    } else if (action === "reject") {
      const { error } = await supabaseAdmin
        .from("weekly_reports")
        .update({
          status: "REJECTED",
          reviewed_by: user.id,
          reviewed_at: now,
          rejection_reason: reason.trim(),
        })
        .in("id", reportIds);
      if (error) return { error: error.message };

      await Promise.all(
        reports.map(async (r) => {
          const uid = await getStudentUserId(r.student_id);
          if (uid) {
            await notifyUser(
              uid, "WEEKLY_REPORT", "Weekly Report Rejected",
              `Your Week ${r.week_number} accomplishment report was rejected by your supervisor. Reason: ${reason.trim()}. Please review and resubmit.`,
              "/student/weekly-reports",
            );
          }
          await auditApproval({
            userId: user.id,
            action: "WEEKLY_REPORT_REJECTED",
            description: `Rejected Week ${r.week_number} accomplishment report — Reason: ${reason.trim()}`,
            entityType: "weekly_report",
            entityId: r.id,
          });
        }),
      );
    }

    revalidatePath("/supervisor/weekly-reports");
    revalidatePath("/admin/accomplishment-reports");
    revalidatePath("/student/weekly-reports", "layout");
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}
