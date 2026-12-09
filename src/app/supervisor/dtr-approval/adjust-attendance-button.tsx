"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { calculateVerifiedAttendance, SESSION_STATUS_LABELS, type VerifiedTimes, type SessionStatus } from "@/lib/attendance-adjustment";
import { adjustVerifiedAttendanceAction } from "./actions";

export function AdjustAttendanceButton({ record, disabled }: { record: VerifiedTimes & { id: string; rawDate: string; version: string; studentName: string }; disabled?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const keys = ["time_in", "time_out", "pm_time_in", "pm_time_out"] as const;
  const [values, setValues] = useState(() => keys.map((key) => record[key] ? new Date(new Date(record[key]!).getTime() + 8 * 3_600_000).toISOString().slice(11, 16) : ""));
  const [sessions, setSessions] = useState<(SessionStatus | "")[]>(() => [record.time_in || record.time_out ? "PRESENT" : "", record.pm_time_in || record.pm_time_out ? "PRESENT" : ""]);
  const nonWorkingMessages = {
    ABSENT: "Marked absent for this session. No OJT hours credited.",
    EXCUSED: "Excused for this session. No OJT hours credited.",
    NOT_SCHEDULED: "No shift scheduled for this session. Not counted as an absence.",
  };
  let preview = "Choose both session statuses, enter times for any present session, and provide a reason.";
  let valid = false;
  try {
    preview = `${calculateVerifiedAttendance(record.rawDate, values, reason, new Date(), { morning: sessions[0], afternoon: sessions[1] }).total_hours.toFixed(2)} verified OJT hours`;
    valid = true;
  } catch { /* Server repeats all validation. */ }
  return <>
    <Button size="sm" variant="outline" disabled={disabled} onClick={() => { setError(""); setOpen(true); }}>Verify Working Times</Button>
    <Dialog open={open} onOpenChange={(value) => { if (!pending) setOpen(value); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Verified Attendance Adjustment</DialogTitle><DialogDescription>{record.studentName} · {new Date(`${record.rawDate}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "2-digit", year: "numeric", timeZone: "UTC" })}. Verify morning and afternoon separately.</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault(); setError("");
          const form = new FormData(event.currentTarget);
          form.set("id", record.id); form.set("version", record.version);
          startTransition(async () => {
            try {
              const result = await adjustVerifiedAttendanceAction(form);
              if (result.error) setError(result.error);
              else { setOpen(false); if (result.warning) toast.warning(result.warning); else toast.success("Verified attendance approved. Credited hours updated."); router.refresh(); }
            } catch { setError("Could not save. Refresh to check the record before retrying."); }
          });
        }}>
          <fieldset disabled={pending} className="space-y-4">
            {["Morning", "Afternoon"].map((label, sessionIndex) => {
              const status = sessions[sessionIndex];
              return <fieldset key={label} className="space-y-3 rounded-lg border bg-background/40 p-3">
              <legend className="px-1 text-sm font-semibold">{label} attendance</legend>
              <label className="block space-y-1 text-sm font-medium">Status *<select name={sessionIndex === 0 ? "morning_status" : "afternoon_status"} required value={sessions[sessionIndex]} onChange={(event) => {
                const status = event.target.value as SessionStatus | "";
                setSessions(sessions.map((value, i) => i === sessionIndex ? status : value));
                if (status !== "PRESENT") setValues(values.map((value, i) => Math.floor(i / 2) === sessionIndex ? "" : value));
              }} className="block h-10 w-full rounded-lg border bg-background px-3">
                <option value="">Choose status</option>
                {Object.entries(SESSION_STATUS_LABELS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select></label>
              <div className="grid grid-cols-2 gap-3">{[sessionIndex * 2, sessionIndex * 2 + 1].map((index) => <label key={keys[index]} className="space-y-1 text-sm font-medium">{index % 2 === 0 ? "Time in" : "Time out"}<input aria-label={`${label} ${index % 2 === 0 ? "time in" : "time out"}`} type="time" name={keys[index]} required={sessions[sessionIndex] === "PRESENT"} disabled={sessions[sessionIndex] !== "PRESENT"} value={values[index]} onChange={(event) => setValues(values.map((value, i) => i === index ? event.target.value : value))} className="block h-10 w-full rounded-lg border bg-background px-3 disabled:opacity-40" /></label>)}</div>
              {status && status !== "PRESENT" && <p className="text-xs text-muted-foreground">{nonWorkingMessages[status]}</p>}
            </fieldset>; })}
            <label className="block space-y-1 text-sm font-medium">Verification reason *<textarea name="reason" required maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} rows={3} placeholder="Explain how the session attendance and working times were verified." className="block w-full rounded-lg border bg-background p-3" /></label>
            <p aria-live="polite" className="rounded-lg bg-primary/10 p-3 text-sm font-medium text-primary">{preview}</p>
            <p className="text-xs text-muted-foreground">Saving approves these session statuses and updates credited hours. The prior record, your name, date and reason are retained in the adjustment history.</p>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={!valid || pending}>{pending ? "Saving…" : "Verify and Approve"}</Button></div>
          </fieldset>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}
