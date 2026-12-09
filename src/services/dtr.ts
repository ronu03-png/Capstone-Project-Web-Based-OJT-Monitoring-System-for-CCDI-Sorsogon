import { getHolidayEntries, reconcileHolidayDtrs } from "@/services/holidays";
import { holidayAttendanceState } from "@/lib/holidays";
import "server-only";
import { getApprovedHoursRecords } from "@/services/ojt-hours";
import { approvedDtrHours } from "@/lib/ojt-hours";
import { supabaseAdmin } from "@/lib/db/supabase";
import type { Database } from "@/lib/db/database.types";

import { attendanceDate, attendanceShiftEnd, hasAttendancePunches, isUnverifiedAbsence, missingAttendanceDates, MISSING_ATTENDANCE_NOTE } from "@/lib/attendance";

type DtrUpdate = Database["public"]["Tables"]["dtr_records"]["Update"];

export async function getDtrRecords(studentId: string) {
  const { data, error } = await supabaseAdmin
    .from("dtr_records")
    .select("*")
    .eq("student_id", studentId)
    .order("date", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getDtrRecordById(id: string) {
  const { data, error } = await supabaseAdmin
    .from("dtr_records")
    .select("*")
    .eq("id", id)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function getStudentDtrSummary(studentId: string) {
  const { data, error } = await supabaseAdmin
    .from("dtr_records")
    .select("status, total_hours, approval_status, time_in, time_out, pm_time_in, pm_time_out")
    .eq("student_id", studentId);
  if (error) throw new Error(error.message);

  const records = data ?? [];
  // Only supervisor-approved records count toward official rendered hours
  const approved = await getApprovedHoursRecords([studentId]);
  return {
    totalHours: approvedDtrHours(approved, studentId),
    presentCount: records.filter((r) => r.status === "PRESENT").length,
    lateCount: records.filter((r) => r.status === "LATE").length,
    absentCount: records.filter((r) => r.status === "ABSENT" && !isUnverifiedAbsence(r)).length,
    excusedCount: records.filter((r) => r.status === "EXCUSED").length,
    unverifiedAbsenceCount: records.filter(isUnverifiedAbsence).length,
    recordCount: records.filter(hasAttendancePunches).length,
  };
}

const AUTO_CLOSE_NOTE = "Intern's unable to check-out in time";
const AUTO_CLOSE_GRACE_MS = 60 * 60 * 1000; // 1 hour past scheduled shift end

function shiftEndDatetime(dateStr: string, timeStr: string | null, fallback: string): Date {
  return attendanceShiftEnd(dateStr, timeStr || fallback) ?? new Date(NaN);
}

/**
 * Lazily auto-closes DTR punches that were left open more than 1 hour
 * past the scheduled shift end. Runs on page loads so records close even
 * when the student forgets to time out.
 */
export async function autoCloseStaleDtrRecords() {
  try {
    const { data: openRecords, error } = await supabaseAdmin
      .from("dtr_records")
      .select("id, student_id, date, time_in, time_out, pm_time_in, pm_time_out, remarks, approval_status")
      .in("approval_status", ["PENDING", "RESUBMITTED"])
      .or("and(time_in.not.is.null,time_out.is.null),and(pm_time_in.not.is.null,pm_time_out.is.null)");

    if (error || !openRecords?.length) return;

    const studentIds = [...new Set(openRecords.map((r) => r.student_id))];
    const { data: students } = await supabaseAdmin
      .from("students")
      .select("id, schedule_break_start, schedule_time_out")
      .in("id", studentIds);
    const schedMap = new Map((students ?? []).map((s) => [s.id, s]));

    const now = Date.now();

    for (const rec of openRecords) {
      const sched = schedMap.get(rec.student_id);
      const updates: DtrUpdate = {};
      let closed = false;

      // Morning punch left open past scheduled morning end + 1hr
      if (rec.time_in && !rec.time_out) {
        const end = shiftEndDatetime(rec.date, sched?.schedule_break_start ?? null, "12:00");
        if (now > end.getTime() + AUTO_CLOSE_GRACE_MS) {
          updates.time_out = end.toISOString();
          closed = true;
        }
      }

      // Afternoon punch left open past scheduled afternoon end + 1hr
      if (rec.pm_time_in && !rec.pm_time_out) {
        const end = shiftEndDatetime(rec.date, sched?.schedule_time_out ?? null, "17:00");
        if (now > end.getTime() + AUTO_CLOSE_GRACE_MS) {
          updates.pm_time_out = end.toISOString();
          closed = true;
        }
      }

      if (!closed) continue;

      // Recompute total hours with whatever punches now exist
      const timeInDate = rec.time_in ? new Date(rec.time_in) : null;
      const timeOutIso = (updates.time_out as string | undefined) ?? rec.time_out;
      const pmInDate = rec.pm_time_in ? new Date(rec.pm_time_in) : null;
      const pmOutIso = (updates.pm_time_out as string | undefined) ?? rec.pm_time_out;

      const morningMs = timeInDate && timeOutIso ? Math.max(0, new Date(timeOutIso).getTime() - timeInDate.getTime()) : 0;
      const afternoonMs = pmInDate && pmOutIso ? Math.max(0, new Date(pmOutIso).getTime() - pmInDate.getTime()) : 0;
      updates.total_hours = Math.round(((morningMs + afternoonMs) / 3_600_000) * 100) / 100;

      if (pmInDate && timeOutIso) {
        updates.break_minutes = Math.max(0, Math.round((pmInDate.getTime() - new Date(timeOutIso).getTime()) / 60_000));
      }

      updates.remarks = rec.remarks ? `${rec.remarks}; ${AUTO_CLOSE_NOTE}` : AUTO_CLOSE_NOTE;
      updates.updated_at = new Date(now).toISOString();

      await supabaseAdmin.from("dtr_records").update(updates).eq("id", rec.id);
    }
  } catch {
    // Background housekeeping — never break the page load
  }
}

const ABSENT_LOOKBACK_DAYS = 7;

/**
 * Lazily flags days where the student never checked in at all.
 * Creates a zero-hour system-generated ABSENT or HOLIDAY + PENDING record, displayed
 * as an unverified absence, which the supervisor confirms
 * as either "Absent" or "Unable to Check In" (excused).
 * Weekdays only, bounded lookback, respects the student's start date.
 */
export async function autoFlagAbsentDtrDays() {
  try {
    const { data: students, error } = await supabaseAdmin
      .from("students")
      .select("id, company_id, start_date, actual_end_date, schedule_time_out, status, archived")
      .eq("archived", false);

    if (error || !students?.length) return;

    const now = new Date();
    const candidates = students.flatMap((student) =>
      missingAttendanceDates(student, now, ABSENT_LOOKBACK_DAYS).map((date) => ({ studentId: student.id, companyId: student.company_id, date }))
    );

    if (!candidates.length) return;

    const studentIds = [...new Set(candidates.map((c) => c.studentId))];
    const dates = [...new Set(candidates.map((c) => c.date))];

    const holidays = await getHolidayEntries();
    await reconcileHolidayDtrs(holidays, [...new Set([...dates, ...holidays.map((holiday) => holiday.date).filter((date) => date <= attendanceDate(now))])]);

    const { data: existing, error: existingError } = await supabaseAdmin
      .from("dtr_records")
      .select("student_id, date")
      .in("student_id", studentIds)
      .in("date", dates);

    if (existingError) throw new Error(existingError.message);

    const existingSet = new Set((existing ?? []).map((r) => `${r.student_id}|${r.date}`));

    const toInsert = candidates
      .filter((c) => !existingSet.has(`${c.studentId}|${c.date}`))
      .map((c) => {
        const holiday = holidayAttendanceState(holidays, c.companyId, c.date);
        return {
          student_id: c.studentId,
          date: c.date,
          status: holiday.holiday ? "HOLIDAY" as const : "ABSENT" as const,
          approval_status: "PENDING" as const,
          remarks: holiday.remarks ?? MISSING_ATTENDANCE_NOTE,
          total_hours: 0,
        };
      });

    if (toInsert.length) {
      const { error: insertError } = await supabaseAdmin.from("dtr_records").upsert(toInsert, {
        onConflict: "student_id,date", ignoreDuplicates: true,
      });
      if (insertError) throw new Error(insertError.message);
    }
  } catch {
    // Background housekeeping — never break the page load
  }
}

export async function createDtrRecord(studentId: string, data: {
  date: string;
  timeIn?: string;
  timeOut?: string;
  breakMinutes?: number;
  totalHours?: number;
  status?: Database["public"]["Tables"]["dtr_records"]["Row"]["status"];
  remarks?: string;
  attachmentUrl?: string;
  attachmentName?: string;
}) {
  const { data: record, error } = await supabaseAdmin.from("dtr_records").insert({
    student_id: studentId,
    date: data.date,
    time_in: data.timeIn ?? null,
    time_out: data.timeOut ?? null,
    break_minutes: data.breakMinutes ?? 60,
    total_hours: data.totalHours ?? 0,
    status: data.status ?? "PRESENT",
    remarks: data.remarks ?? null,
    attachment_url: data.attachmentUrl ?? null,
    attachment_name: data.attachmentName ?? null,
  }).select().single();
  if (error) throw new Error(error.message);
  return record;
}
