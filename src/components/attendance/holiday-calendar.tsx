"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { CALAMITY_SUSPENSION_LABEL, canManageHolidayCompany, getHolidayPolicy, HOLIDAY_SOURCE, type HolidayEntry } from "@/lib/holidays";
import { saveHolidayAction } from "@/lib/actions/holidays";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Props = { entries: HolidayEntry[]; today: string } & (
  | { role: string; companies: { id: string; name: string; is_school_placement: boolean }[]; studentPlacement?: never }
  | { studentPlacement: { id: string; name: string }; role?: never; companies?: never }
);
const dateLabel = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-PH", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

function studentStatus(policy: HolidayEntry) {
  if (policy.workSuspended) return "Work suspended";
  if (!policy.companyId && policy.observed === false) return "Reference working day";
  if (!policy.companyId || policy.observed === null) return "Awaiting company confirmation";
  return policy.observed ? "No work · Company holiday" : "Working day";
}

function StudentCalendarDetails({ selected, policy, closures, onSelect }: {
  selected: string;
  policy: HolidayEntry | null;
  closures: HolidayEntry[];
  onSelect: (date: string) => void;
}) {
  return (
    <div className="space-y-5">
      <div aria-live="polite" className="rounded-xl border bg-card p-4">
        <h3 className="text-sm font-semibold">{dateLabel(selected)}</h3>
        {policy ? (
          <>
            <p className="mt-2 wrap-anywhere text-sm font-medium">{policy.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">{studentStatus(policy)}</p>
          </>
        ) : <p className="mt-2 text-sm text-muted-foreground">No calendar entry for this date.</p>}
      </div>
      <div>
        <h3 className="text-sm font-semibold">No-work days this month</h3>
        {closures.length ? (
          <ul className="mt-2 divide-y">
            {closures.map((entry) => (
              <li key={entry.date}>
                <button type="button" onClick={() => onSelect(entry.date)} aria-label={`${dateLabel(entry.date)}, ${entry.name}, ${studentStatus(entry)}`}
                  className="flex w-full cursor-pointer items-start gap-3 rounded-md px-1 py-2.5 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring">
                  <span aria-hidden="true" className={cn("min-w-8 rounded-md px-1 py-1 text-center text-xs font-semibold tabular-nums", entry.workSuspended ? "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200" : "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200")}>{Number(entry.date.slice(-2))}</span>
                  <span className="min-w-0 wrap-anywhere text-sm">{entry.name}<span className="block text-xs text-muted-foreground">{entry.workSuspended ? "Work suspended" : "Company holiday"}</span></span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-muted-foreground">No company closures have been confirmed for this month.</p>}
      </div>
    </div>
  );
}

function HolidayEditor({ date, companyId, entries, companyName }: { date: string; companyId: string; entries: HolidayEntry[]; companyName: string }) {
  const router = useRouter();
  const policy = getHolidayPolicy(entries, companyId || null, date);
  const override = entries.find((entry) => entry.companyId === companyId && entry.date === date);
  const [name, setName] = useState(policy?.name ?? "");
  const [decision, setDecision] = useState(companyId ? (policy?.companyId ? policy.workSuspended ? "suspended" : policy.observed ? "observed" : "working" : "") : "reference");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  function save(reset = false) {
    const form = new FormData();
    form.set("date", date); form.set("companyId", companyId); form.set("name", reset ? policy?.name || "Company holiday" : name);
    form.set("decision", reset ? "reset" : decision);
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await saveHolidayAction(form);
        if (result.error) setMessage({ text: result.error, error: true });
        else {
          setMessage({ text: reset ? "Company choice reset." : "Calendar saved. Pending attendance updated." });
          if (reset) {
            setDecision("");
            setName(getHolidayPolicy(entries, null, date)?.name ?? "");
          }
        }
        router.refresh();
      } catch { setMessage({ text: "Could not save. Check your connection and try again.", error: true }); }
    });
  }

  return (
    <form onSubmit={(event) => { event.preventDefault(); save(); }} className="space-y-4">
      <div>
        <h3 className="font-semibold">{dateLabel(date)}</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{companyName}</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="calendar-holiday-name">{decision === "suspended" ? "Reason for suspension" : "Calendar entry name"}</Label>
        <Input id="calendar-holiday-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required placeholder={decision === "suspended" ? "e.g. Typhoon or earthquake" : "e.g. Local foundation day"} />
      </div>
      {companyId ? (
        <div className="space-y-2">
          <Label htmlFor="calendar-observance">Company observance</Label>
          <select id="calendar-observance" value={decision} onChange={(event) => setDecision(event.target.value)} required className="h-10 w-full rounded-md border bg-card px-3 text-sm">
            <option value="" disabled>Choose for this company</option>
            <option value="observed">Holiday observed - no work</option>
            <option value="suspended">{CALAMITY_SUSPENSION_LABEL}</option>
            <option value="working">Working day - attendance required</option>
          </select>
          <p className="text-xs leading-relaxed text-muted-foreground">Applies to students assigned to this company. Holidays and work suspensions add no OJT hours.</p>
        </div>
      ) : <p className="text-xs leading-relaxed text-muted-foreground">Reference dates do not assume every company is closed. Select a company to confirm its observance.</p>}
      {message && <p role={message.error ? "alert" : "status"} className={cn("text-sm", message.error ? "text-destructive" : "text-green-700 dark:text-green-400")}>{message.text}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending || (!!companyId && !decision)} size="sm">{pending && <Loader2 className="mr-1 size-4 animate-spin" />}Save Calendar</Button>
        {companyId && override && <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => save(true)}>Reset Choice</Button>}
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">Only pending records without check-ins are updated. Reviewed records stay unchanged; DTR approval remains with the assigned supervisor.</p>
    </form>
  );
}

export function HolidayCalendar({ role, companies = [], studentPlacement, entries, today }: Props) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const [selectedCompanyId, setCompanyId] = useState(companies[0]?.id ?? "");
  const companyId = studentPlacement?.id ?? selectedCompanyId;
  const [year, monthNumber] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, monthNumber - 1, 1));
  const offset = first.getUTCDay();
  const days = Array.from({ length: 42 }, (_, index) => new Date(Date.UTC(year, monthNumber - 1, index - offset + 1)).toISOString().slice(0, 10));
  const companyName = studentPlacement?.name ?? companies.find((company) => company.id === companyId)?.name ?? "Reference calendar";
  const editable = !!role && canManageHolidayCompany(role, companies, companyId || null);
  const selectedPolicy = getHolidayPolicy(entries, companyId || null, selected);
  const monthLabel = first.toLocaleDateString("en-PH", { month: "long", year: "numeric", timeZone: "UTC" });
  const monthClosures = studentPlacement ? entries.filter((entry) =>
    entry.companyId === studentPlacement.id && entry.observed === true && entry.date.startsWith(`${month}-`)
  ) : [];

  function moveMonth(change: number) {
    const next = new Date(Date.UTC(year, monthNumber - 1 + change, 1)).toISOString().slice(0, 10);
    setMonth(next.slice(0, 7)); setSelected(next);
  }

  return (
    <Card className="gap-0 overflow-hidden">
      <div className={cn("flex flex-col justify-between gap-4 border-b px-5 py-4 sm:flex-row sm:items-center", studentPlacement && "bg-linear-to-r from-primary/10 to-transparent")}>
        <div>
          <h2 className="flex items-center gap-2 font-semibold"><CalendarDays className={cn("shrink-0 text-primary", studentPlacement ? "size-5" : "size-4")} aria-hidden="true" />{studentPlacement ? "Company Calendar" : "Holiday and Work Suspension Calendar"}</h2>
          <p className={cn("mt-1 text-muted-foreground", studentPlacement ? "wrap-anywhere text-sm" : "text-xs")}>{studentPlacement ? companyName : role === "ADMIN" ? "View company schedules. Manage holidays for School/CCDI placements." : "Record holidays and work suspensions for each company."}</p>
        </div>
        {!studentPlacement && <div className="min-w-0 sm:max-w-sm sm:flex-1">
          <Label htmlFor="calendar-company" className="sr-only">Calendar company</Label>
          <select id="calendar-company" value={companyId} onChange={(event) => setCompanyId(event.target.value)} className="h-10 w-full rounded-md border bg-card px-3 text-sm">
            {role === "ADMIN" && <option value="">Reference dates (view only)</option>}
            {companies.map((company) => <option key={company.id} value={company.id}>{company.name}{role === "ADMIN" ? company.is_school_placement ? " (School/CCDI)" : " (View only)" : ""}</option>)}
            {role !== "ADMIN" && companies.length === 0 && <option value="">No assigned company</option>}
          </select>
        </div>}
      </div>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_310px]">
        <div className="min-w-0 p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold" aria-live="polite">{monthLabel}</h3>
            <div className="flex items-center gap-1">
              <Button type="button" variant="ghost" size="icon" onClick={() => moveMonth(-1)} aria-label="Previous month"><ChevronLeft /></Button>
              <Button type="button" variant="outline" size="sm" onClick={() => { setMonth(today.slice(0, 7)); setSelected(today); }}>Today</Button>
              <Button type="button" variant="ghost" size="icon" onClick={() => moveMonth(1)} aria-label="Next month"><ChevronRight /></Button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <div className="py-2" key={day}>{day}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((date) => {
              const policy = getHolidayPolicy(entries, companyId || null, date);
              const outside = date.slice(0, 7) !== month;
              const label = policy ? studentPlacement ? studentStatus(policy) : policy.workSuspended ? CALAMITY_SUSPENSION_LABEL : policy.observed === true ? "Observed holiday" : policy.observed === false ? "Working day" : "Needs company confirmation" : "";
              return (
                <button key={date} type="button" disabled={outside} onClick={() => setSelected(date)} aria-pressed={selected === date}
                  aria-label={`${dateLabel(date)}${policy ? `, ${policy.name}, ${label}` : ""}`} aria-current={date === today ? "date" : undefined}
                  title={policy ? `${policy.name} - ${label}` : dateLabel(date)}
                  className={cn("flex min-h-14 min-w-0 flex-col items-start gap-1 rounded-lg border border-transparent p-2 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring sm:min-h-18", outside && "opacity-25", policy && (policy.workSuspended ? "bg-violet-50 text-violet-900 dark:bg-violet-950/40 dark:text-violet-200" : policy.observed === true ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200" : policy.observed === false ? "bg-blue-50 text-blue-900 dark:bg-blue-950/40 dark:text-blue-200" : "bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"), selected === date && "border-primary ring-1 ring-primary", date === today && "font-bold")}>
                  <span>{Number(date.slice(-2))}</span>
                  {policy && <><span className="size-1.5 rounded-full bg-current sm:hidden" /><span className="hidden w-full truncate text-[10px] sm:block">{policy.name}</span></>}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-emerald-500" />{studentPlacement ? "Holiday · No work" : "Holiday observed"}</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-blue-500" />{studentPlacement ? "Working day / reference only" : "Working day"}</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-violet-500" />Work suspended</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-amber-500" />{studentPlacement ? "Awaiting confirmation" : "Confirm observance"}</span>
          </div>
          {!studentPlacement && <p className="mt-3 text-xs leading-relaxed text-muted-foreground">2026 reference: <a href={HOLIDAY_SOURCE} target="_blank" rel="noopener noreferrer" className="underline">Proclamation 1006</a>. Add local holidays, Eid dates, and later declarations as confirmed. Other years require their own dates.</p>}
        </div>
        <div className="border-t bg-muted/20 p-5 lg:border-t-0 lg:border-l">
          {studentPlacement ? <StudentCalendarDetails selected={selected} policy={selectedPolicy} closures={monthClosures} onSelect={setSelected} /> : editable ? <HolidayEditor key={`${companyId}:${selected}`} date={selected} companyId={companyId} entries={entries} companyName={companyName} /> : <div className="space-y-4">
            <div><h3 className="font-semibold">{dateLabel(selected)}</h3><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{companyName}</p></div>
            <span className="inline-block rounded-md border bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">View only</span>
            <dl className="space-y-3 text-sm">
              <div><dt className="text-xs text-muted-foreground">{selectedPolicy?.workSuspended ? "Reason for suspension" : "Calendar entry name"}</dt><dd className="mt-1">{selectedPolicy?.name ?? ""}</dd></div>
              <div><dt className="text-xs text-muted-foreground">{companyId ? "Company observance" : "Reference date"}</dt><dd className="mt-1">{companyId && selectedPolicy?.companyId === companyId ? selectedPolicy.workSuspended ? CALAMITY_SUSPENSION_LABEL : selectedPolicy.observed ? "Holiday observed — no work" : "Working day — attendance required" : companyId ? "No company decision recorded" : "Reference only; each placement confirms its schedule"}</dd></div>
            </dl>
            <p className="text-xs leading-relaxed text-muted-foreground">{role === "ADMIN" ? companyId ? "This external company's assigned supervisor manages its working days and holidays. Admins can edit calendars only for placements marked School/CCDI in Companies." : "Reference holidays are view-only. Select a School/CCDI placement to manage its own calendar." : "Company observance becomes available once a company is assigned to you or your students."}</p>
          </div>}
        </div>
      </div>
    </Card>
  );
}
