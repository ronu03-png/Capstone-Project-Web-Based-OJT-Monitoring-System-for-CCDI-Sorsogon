"use server";

import { saveHolidayAction } from "@/lib/actions/holidays";
import { getHolidayEntries } from "@/services/holidays";
import { CALAMITY_SUSPENSION_LABEL, getHolidayPolicy } from "@/lib/holidays";

import { revalidatePath } from "next/cache";

import { supabaseAdmin } from "@/lib/db/supabase";
import { getCurrentUser } from "@/lib/auth/dal";
import { notifyUser, auditApproval, getStudentUserId } from "@/lib/workflow";
import { getApprovedHoursRecords } from "@/services/ojt-hours";
import { approvedDtrHours } from "@/lib/ojt-hours";
import { isUnverifiedAbsence, isPendingHoliday, missingAttendanceOutcome } from "@/lib/attendance";
import { formatDate } from "@/lib/format";
import { MAX_DTR_BATCH } from "@/lib/dtr-review";
import { calculateVerifiedAttendance, canAdjustAttendance, validateSessionStatuses, verifiedAttendanceStatus, SESSION_STATUS_LABELS } from "@/lib/attendance-adjustment";

export async function adjustVerifiedAttendanceAction(form: FormData) {
  try {
    const user = await getCurrentUser();
    if (user.role !== "SUPERVISOR") return { error: "Supervisor access required." };
    const id = String(form.get("id") ?? "");
    const reason = String(form.get("reason") ?? "").trim();
    const { data: record, error: readError } = await supabaseAdmin.from("dtr_records")
      .select("*, student:students(supervisor_id, schedule_time_in, schedule_break_end)").eq("id", id).single();
    if (readError || !record) return { error: "Attendance record not found." };
    const student = Array.isArray(record.student) ? record.student[0] : record.student;
    if (student?.supervisor_id !== user.id) return { error: "You can only verify your assigned students." };
    if (!canAdjustAttendance(record)) return { error: "Only pending working attendance or an approved Unable to Check In record can be adjusted." };
    if ((record.updated_at ?? "") !== String(form.get("version") ?? "")) return { error: "This record changed. Refresh before verifying it." };
    const sessions = validateSessionStatuses(String(form.get("morning_status") ?? ""), String(form.get("afternoon_status") ?? ""));
    const verified = calculateVerifiedAttendance(record.date, ["time_in", "time_out", "pm_time_in", "pm_time_out"].map((key) => String(form.get(key) ?? "")), reason, new Date(), sessions);
    const status = verifiedAttendanceStatus(record.date, verified, sessions, student.schedule_time_in ?? "08:00", student.schedule_break_end ?? "13:00");
    const sessionSummary = `Morning: ${SESSION_STATUS_LABELS[sessions.morning]} · Afternoon: ${SESSION_STATUS_LABELS[sessions.afternoon]}`;
    const now = new Date().toISOString();
    const entry = {
      reviewer_id: user.id, reviewer_name: `${user.firstName} ${user.lastName}`, adjusted_at: now, reason,
      before: { time_in: record.time_in, time_out: record.time_out, pm_time_in: record.pm_time_in, pm_time_out: record.pm_time_out, total_hours: record.total_hours ?? 0, status: record.status, approval_status: record.approval_status, remarks: record.remarks },
      verified: { ...verified, status, morning_status: sessions.morning, afternoon_status: sessions.afternoon },
    };
    // One guarded update saves both the credited attendance and its original snapshot.
    let update = supabaseAdmin.from("dtr_records").update({ ...verified, status,
      attendance_adjustments: [...record.attendance_adjustments, entry],
      approval_status: "SUPERVISOR_APPROVED", reviewed_by: user.id, reviewed_at: now, updated_at: now,
      rejection_reason: null, remarks: `${sessionSummary}. Verified attendance adjustment: ${reason}`,
    }).eq("id", id).eq("approval_status", record.approval_status);
    update = record.updated_at ? update.eq("updated_at", record.updated_at) : update.is("updated_at", null);
    for (const key of ["time_in", "time_out", "pm_time_in", "pm_time_out"] as const) {
      update = record[key] ? update.eq(key, record[key]!) : update.is(key, null);
    }
    const { data: saved, error } = await update.select("id");
    if (error) return { error: "Could not save the attendance adjustment. Please try again." };
    if (!saved?.length) return { error: "Attendance changed during verification. Refresh and review it again." };
    // Saving succeeded. A cache/notification failure must not ask the supervisor to approve twice.
    let warning: string | undefined;
    try {
      const approved = await getApprovedHoursRecords([record.student_id]);
      const { error: hoursError } = await supabaseAdmin.from("students").update({ completed_hours: approvedDtrHours(approved, record.student_id) }).eq("id", record.student_id);
      if (hoursError) warning = "Attendance saved. The cached hours could not be refreshed; progress pages use the approved attendance total.";
    } catch { warning = "Attendance saved. Refresh the progress page to load the approved hours."; }
    await Promise.allSettled([
      auditApproval({ userId: user.id, action: "DTR_ATTENDANCE_ADJUSTED", description: `Verified attendance for ${record.date}; ${sessionSummary}; ${verified.total_hours} hrs. Reason: ${reason}`, entityType: "dtr_record", entityId: id }),
      (async () => { const uid = await getStudentUserId(record.student_id); if (uid) await notifyUser(uid, "DTR", "Attendance Adjusted and Approved", `Your supervisor verified ${verified.total_hours} OJT hours for ${formatDate(record.date)}. ${sessionSummary}. Reason: ${reason}`, "/student/dtr"); })(),
    ]);
    for (const path of ["/supervisor", "/student", "/admin"]) revalidatePath(path, "layout");
    return { success: true, warning };
  } catch (error) { return { error: error instanceof Error ? error.message : "Could not verify attendance. Refresh and try again." }; }
}

