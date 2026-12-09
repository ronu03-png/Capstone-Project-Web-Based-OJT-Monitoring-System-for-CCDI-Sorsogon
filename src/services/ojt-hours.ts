import "server-only";
import { OFFICIAL_DTR_FILTER } from "@/lib/attendance";
import { supabaseAdmin } from "@/lib/db/supabase";
import { approvedDtrHours } from "@/lib/ojt-hours";

export async function getHoursRecords(studentIds: string[], approvedOnly = false) {
  if (!studentIds.length) return [];
  const records = [];
  // Paginate explicitly: Supabase's default row cap must not truncate OJT totals.
  for (let from = 0; ; from += 1000) {
    let query = supabaseAdmin.from("dtr_records")
      .select("id, student_id, date, total_hours, approval_status, status, time_in, time_out, pm_time_in, pm_time_out")
      .in("student_id", [...new Set(studentIds)]);
    if (approvedOnly) query = query.in("approval_status", ["SUPERVISOR_APPROVED", "ADMIN_APPROVED"]).or(OFFICIAL_DTR_FILTER);
    const { data, error } = await query.order("id").range(from, from + 999);
    if (error) throw new Error("Could not verify rendered OJT hours: " + error.message);
    records.push(...(data ?? []));
    if (!data || data.length < 1000) return records;
  }
}

export async function getApprovedHoursRecords(studentIds: string[]) {
  return getHoursRecords(studentIds, true);
}

export async function withVerifiedCompletedHours<T extends { id: string; completed_hours: number }>(students: T[]) {
  const records = await getApprovedHoursRecords(students.map((student) => student.id));
  return students.map((student) => ({ ...student, completed_hours: approvedDtrHours(records, student.id) }));
}
