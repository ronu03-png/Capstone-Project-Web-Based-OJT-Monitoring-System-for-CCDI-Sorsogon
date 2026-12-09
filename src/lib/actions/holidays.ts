"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/dal";
import { supabaseAdmin } from "@/lib/db/supabase";
import { auditApproval } from "@/lib/workflow";
import { canManageHolidayCompany, holidayKey, validCalendarDate, type HolidayEntry } from "@/lib/holidays";
import { getHolidayCalendarData, getHolidayEntries, reconcileHolidayDtrs } from "@/services/holidays";

export async function saveHolidayAction(form: FormData): Promise<{ success?: boolean; error?: string }> {
  try {
    const user = await getCurrentUser();
    const context = await getHolidayCalendarData();
    const date = String(form.get("date") ?? "");
    const name = String(form.get("name") ?? "").trim();
    const companyId = String(form.get("companyId") ?? "") || null;
    const decision = String(form.get("decision") ?? "");
    if (!canManageHolidayCompany(user.role, context.companies, companyId)) return { error: user.role === "ADMIN" ? "External company and reference calendars are view-only. Admins may manage only School/CCDI placements." : "You can only change holidays for your assigned companies." };
    if (companyId && !context.companies.some((company) => company.id === companyId)) return { error: "Company not found." };
    if (!validCalendarDate(date) || !name || name.length > 120 || !["observed", "suspended", "working", "reference", "reset"].includes(decision)) return { error: "Enter a valid date, calendar entry name, and company observance." };
    if (companyId && decision === "reference") return { error: "Choose a company observance option." };
    if (!companyId && decision !== "reference") return { error: "Choose a company to set whether a holiday is observed." };
    const key = holidayKey(date, companyId);
    if (decision === "reset") {
      const { error } = await supabaseAdmin.from("system_settings").delete().eq("key", key);
      if (error) throw error;
    } else {
      const entry: HolidayEntry = { date, name, companyId, observed: companyId ? decision === "observed" || decision === "suspended" : null, ...(decision === "suspended" ? { workSuspended: true } : {}) };
      const { error } = await supabaseAdmin.from("system_settings").upsert({ key, value: JSON.stringify(entry), description: "OJT holiday calendar", updated_by_id: user.id, updated_at: new Date().toISOString() }, { onConflict: "key" });
      if (error) throw error;
    }
    await reconcileHolidayDtrs(await getHolidayEntries(), [date], companyId!);
    await auditApproval({ userId: user.id, action: "HOLIDAY_CALENDAR_UPDATED", description: `${name}: ${date}, ${decision}${companyId ? `, company ${companyId}` : " (reference)"}`, entityType: "holiday_calendar", entityId: key });
    revalidatePath("/admin/dtr-monitoring", "layout");
    revalidatePath("/supervisor/dtr-approval");
    revalidatePath("/supervisor/dashboard");
    revalidatePath("/student/dtr");
    revalidatePath("/student/ojt");
    return { success: true };
  } catch {
    return { error: "Could not save the holiday calendar or refresh pending attendance. Please retry." };
  }
}
