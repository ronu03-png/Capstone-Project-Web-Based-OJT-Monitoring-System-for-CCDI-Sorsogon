import { CalendarDays } from "lucide-react";
import { HolidayCalendar } from "@/components/attendance/holiday-calendar";
import { Card } from "@/components/ui/card";
import { attendanceDate } from "@/lib/attendance";
import { getHolidayEntries } from "@/services/holidays";
import type { HolidayEntry } from "@/lib/holidays";

export function StudentCalendarPlaceholder({ message, error = false }: { message: string; error?: boolean }) {
  return (
    <Card className="gap-1 p-5">
      <h2 className="flex items-center gap-2 font-semibold"><CalendarDays className="size-5 text-primary" aria-hidden="true" />Company Calendar</h2>
      <p role={error ? "alert" : "status"} className="text-sm text-muted-foreground">{message}</p>
    </Card>
  );
}

export async function StudentCompanyCalendar({ companyId, companyName }: { companyId: string | null; companyName: string | null }) {
  if (!companyId) {
    return <StudentCalendarPlaceholder message="Your calendar will appear once a company is assigned to your OJT profile." />;
  }

  let entries: HolidayEntry[];
  try {
    entries = await getHolidayEntries(companyId);
  } catch {
    return <StudentCalendarPlaceholder message="The company calendar could not load. Refresh to try again." error />;
  }

  return <HolidayCalendar studentPlacement={{ id: companyId, name: companyName || "Assigned company" }} entries={entries} today={attendanceDate()} />;
}
