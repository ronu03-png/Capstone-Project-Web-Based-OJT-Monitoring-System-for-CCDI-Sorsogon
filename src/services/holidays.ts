import "server-only";
import { supabaseAdmin } from "@/lib/db/supabase";
import { getCurrentUser } from "@/lib/auth/dal";
import { hasAttendancePunches, MISSING_ATTENDANCE_NOTE } from "@/lib/attendance";
import { HOLIDAY_SETTING_PREFIX, holidayAttendanceState, mergeHolidaySettings, type HolidayEntry } from "@/lib/holidays";

export async function getHolidayEntries(companyId?: string) {
  const settings: { key: string; value: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const query = supabaseAdmin.from("system_settings").select("key, value");
    const scopedQuery = companyId
      ? query.or(`key.like.${HOLIDAY_SETTING_PREFIX}reference:*,key.like.${HOLIDAY_SETTING_PREFIX}${companyId}:*`)
      : query.like("key", `${HOLIDAY_SETTING_PREFIX}%`);
    const { data, error } = await scopedQuery.order("key").range(from, from + 999);
    if (error) throw new Error("Could not load the holiday calendar.");
    settings.push(...(data ?? []));
    if (!data || data.length < 1000) return mergeHolidaySettings(settings);
  }
}

export async function getHolidayCalendarData() {
  const user = await getCurrentUser();
  if (!["ADMIN", "SUPERVISOR"].includes(user.role)) throw new Error("Calendar access is limited to Admin and Supervisor accounts.");
  const entries = await getHolidayEntries();
  let companyQuery = supabaseAdmin.from("companies").select("id, name, is_school_placement").order("name");
  if (user.role === "SUPERVISOR") {
    const [{ data: students, error }, { data: account, error: accountError }] = await Promise.all([
      supabaseAdmin.from("students").select("company_id").eq("supervisor_id", user.id).eq("archived", false),
      supabaseAdmin.from("users").select("company_id").eq("id", user.id).single(),
    ]);
    if (error || accountError) throw new Error("Could not load assigned companies.");
    const ids = [...new Set([...(students ?? []).map((student) => student.company_id), account?.company_id].filter((id): id is string => !!id))];
    companyQuery = companyQuery.in("id", ids);
  }
  const { data: companies, error } = await companyQuery;
  if (error) throw new Error("Could not load companies.");
  const ids = new Set((companies ?? []).map((company) => company.id));
  return { role: user.role, companies: companies ?? [], entries: entries.filter((entry) => user.role === "ADMIN" || !entry.companyId || ids.has(entry.companyId)) };
}

/** Calendar edits only reclassify unreviewed records without any attendance punches.
 * They never approve records, rewrite actual attendance, or change completed hours.
 */
export async function reconcileHolidayDtrs(entries: HolidayEntry[], dates: string[], companyId?: string) {
  if (!dates.length) return;
  for (let from = 0; ; from += 1000) {
    let query = supabaseAdmin.from("dtr_records")
      .select("id, student_id, date, status, remarks, time_in, time_out, pm_time_in, pm_time_out, student:students!inner(company_id)")
      .in("date", dates).in("approval_status", ["PENDING", "RESUBMITTED"])
      .in("status", ["ABSENT", "HOLIDAY"])
      .is("time_in", null).is("time_out", null).is("pm_time_in", null).is("pm_time_out", null)
      .order("id").range(from, from + 999);
    if (companyId) query = query.eq("student.company_id", companyId);
    const { data, error } = await query;
    if (error) throw new Error("Could not update holiday attendance. Please retry the calendar change.");
    for (const record of data ?? []) {
      if (hasAttendancePunches(record) || (record.status !== "HOLIDAY" && !record.remarks?.startsWith("System-generated:"))) continue;
      const student = Array.isArray(record.student) ? record.student[0] : record.student;
      const state = holidayAttendanceState(entries, student?.company_id ?? null, record.date);
      const status = state.holiday ? "HOLIDAY" as const : "ABSENT" as const;
      const remarks = state.remarks ?? MISSING_ATTENDANCE_NOTE;
      if (record.status === status && record.remarks === remarks) continue;
      const { error: updateError } = await supabaseAdmin.from("dtr_records").update({ status, remarks, total_hours: 0 })
        .eq("id", record.id).in("approval_status", ["PENDING", "RESUBMITTED"])
        .in("status", ["ABSENT", "HOLIDAY"])
        .is("time_in", null).is("time_out", null).is("pm_time_in", null).is("pm_time_out", null);
      if (updateError) throw new Error("Could not update holiday attendance. Please retry the calendar change.");
    }
    if (!data || data.length < 1000) break;
  }
}
