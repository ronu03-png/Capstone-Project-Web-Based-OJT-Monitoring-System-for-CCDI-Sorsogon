"use server";

import { attendanceDate, attendanceShiftEnd, attendanceCheckInWindow } from "@/lib/attendance";
import { revalidatePath } from "next/cache";

import { supabaseAdmin } from "@/lib/db/supabase";
import { getCurrentUser } from "@/lib/auth/dal";

async function getMyStudentId() {
  const user = await getCurrentUser();
  if (!user.student) return null;
  return user.student.id as string;
}

function todayDate() {
  const now = new Date();
  return attendanceDate(now);
}

export async function timeInAction() {
  try {
    const studentId = await getMyStudentId();
    if (!studentId) return { error: "No student profile found." };

    const now = new Date();
    const today = attendanceDate(now);
    const nowIso = now.toISOString();
    const { data: existing } = await supabaseAdmin
      .from("dtr_records")
      .select("id, approval_status, status, time_in, time_out, pm_time_in")
      .eq("student_id", studentId)
      .eq("date", today)
      .single();

    const holidayPunchUpdate = existing?.status === "HOLIDAY" ? { remarks: null } : {};

    if (existing && ["SUPERVISOR_APPROVED", "ADMIN_APPROVED"].includes(existing.approval_status)) {
      return { error: "This attendance has already been verified. Contact your supervisor for corrections." };
    }

    const { data: student } = await supabaseAdmin
      .from("students")
      .select("schedule_time_in, schedule_break_start, schedule_break_end, schedule_time_out")
      .eq("id", studentId)
      .single();

    if (!student) return { error: "Student schedule could not be loaded." };
    const window = attendanceCheckInWindow(student, today, now);
    if (!window.session) return { error: "Time In is closed. It opens 30 minutes before your scheduled session and closes one hour after the afternoon shift." };
    const isAfternoon = window.session === "afternoon";
    if (isAfternoon && existing?.time_in && !existing.time_out && existing.approval_status !== "REJECTED") {
      return { error: "Finish your morning shift first." };
    }

    function computeLate(scheduleTime: string | null, fallback: string): "PRESENT" | "LATE" {
      const m = String(scheduleTime ?? fallback).match(/(\d{1,2})[:.](\d{2})/);
      if (!m) return "PRESENT";
      const sched = attendanceShiftEnd(today, `${m[1]}:${m[2]}`);
      return sched && now > sched ? "LATE" : "PRESENT";
    }

    if (isAfternoon) {
      // Punch belongs to the afternoon session (pm_time_in)
      if (existing?.pm_time_in && existing.approval_status !== "REJECTED") {
        return { error: "You have already timed in." };
      }
      if (existing && existing.approval_status === "REJECTED") {
        const { error } = await supabaseAdmin
          .from("dtr_records")
          .update({
            ...holidayPunchUpdate,
            time_in: null,
            time_out: null,
            pm_time_in: nowIso,
            pm_time_out: null,
            total_hours: 0,
            status: computeLate(student?.schedule_break_end ?? null, "13:00"),
            approval_status: "RESUBMITTED",
            rejection_reason: null,
            updated_at: nowIso,
          })
          .eq("id", existing.id).eq("approval_status", existing.approval_status).select("id").single();
        if (error) return { error: error.message };
      } else if (existing) {
        // Punching into an auto-flagged no-show record — recompute status, clear flag remark
        const punchLess = !existing.time_in && !existing.pm_time_in;
        const { error } = await supabaseAdmin
          .from("dtr_records")
          .update({
            ...holidayPunchUpdate,
            pm_time_in: nowIso,
            ...(punchLess ? { status: computeLate(student?.schedule_break_end ?? null, "13:00"), remarks: null } : {}),
            updated_at: nowIso,
          })
          .eq("id", existing.id).eq("approval_status", existing.approval_status).select("id").single();
        if (error) return { error: error.message };
      } else {
        const { error } = await supabaseAdmin.from("dtr_records").insert({
          student_id: studentId,
          date: today,
          pm_time_in: nowIso,
          status: computeLate(student?.schedule_break_end ?? null, "13:00"),
          approval_status: "PENDING",
        });
        if (error) return { error: error.message };
      }
    } else {
      // Punch belongs to the morning session (time_in)
      if (existing?.time_in && existing.approval_status !== "REJECTED") {
        return { error: "You have already timed in today." };
      }
      if (existing && existing.approval_status === "REJECTED") {
        const { error } = await supabaseAdmin
          .from("dtr_records")
          .update({
            ...holidayPunchUpdate,
            time_in: nowIso,
            time_out: null,
            pm_time_in: null,
            pm_time_out: null,
            total_hours: 0,
            status: computeLate(student?.schedule_time_in ?? null, "08:00"),
            approval_status: "RESUBMITTED",
            rejection_reason: null,
            updated_at: nowIso,
          })
          .eq("id", existing.id).eq("approval_status", existing.approval_status).select("id").single();
        if (error) return { error: error.message };
      } else if (existing) {
        const punchLess = !existing.time_in && !existing.pm_time_in;
        const { error } = await supabaseAdmin
          .from("dtr_records")
          .update({
            ...holidayPunchUpdate,
            time_in: nowIso,
            ...(punchLess ? { status: computeLate(student?.schedule_time_in ?? null, "08:00"), remarks: null } : {}),
            updated_at: nowIso,
          })
          .eq("id", existing.id).eq("approval_status", existing.approval_status).select("id").single();
        if (error) return { error: error.message };
      } else {
        const { error } = await supabaseAdmin.from("dtr_records").insert({
          student_id: studentId,
          date: today,
          time_in: nowIso,
          status: computeLate(student?.schedule_time_in ?? null, "08:00"),
          approval_status: "PENDING",
        });
        if (error) return { error: error.message };
      }
    }

    revalidatePath("/student/dtr");
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}

export async function cancelDtrAction() {
  try {
    const studentId = await getMyStudentId();
    if (!studentId) return { error: "No student profile found." };

    const today = todayDate();
    const { data: dtr } = await supabaseAdmin
      .from("dtr_records")
      .select("id, approval_status")
      .eq("student_id", studentId)
      .eq("date", today)
      .single();

    if (!dtr) return { error: "No submission to cancel." };
    if (dtr.approval_status !== "PENDING" && dtr.approval_status !== "RESUBMITTED") {
      return { error: "This submission can no longer be cancelled." };
    }

    const { error } = await supabaseAdmin.from("dtr_records").delete().eq("id", dtr.id).in("approval_status", ["PENDING", "RESUBMITTED"]).select("id").single();
    if (error) return { error: error.message };

    revalidatePath("/student/dtr");
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}

export async function uploadProofAction(dtrId: string, dataUrl: string) {
  try {
    const studentId = await getMyStudentId();
    if (!studentId) return { error: "No student profile found." };

    if (!dataUrl.startsWith("data:image/")) return { error: "Only image files are allowed." };
    if (dataUrl.length > 800_000) return { error: "Image is too large." };

    const { error } = await supabaseAdmin
      .from("dtr_records")
      .update({
        attachment_url: dataUrl,
        attachment_name: "proof-of-entry",
        updated_at: new Date().toISOString(),
      })
      .eq("id", dtrId)
      .eq("student_id", studentId).in("approval_status", ["PENDING", "RESUBMITTED"]).select("id").single();

    if (error) return { error: error.message };
    revalidatePath("/student/dtr");
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}

export async function pmTimeInAction(dtrId: string) {
  try {
    const studentId = await getMyStudentId();
    if (!studentId) return { error: "No student profile found." };

    const { data: dtr } = await supabaseAdmin
      .from("dtr_records")
      .select("id, date, time_out, pm_time_in, approval_status")
      .eq("id", dtrId)
      .eq("student_id", studentId)
      .single();

    if (!dtr) return { error: "DTR record not found." };
    if (!["PENDING", "RESUBMITTED"].includes(dtr.approval_status)) return { error: "This attendance has already been reviewed. Contact your supervisor for corrections." };
    if (!dtr.time_out) return { error: "Finish your morning shift first." };
    if (dtr.pm_time_in) return { error: "You have already timed in for the afternoon." };

    const instant = new Date();
    const { data: student } = await supabaseAdmin.from("students")
      .select("schedule_time_in, schedule_break_start, schedule_break_end, schedule_time_out")
      .eq("id", studentId).single();
    if (!student || !attendanceCheckInWindow(student, dtr.date, instant).canPm) return { error: "Afternoon Time In is outside your scheduled check-in window." };
    const now = instant.toISOString();
    const { error } = await supabaseAdmin
      .from("dtr_records")
      .update({ pm_time_in: now, updated_at: now })
      .eq("id", dtrId).in("approval_status", ["PENDING", "RESUBMITTED"]).select("id").single();

    if (error) return { error: error.message };
    revalidatePath("/student/dtr");
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}

export async function timeOutAction(dtrId: string) {
  try {
    const studentId = await getMyStudentId();
    if (!studentId) return { error: "No student profile found." };

    const { data: dtr } = await supabaseAdmin
      .from("dtr_records")
      .select("id, time_in, time_out, pm_time_in, pm_time_out, break_minutes, approval_status")
      .eq("id", dtrId)
      .eq("student_id", studentId)
      .single();

    if (!dtr) return { error: "DTR record not found." };
    if (!["PENDING", "RESUBMITTED"].includes(dtr.approval_status)) return { error: "This attendance has already been reviewed. Contact your supervisor for corrections." };

    const timeOut = new Date();
    const nowIso = timeOut.toISOString();

    if (dtr.pm_time_in && !dtr.pm_time_out) {
      // Afternoon session is open — close it (works for afternoon-only days too)
      const morningMs = dtr.time_in && dtr.time_out
        ? Math.max(0, new Date(dtr.time_out).getTime() - new Date(dtr.time_in).getTime())
        : 0;
      const afternoonMs = Math.max(0, timeOut.getTime() - new Date(dtr.pm_time_in).getTime());
      const lunchMs = dtr.time_out
        ? Math.max(0, new Date(dtr.pm_time_in).getTime() - new Date(dtr.time_out).getTime())
        : 0;
      const totalHours = (morningMs + afternoonMs) / 3_600_000;

      const { error } = await supabaseAdmin
        .from("dtr_records")
        .update({
          pm_time_out: nowIso,
          break_minutes: Math.round(lunchMs / 60_000),
          total_hours: Math.round(totalHours * 100) / 100,
          updated_at: nowIso,
        })
        .eq("id", dtrId).in("approval_status", ["PENDING", "RESUBMITTED"]).select("id").single();
      if (error) return { error: error.message };
    } else if (dtr.time_in && !dtr.time_out) {
      // Morning session is open — close it
      const { error } = await supabaseAdmin
        .from("dtr_records")
        .update({ time_out: nowIso, updated_at: nowIso })
        .eq("id", dtrId).in("approval_status", ["PENDING", "RESUBMITTED"]).select("id").single();
      if (error) return { error: error.message };
    } else if (!dtr.time_in && !dtr.pm_time_in) {
      return { error: "No time in recorded." };
    } else {
      return { error: "You have already timed out." };
    }

    revalidatePath("/student/dtr");
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}
