import { SESSION_STATUS_LABELS, type AttendanceAdjustment } from "@/lib/attendance-adjustment";

export function AdjustmentHistory({ entries }: { entries?: AttendanceAdjustment[] }) {
  if (!entries?.length) return null;
  const latest = entries[entries.length - 1].verified;
  const time = (value: string | null) => value ? new Date(value).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit" }) : "No punch";
  return <div className="my-2 max-w-xl whitespace-normal text-xs">
    {latest.morning_status && latest.afternoon_status && <div className="mb-2 flex flex-wrap gap-2" aria-label="Verified session attendance">
      {([["Morning", latest.morning_status], ["Afternoon", latest.afternoon_status]] as const).map(([label, status]) => <span key={label} className={`rounded-md border px-2 py-1 font-medium ${status === "ABSENT" ? "border-destructive/20 bg-destructive/10 text-destructive" : status === "PRESENT" ? "border-status-success/20 bg-status-success-bg text-status-success" : "border-border bg-muted text-muted-foreground"}`}>{label}: {SESSION_STATUS_LABELS[status]}</span>)}
    </div>}
    <details className="rounded-lg border border-primary/20 bg-primary/5 p-3">
    <summary className="cursor-pointer font-medium text-primary">Verified attendance adjustment ({entries.length})</summary>
    {entries.map((entry, index) => <div key={`${entry.adjusted_at}-${index}`} className="mt-3 space-y-1 text-foreground">
      <p className="font-medium">{entry.reviewer_name} · {new Date(entry.adjusted_at).toLocaleString("en-PH", { timeZone: "Asia/Manila" })} (PH)</p>
      <p>Reason: {entry.reason}</p>
      {entry.verified.morning_status && entry.verified.afternoon_status && <p>Morning: {SESSION_STATUS_LABELS[entry.verified.morning_status]} · Afternoon: {SESSION_STATUS_LABELS[entry.verified.afternoon_status]}</p>}
      <p className="text-muted-foreground">Before: {time(entry.before.time_in)} – {time(entry.before.time_out)} / {time(entry.before.pm_time_in)} – {time(entry.before.pm_time_out)} · {entry.before.total_hours} hrs · {entry.before.status}</p>
      <p>Verified: {time(entry.verified.time_in)} – {time(entry.verified.time_out)} / {time(entry.verified.pm_time_in)} – {time(entry.verified.pm_time_out)} · {entry.verified.total_hours} hrs</p>
    </div>)}
    </details>
  </div>;
}
