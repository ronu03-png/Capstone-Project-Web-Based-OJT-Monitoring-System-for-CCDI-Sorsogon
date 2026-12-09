import { attendanceDate } from "@/lib/attendance";
import { getHolidayCalendarData } from "@/services/holidays";
import { HolidayCalendar } from "./holiday-calendar";
import { Card } from "@/components/ui/card";

export async function HolidayCalendarSection() {
  let data: Awaited<ReturnType<typeof getHolidayCalendarData>> | null = null;
  try {
    data = await getHolidayCalendarData();
  } catch {
    // Handle data retrieval failures without hiding errors inside child rendering.
  }
  if (!data) return <Card className="p-5"><h2 className="font-semibold">Holiday Calendar</h2><p role="alert" className="text-sm text-muted-foreground">The calendar could not be loaded. Refresh to try again.</p></Card>;
  return <HolidayCalendar {...data} today={attendanceDate()} />;
}