export async function confirmDtrDaysBatchAction(ids: string[], decision: "absent" | "unable" | "holiday" | "working"): Promise<{ success?: boolean; error?: string; completedIds: string[] }> {
  const completedIds: string[] = [];
  try {
    const user = await getCurrentUser();
    if (user.role !== "SUPERVISOR") return { error: "Supervisor access required.", completedIds };
    if (!["absent", "unable", "holiday", "working"].includes(decision)) return { error: "Invalid attendance decision.", completedIds };
    const uniqueIds = [...new Set(ids)];
    if (!uniqueIds.length || uniqueIds.length > MAX_DTR_BATCH) return { error: `Select between 1 and ${MAX_DTR_BATCH} records.`, completedIds };
    const { data: records, error } = await supabaseAdmin.from("dtr_records")
      .select("id, student_id, date, status, approval_status, time_in, time_out, pm_time_in, pm_time_out, student:students(supervisor_id, company_id)")
      .in("id", uniqueIds);
    if (error || records?.length !== uniqueIds.length) return { error: "Could not load every selected record. Refresh and try again.", completedIds };
    // Validate the entire selection before changing any record.
    for (const record of records) {
      const student = Array.isArray(record.student) ? record.student[0] : record.student;
      if (student?.supervisor_id !== user.id) return { error: "You can only verify your assigned students.", completedIds };
      if (!["PENDING", "RESUBMITTED"].includes(record.approval_status)) return { error: "A selected record has already been reviewed. Refresh and select again.", completedIds };
      if (!isUnverifiedAbsence(record) && !isPendingHoliday(record)) return { error: "Only unverified absences or pending holidays can use attendance verification.", completedIds };
      if ((decision === "absent" || decision === "unable") && !isUnverifiedAbsence(record)) return { error: "Confirm Working Day for holiday records before verifying missing attendance.", completedIds };
      if ((decision === "holiday" || decision === "working") && !student?.company_id) return { error: "Every selected student must have an assigned company.", completedIds };
    }
    if (decision === "holiday" || decision === "working") {
      for (const record of records) {
        const result = await confirmDtrDayStatusAction(record.id, decision);
        if (result.error) return { error: `${completedIds.length} of ${uniqueIds.length} processed. ${result.error}`, completedIds };
        completedIds.push(record.id);
      }
      return { success: true, completedIds };
    }
    const now = new Date().toISOString();
    const { data: updated, error: updateError } = await supabaseAdmin.from("dtr_records")
      .update({ ...missingAttendanceOutcome(decision), total_hours: 0, reviewed_by: decision === "absent" ? user.id : null, reviewed_at: decision === "absent" ? now : null, updated_at: now })
      .in("id", uniqueIds).in("approval_status", ["PENDING", "RESUBMITTED"]).in("status", ["ABSENT", "EXCUSED"])
      .is("time_in", null).is("time_out", null).is("pm_time_in", null).is("pm_time_out", null).select("id");
    if (updateError) return { error: "Could not verify selected attendance. Please try again.", completedIds };
    completedIds.push(...(updated ?? []).map((record) => record.id));
    const completed = new Set(completedIds);
    // The review itself is saved before notifications; a delivery failure must not repeat the review.
    await Promise.allSettled(records.filter((record) => completed.has(record.id)).map(async (record) => {
      await auditApproval({ userId: user.id, action: decision === "absent" ? "DTR_ABSENT" : "DTR_EXCUSED", description: `Batch confirmed ${decision === "absent" ? "absent" : "unable to check in"} for ${formatDate(record.date)}`, entityType: "dtr_record", entityId: record.id });
      const uid = await getStudentUserId(record.student_id);
      if (uid) await notifyUser(uid, "DTR", decision === "absent" ? "Marked Absent" : "Working Times Awaiting Verification", decision === "absent" ? `Your supervisor confirmed your absence for ${formatDate(record.date)}.` : `Your attendance for ${formatDate(record.date)} is marked Unable to Check In. Working times still require supervisor verification; no OJT hours have been credited.`, "/student/dtr");
    }));
    for (const path of ["/supervisor/dtr-approval", "/supervisor/dashboard", "/supervisor/students", "/student/dtr", "/student/dashboard"]) revalidatePath(path);
    for (const path of ["/admin/dtr-monitoring", "/admin/students", "/admin/dashboard"]) revalidatePath(path, "layout");
    if (completedIds.length !== uniqueIds.length) return { error: `${completedIds.length} records verified; the remaining records changed during review. Refresh before retrying.`, completedIds };
    return { success: true, completedIds };
  } catch { return { error: "Could not finish the batch. Refresh to check which records were verified before retrying.", completedIds }; }
}

