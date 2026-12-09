export type HolidayEntry = {
  date: string;
  name: string;
  companyId: string | null;
  observed: boolean | null;
  source?: string;
  workSuspended?: true;
};

export const CALAMITY_SUSPENSION_LABEL = "Work suspended due to calamity";

export function isCalamitySuspension(remarks: string | null | undefined) {
  return remarks?.startsWith(`${CALAMITY_SUSPENSION_LABEL}: `) ?? false;
}

export const HOLIDAY_SETTING_PREFIX = "ojt-holiday:";
export const HOLIDAY_SOURCE = "https://lawphil.net/executive/proc/proc2025/pdf/proc_1006_2025.pdf";

// Proclamation 1006. Eid dates and subsequent/local proclamations are added
// separately after confirmation. These dates do NOT assume company closure.
export const REFERENCE_HOLIDAYS: HolidayEntry[] = [
  ["2026-01-01", "New Year's Day"],
  ["2026-02-17", "Chinese New Year"],
  ["2026-02-25", "EDSA People Power Anniversary (special working day)"],
  ["2026-04-02", "Maundy Thursday"],
  ["2026-04-03", "Good Friday"],
  ["2026-04-04", "Black Saturday"],
  ["2026-04-09", "Araw ng Kagitingan"],
  ["2026-05-01", "Labor Day"],
  ["2026-06-12", "Independence Day"],
  ["2026-08-21", "Ninoy Aquino Day"],
  ["2026-08-31", "National Heroes Day"],
  ["2026-11-01", "All Saints' Day"],
  ["2026-11-02", "All Souls' Day"],
  ["2026-11-30", "Bonifacio Day"],
  ["2026-12-08", "Feast of the Immaculate Conception of Mary"],
  ["2026-12-24", "Christmas Eve"],
  ["2026-12-25", "Christmas Day"],
  ["2026-12-30", "Rizal Day"],
  ["2026-12-31", "Last Day of the Year"],
].map(([date, name]) => ({ date, name, companyId: null, observed: date === "2026-02-25" ? false : null, source: HOLIDAY_SOURCE }));

export function validCalendarDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`))
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

export function holidayKey(date: string, companyId: string | null) {
  return `${HOLIDAY_SETTING_PREFIX}${companyId ?? "reference"}:${date}`;
}

export function mergeHolidaySettings(settings: { key: string; value: string }[]) {
  const entries = new Map(REFERENCE_HOLIDAYS.map((entry) => [holidayKey(entry.date, entry.companyId), entry]));
  for (const setting of settings) {
    const entry: unknown = JSON.parse(setting.value);
    if (!entry || typeof entry !== "object") throw new Error("Invalid holiday calendar entry.");
    const value = entry as Record<string, unknown>;
    if (typeof value.date !== "string" || !validCalendarDate(value.date) || typeof value.name !== "string" || !value.name.trim()
      || !(value.companyId === null || typeof value.companyId === "string")
      || !(value.observed === null || typeof value.observed === "boolean")
      || (value.workSuspended !== undefined && !(value.workSuspended === true && value.companyId && value.observed === true))
      || setting.key !== holidayKey(value.date, value.companyId as string | null)) throw new Error("Invalid holiday calendar entry.");
    entries.set(setting.key, value as HolidayEntry);
  }
  return [...entries.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function getHolidayPolicy(entries: HolidayEntry[], companyId: string | null, date: string) {
  return (companyId ? entries.find((entry) => entry.date === date && entry.companyId === companyId) : undefined)
    ?? entries.find((entry) => entry.date === date && entry.companyId === null) ?? null;
}

export function holidayAttendanceState(entries: HolidayEntry[], companyId: string | null, date: string) {
  const policy = getHolidayPolicy(entries, companyId, date);
  return {
    holiday: !!policy && policy.observed !== false,
    policy,
    remarks: policy && policy.observed !== false
      ? policy.workSuspended
        ? `${CALAMITY_SUSPENSION_LABEL}: ${policy.name}. Awaiting supervisor verification; 0 OJT hours.`
        : `System-generated: ${policy.name} - ${policy.observed ? "company observes this holiday" : "company observance needs confirmation"}. Awaiting supervisor verification; 0 OJT hours.`
      : null,
  };
}

export function canManageHolidayCompany(role: string, permittedCompanies: { id: string; is_school_placement: boolean }[], companyId: string | null) {
  if (!companyId) return false;
  const company = permittedCompanies.find((entry) => entry.id === companyId);
  if (!company) return false;
  return role === "SUPERVISOR" || (role === "ADMIN" && company.is_school_placement === true);
}