export async function approveDtrBatchAction(formData: FormData) {
  try {
    const user = await getCurrentUser();
    if (user.role !== "SUPERVISOR") return { error: "Supervisor access required." };
    const dtrIds = [...new Set(formData.getAll("dtrIds") as string[])];
    const action = formData.get("action") as string;
    const reason = (formData.get("reason") as string) || "";

    if (!["approve", "reject"].includes(action)) return { error: "Invalid review action." };
    if (!dtrIds.length) return { error: "No records selected." };
    if (action === "reject" && !reason.trim()) return { error: "A rejection reason is required." };

    const now = new Date().toISOString();

    const { data: records } = await supabaseAdmin
      .from("dtr_records")
      .select("id, student_id, date, time_in, time_out, pm_time_in, pm_time_out, status, approval_status, total_hours, student:students(first_name, last_name, supervisor_id)")
      .in("id", dtrIds);

    if (!records?.length || records.length !== dtrIds.length) return { error: "Records not found." };
    for (const record of records) {
      const student = Array.isArray(record.student) ? record.student[0] : record.student;
      if (student?.supervisor_id !== user.id) return { error: "You can only review your assigned students." };
      if (!["PENDING", "RESUBMITTED"].includes(record.approval_status)) return { error: "A selected record has already been reviewed." };
      if (isUnverifiedAbsence(record)) return { error: "Verify missing attendance separately using Confirm Absent or Unable to Check In." };
    }

    if (action === "approve") {
      // Complete = afternoon out punched AND (morning closed or never started)
      const incomplete = records.filter((r) => !r.pm_time_out || (!!r.time_in && !r.time_out));
      if (incomplete.length) {
        return {
          error: `Cannot approve ${incomplete.length === records.length ? "" : `${incomplete.length} of the selected records — `}the student has not timed out yet. Approval is only available after both shifts are submitted.`,
        };
      }

      const { error } = await supabaseAdmin
        .from("dtr_records")
        .update({
          approval_status: "SUPERVISOR_APPROVED",
          reviewed_by: user.id,
          reviewed_at: now,
          rejection_reason: null,
        })
        .in("id", dtrIds);
      if (error) return { error: error.message };

      // Recompute from approved attendance rather than adding to a cached total.
      const studentIds = [...new Set(records.map((record) => record.student_id))];
      const approved = await getApprovedHoursRecords(studentIds);
      for (const studentId of studentIds) {
        const { error: hoursError } = await supabaseAdmin.from("students")
          .update({ completed_hours: approvedDtrHours(approved, studentId) }).eq("id", studentId);
        if (hoursError) return { error: hoursError.message };
      }

      await Promise.all(
        records.map(async (r) => {
          const uid = await getStudentUserId(r.student_id);
          if (uid) {
            await notifyUser(
              uid, "DTR", "DTR Approved",
              `Your DTR submission for ${formatDate(r.date)} has been approved by your supervisor. Rendered: ${(r.total_hours ?? 0).toFixed(2)} hrs.`,
              "/student/dtr",
            );
          }
          await auditApproval({
            userId: user.id,
            action: "DTR_APPROVED",
            description: `Approved DTR for ${formatDate(r.date)}`,
            entityType: "dtr_record",
            entityId: r.id,
          });
        }),
      );
    } else if (action === "reject") {
      const { error } = await supabaseAdmin
        .from("dtr_records")
        .update({
          approval_status: "REJECTED",
          reviewed_by: user.id,
          reviewed_at: now,
          rejection_reason: reason.trim(),
        })
        .in("id", dtrIds);
      if (error) return { error: error.message };

      await Promise.all(
        records.map(async (r) => {
          const uid = await getStudentUserId(r.student_id);
          if (uid) {
            await notifyUser(
              uid, "DTR", "DTR Rejected",
              `Your DTR submission for ${formatDate(r.date)} was rejected by your supervisor. Reason: ${reason.trim()}. Please review and resubmit.`,
              "/student/dtr",
            );
          }
          await auditApproval({
            userId: user.id,
            action: "DTR_REJECTED",
            description: `Rejected DTR for ${formatDate(r.date)} — Reason: ${reason.trim()}`,
            entityType: "dtr_record",
            entityId: r.id,
          });
        }),
      );
    }

    revalidatePath("/supervisor/dtr-approval");
    revalidatePath("/supervisor/dashboard");
    revalidatePath("/admin/dtr-monitoring", "layout");
    revalidatePath("/student/dtr");
    revalidatePath("/admin/students", "layout");
    revalidatePath("/admin/dashboard", "layout");
    revalidatePath("/admin/accomplishment-reports");
    revalidatePath("/admin/ojt-records");
    revalidatePath("/supervisor/students");
    revalidatePath("/supervisor/weekly-reports");
    revalidatePath("/student/weekly-reports", "layout");
    revalidatePath("/student/dashboard");
    revalidatePath("/student/ojt");
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}

/**
 * Supervisor decision on an auto-flagged "no check-in" record.
 * "absent" → confirmed ABSENT; "unable" → EXCUSED (present but couldn't punch).
 * Unable to Check In stays pending until the working times/session statuses are verified.
 */
export async function confirmDtrDayStatusAction(dtrId: string, decision: "absent" | "unable" | "holiday" | "working"): Promise<{ success?: boolean; error?: string }> {
  try {
    const user = await getCurrentUser();
    if (user.role !== "SUPERVISOR") return { error: "Supervisor access required." };
    if (!["absent", "unable", "holiday", "working"].includes(decision)) return { error: "Invalid attendance decision." };
    const now = new Date().toISOString();

    const { data: rec } = await supabaseAdmin
      .from("dtr_records")
      .select("id, student_id, date, time_in, time_out, pm_time_in, pm_time_out, status, approval_status, student:students(supervisor_id, company_id)")
      .eq("id", dtrId)
      .single();

    if (!rec) return { error: "Record not found." };
    const assignedStudent = Array.isArray(rec.student) ? rec.student[0] : rec.student;
    if (assignedStudent?.supervisor_id !== user.id) return { error: "You can only verify your assigned students." };
    if (rec.approval_status !== "PENDING" && rec.approval_status !== "RESUBMITTED") {
      return { error: "This record has already been reviewed." };
    }
    if (!isUnverifiedAbsence(rec) && !isPendingHoliday(rec)) return { error: "This record is not pending attendance verification." };
    let holidayName = "Company holiday";
    let workSuspended = false;
    if (decision === "holiday" || decision === "working") {
      if (!assignedStudent?.company_id) return { error: "Assign a company before confirming its holiday schedule." };
      const policy = getHolidayPolicy(await getHolidayEntries(), assignedStudent.company_id, rec.date);
      workSuspended = policy?.workSuspended === true;
      holidayName = policy?.name ?? "Company holiday";
      const holidayForm = new FormData();
      holidayForm.set("companyId", assignedStudent.company_id);
      holidayForm.set("date", rec.date);
      holidayForm.set("name", holidayName);
      holidayForm.set("decision", decision === "holiday" ? workSuspended ? "suspended" : "observed" : "working");
      const saved = await saveHolidayAction(holidayForm);
      if (saved.error) return saved;
      if (decision === "working") return { success: true };
    } else if (isPendingHoliday(rec)) {
      return { error: "Confirm Working Day first, then verify the missing attendance." };
    }

    const outcome = decision === "holiday"
      ? { status: "HOLIDAY" as const, approval_status: "SUPERVISOR_APPROVED" as const, remarks: workSuspended ? `${CALAMITY_SUSPENSION_LABEL}: ${holidayName}. Confirmed by supervisor; 0 OJT hours.` : `${holidayName} - company holiday confirmed by supervisor; 0 OJT hours.` }
      : missingAttendanceOutcome(decision);
    const label = decision === "holiday" ? workSuspended ? "a work suspension due to calamity" : "holiday observed" : decision === "unable" ? "unable to check in" : "absent";

    const { data: updated, error } = await supabaseAdmin
      .from("dtr_records")
      .update({
        ...outcome,
        total_hours: 0,
        reviewed_by: decision === "unable" ? null : user.id,
        reviewed_at: decision === "unable" ? null : now,
        updated_at: now,
      })
      .eq("id", dtrId)
      .in("approval_status", ["PENDING", "RESUBMITTED"])
      .is("time_in", null).is("time_out", null).is("pm_time_in", null).is("pm_time_out", null)
      .select("id");

    if (error) return { error: error.message };

    if (!updated?.length) return { error: "This attendance changed while you were reviewing it. Refresh and try again." };

    const uid = await getStudentUserId(rec.student_id);
    if (uid) {
      await notifyUser(
        uid, "DTR",
        decision === "holiday" ? workSuspended ? "Work Suspension Confirmed" : "Holiday Confirmed" : decision === "unable" ? "Marked Unable to Check In" : "Marked Absent",
        decision === "unable" ? `Your attendance for ${formatDate(rec.date)} is marked Unable to Check In. Working times still require supervisor verification; no OJT hours have been credited.` : `Your attendance for ${formatDate(rec.date)} was confirmed as ${label} by your supervisor.`,
        "/student/dtr",
      );
    }
    await auditApproval({
      userId: user.id,
      action: decision === "holiday" ? "DTR_HOLIDAY" : decision === "unable" ? "DTR_EXCUSED" : "DTR_ABSENT",
      description: `Confirmed ${label} for ${formatDate(rec.date)}`,
      entityType: "dtr_record",
      entityId: rec.id,
    });

    revalidatePath("/supervisor/dtr-approval");
    revalidatePath("/supervisor/dashboard");
    revalidatePath("/admin/dtr-monitoring", "layout");
    revalidatePath("/student/dtr");
    revalidatePath("/admin/students", "layout");
    revalidatePath("/admin/dashboard", "layout");
    revalidatePath("/admin/accomplishment-reports");
    revalidatePath("/admin/ojt-records");
    revalidatePath("/supervisor/students");
    revalidatePath("/supervisor/weekly-reports");
    revalidatePath("/student/weekly-reports", "layout");
    revalidatePath("/student/dashboard");
    revalidatePath("/student/ojt");
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}
