"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LogIn, LogOut, ImageUp, AlertCircle, CheckCircle2, Undo2, Loader2, Clock3, CalendarDays, History, Sun, Sunset } from "lucide-react";

import { attendanceCheckInWindow, type CheckInSchedule } from "@/lib/attendance";
import { Button } from "@/components/ui/button";
import { DTR_HISTORY_OPEN_EVENT } from "./history-section";

import {
  cancelDtrAction,
  pmTimeInAction,
  timeInAction,
  timeOutAction,
  uploadProofAction,
} from "./actions";

type TodayDtr = {
  id: string;
  time_in: string | null;
  time_out: string | null;
  pm_time_in: string | null;
  pm_time_out: string | null;
  total_hours: number | null;
  approval_status: string;
  attachment_url: string | null;
  rejection_reason: string | null;
} | null;

async function resizeImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const max = 1024;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.75);
}

function fmtTime(t: string | null) {
  return t ? new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Manila" }) : "\u2014";
}

type ActionKey = "timeIn" | "timeOut" | "pmTimeIn" | "cancel" | "upload";

function SessionAttendance({ title, schedule, timeIn, timeOut, afternoon = false }: { title: string; schedule: string; timeIn: string | null; timeOut: string | null; afternoon?: boolean }) {
  const Icon = afternoon ? Sunset : Sun;
  return <section className={`relative flex items-start gap-4 py-5 ${afternoon ? "border-t" : ""}`}>
    <div className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full border bg-card text-primary"><Icon className="size-5" aria-hidden="true" /></div>
    <div className="grid min-w-0 flex-1 grid-cols-2 items-center gap-4 md:grid-cols-[minmax(0,1.5fr)_1fr_1fr_auto]">
      <div className="col-span-2 md:col-span-1"><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-xs text-muted-foreground">Scheduled shift</p><p className="mt-0.5 text-sm font-medium tabular-nums">{schedule}</p></div>
      <div className="md:border-l md:pl-4"><p className="text-xs text-muted-foreground">Time In</p><p className="mt-1 text-base font-medium tabular-nums">{timeIn ? fmtTime(timeIn) : "\u2014"}</p></div>
      <div className="border-l pl-4"><p className="text-xs text-muted-foreground">Time Out</p><p className="mt-1 text-base font-medium tabular-nums">{timeOut ? fmtTime(timeOut) : "\u2014"}</p></div>
      <span className={`col-span-2 w-fit rounded-full px-2.5 py-1 text-xs font-medium md:col-span-1 md:justify-self-end ${timeIn && timeOut ? "bg-status-success-bg text-status-success" : timeIn ? "bg-status-info-bg text-status-info" : "bg-muted text-muted-foreground"}`}>{timeIn && timeOut ? "Recorded" : timeIn ? "In Progress" : "No Entry"}</span>
    </div>
  </section>;
}

export function DtrToday({
  dtr,
  todayLabel,
  attendanceDay,
  schedule,
  morningShift,
  afternoonShift,
}: {
  dtr: TodayDtr;
  todayLabel: string;
  attendanceDay: string;
  schedule: CheckInSchedule;
  morningShift: string;
  afternoonShift: string | null;
}) {
  const router = useRouter();
  const [now, setNow] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<ActionKey | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Optimistic DTR state - updates immediately on user action before server responds
  const [optimisticDtr, setOptimisticDtr] = useState<TodayDtr>(dtr);

  // Sync optimistic state when server data changes (e.g. after refresh, or initial load)
  useEffect(() => {
    setOptimisticDtr(dtr);
  }, [dtr?.id, dtr?.time_in, dtr?.time_out, dtr?.pm_time_in, dtr?.pm_time_out, dtr?.approval_status]);

  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const displayDtr = optimisticDtr ?? dtr;

  const isRejected = displayDtr?.approval_status === "REJECTED";
  const isCancellable =
    (displayDtr?.approval_status === "PENDING" || displayDtr?.approval_status === "RESUBMITTED") &&
    !!(displayDtr?.time_in || displayDtr?.pm_time_in);
  const hasAfternoon = !!afternoonShift;

  // Session stages - computed from optimistic state for instant feedback
  const amIn = !isRejected && !!displayDtr?.time_in;
  const amOut = amIn && !!displayDtr?.time_out;
  const pmIn = !isRejected && !!displayDtr?.pm_time_in;
  const pmOut = pmIn && !!displayDtr?.pm_time_out;
  const started = amIn || pmIn;
  // Morning counts as "done" when it was skipped (afternoon arrival) or closed
  const morningDone = !amIn || amOut;
  const dayComplete = hasAfternoon ? morningDone && pmOut : amOut || pmOut;
  const checkInWindow = attendanceCheckInWindow(schedule, attendanceDay, now ?? new Date(`${attendanceDay}T00:00:00+08:00`));
  const canTimeIn = !!now && !!checkInWindow.session;
  const canPmTimeIn = !!now && checkInWindow.canPm;
  const isMorningTime = checkInWindow.session === "morning";
  const availableAt = fmtTime(new Date(checkInWindow.amOpens).toISOString());
  const pmAvailableAt = fmtTime(new Date(checkInWindow.pmOpens).toISOString());

  async function run(action: ActionKey, fn: () => Promise<{ error?: string; success?: boolean } | undefined>) {
    setActiveAction(action);
    setError(null);
    try {
      const res = await fn();
      if (res?.error) {
        setError(res.error);
        // Revert optimistic state on error
        setOptimisticDtr(dtr);
      } else {
        // Refresh in background - UI already looks correct
        router.refresh();
      }
    } catch {
      setError("Connection failed. Please check your network and try again.");
      setOptimisticDtr(dtr);
    } finally {
      setActiveAction(null);
    }
  }

  async function handleTimeIn() {
    // Optimistically advance the card immediately
    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    // Route the punch to the session matching the current time
    const session = attendanceCheckInWindow(schedule, attendanceDay, nowDate).session;
    if (!session) return;
    const isAfternoon = session === "afternoon";
    const sessionPunch = isAfternoon ? { pm_time_in: nowIso } : { time_in: nowIso };
    if (dtr && isRejected) {
      // Rejected record being resubmitted
      setOptimisticDtr({
        ...dtr,
        time_in: null,
        time_out: null,
        pm_time_in: null,
        pm_time_out: null,
        ...sessionPunch,
        total_hours: 0,
        approval_status: "RESUBMITTED",
        rejection_reason: null,
      });
    } else if (displayDtr) {
      setOptimisticDtr({ ...displayDtr, ...sessionPunch });
    } else {
      setOptimisticDtr({
        id: "optimistic",
        time_in: null,
        time_out: null,
        pm_time_in: null,
        pm_time_out: null,
        ...sessionPunch,
        total_hours: null,
        approval_status: "PENDING",
        attachment_url: null,
        rejection_reason: null,
      });
    }
    run("timeIn", timeInAction);
  }

  async function handleTimeOut() {
    if (!displayDtr) return;
    const nowIso = new Date().toISOString();
    if (displayDtr.pm_time_in && !displayDtr.pm_time_out) {
      // Afternoon time out - calculate total hours locally
      const morningMs = displayDtr.time_in && displayDtr.time_out
        ? Math.max(0, new Date(displayDtr.time_out).getTime() - new Date(displayDtr.time_in).getTime())
        : 0;
      const afternoonMs = Math.max(0, new Date(nowIso).getTime() - new Date(displayDtr.pm_time_in).getTime());
      const totalHours = (morningMs + afternoonMs) / 3_600_000;
      setOptimisticDtr({
        ...displayDtr,
        pm_time_out: nowIso,
        total_hours: Math.round(totalHours * 100) / 100,
      });
    } else if (displayDtr.time_in && !displayDtr.time_out) {
      // Morning time out
      setOptimisticDtr({
        ...displayDtr,
        time_out: nowIso,
      });
    }
    run("timeOut", () => timeOutAction(displayDtr.id));
  }

  async function handlePmTimeIn() {
    if (!displayDtr) return;
    const nowIso = new Date().toISOString();
    setOptimisticDtr({
      ...displayDtr,
      pm_time_in: nowIso,
    });
    run("pmTimeIn", () => pmTimeInAction(displayDtr.id));
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !displayDtr) return;
    setError(null);
    if (!file.type.match(/^image\/(jpeg|png)$/)) {
      setError("Only JPG / JPEG / PNG images are allowed.");
      return;
    }
    setActiveAction("upload");
    try {
      const dataUrl = await resizeImage(file);
      setPreview(dataUrl);
      // Optimistically show uploaded state
      setOptimisticDtr((prev) => prev ? { ...prev, attachment_url: dataUrl } : prev);
      const res = await uploadProofAction(displayDtr.id, dataUrl);
      if (res?.error) {
        setError(res.error);
        setOptimisticDtr(dtr);
      } else {
        router.refresh();
      }
    } catch {
      setError("Failed to upload image.");
      setOptimisticDtr(dtr);
    } finally {
      setActiveAction(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleCancel() {
    if (!displayDtr) return;
    if (!window.confirm("Cancel this DTR submission? It will be removed and you can submit a new Time In.")) return;
    // Optimistically clear the card
    setOptimisticDtr(null);
    run("cancel", cancelDtrAction);
  }

  const isLoading = (key: ActionKey) => activeAction === key;
  const anyLoading = activeAction !== null;

  const proofUrl = preview ?? displayDtr?.attachment_url ?? null;
  const statusLabel: Record<string, string> = {
    PENDING: "Pending Supervisor Approval",
    RESUBMITTED: "Resubmitted \u2014 Pending Supervisor Approval",
    SUPERVISOR_APPROVED: "Approved",
    ADMIN_APPROVED: "Approved",
    REJECTED: "Rejected",
  };

  const proofBlock = (
    <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
      <div><p className="text-sm font-semibold">Proof of Entry</p><p className="mt-1 text-xs text-muted-foreground">Attach a clear attendance image in JPG or PNG format.</p></div>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={handleFile} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" disabled={anyLoading} onClick={() => fileRef.current?.click()}>
          {isLoading("upload") ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <ImageUp className="mr-1 h-4 w-4" />}
          {isLoading("upload") ? "Uploading..." : "Upload Image"}
        </Button>
        {proofUrl && (
          <span className="inline-flex items-center gap-1 text-xs text-status-success">
            <CheckCircle2 className="h-4 w-4" /> Uploaded
          </span>
        )}
      </div>
      {proofUrl && (
        <img src={proofUrl} alt="Proof of entry" className="mt-2 max-h-48 rounded-lg border" />
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="grid gap-4 rounded-lg border bg-muted/30 px-4 py-3 sm:grid-cols-3">
        <div>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><CalendarDays className="size-3.5" aria-hidden="true" />Today</p>
          <p className="mt-1 text-sm font-semibold">{todayLabel}</p>
        </div>
        <div className="sm:border-l sm:pl-4">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Clock3 className="size-3.5" aria-hidden="true" />Current Time</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{now ? now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Asia/Manila" }) : "—"}</p>
        </div>
        <div className="sm:border-l sm:pl-4">
          <p className="text-xs text-muted-foreground">Total Recorded Hours</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{(displayDtr?.total_hours ?? 0).toFixed(2)} <span className="text-xs font-normal text-muted-foreground">hrs</span></p>
        </div>
      </div>

      <div className="relative rounded-xl border bg-card px-4 sm:px-5">
        {hasAfternoon && <div aria-hidden="true" className="pointer-events-none absolute top-10 bottom-10 left-9 w-px bg-border sm:left-10" />}
        <SessionAttendance title="Morning" schedule={morningShift} timeIn={displayDtr?.time_in ?? null} timeOut={displayDtr?.time_out ?? null} />
        {hasAfternoon && <SessionAttendance title="Afternoon" schedule={afternoonShift!} timeIn={displayDtr?.pm_time_in ?? null} timeOut={displayDtr?.pm_time_out ?? null} afternoon />}
      </div>

      {isRejected && displayDtr?.rejection_reason && <p role="alert" className="rounded-lg border border-status-danger/25 bg-status-danger-bg p-3 text-sm text-status-danger"><span className="font-semibold">Rejection reason:</span> {displayDtr.rejection_reason}</p>}
      {error && <p role="alert" className="flex items-center gap-2 rounded-lg border border-status-danger/25 bg-status-danger-bg p-3 text-sm text-status-danger"><AlertCircle className="size-4 shrink-0" />{error}</p>}

      {((amIn && !amOut) || (pmIn && !pmOut)) && proofBlock}

      <div className="flex flex-col gap-4 border-t pt-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="text-xs text-muted-foreground">Review Status</p>
          <p className="text-sm font-semibold">{displayDtr ? statusLabel[displayDtr.approval_status] ?? displayDtr.approval_status : "Not Submitted"}</p>
          <p className="text-xs text-muted-foreground">{dayComplete ? "Attendance complete. Your supervisor will review this submission." : isRejected ? "Review the rejection reason before resubmitting." : checkInWindow.closed ? "Time In is closed for today. Contact your supervisor about missed attendance." : !checkInWindow.session ? `Time In opens at ${now && now.getTime() > checkInWindow.amOpens ? pmAvailableAt : availableAt}.` : `Record your ${isMorningTime ? "morning" : "afternoon"} attendance. Hours count after supervisor approval.`}</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3 lg:shrink-0">
          <a href="#dtr-history" onClick={() => window.dispatchEvent(new Event(DTR_HISTORY_OPEN_EVENT))} className="inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"><History className="size-4" aria-hidden="true" />View History</a>

          {displayDtr && isCancellable && <Button type="button" variant="outline" size="sm" onClick={handleCancel} disabled={anyLoading} className="text-muted-foreground">
            {isLoading("cancel") ? <Loader2 className="mr-1 size-4 animate-spin" /> : <Undo2 className="mr-1 size-4" />}{isLoading("cancel") ? "Cancelling..." : "Cancel Request"}
          </Button>}

          {!started && !checkInWindow.closed && <div className="space-y-1 text-right">
            <Button onClick={handleTimeIn} disabled={anyLoading || !canTimeIn}>
              {isLoading("timeIn") ? <Loader2 className="mr-1 size-4 animate-spin" /> : <LogIn className="mr-1 size-4" />}{isLoading("timeIn") ? "Recording..." : isRejected ? "Resubmit Time In" : "Time In"}
            </Button>
            {!canTimeIn && availableAt && <p className="text-xs text-muted-foreground">Time In available at {now && now.getTime() > checkInWindow.amOpens ? pmAvailableAt : availableAt}</p>}
          </div>}

          {amIn && !amOut && <Button onClick={handleTimeOut} disabled={anyLoading} variant="destructive">
            {isLoading("timeOut") ? <Loader2 className="mr-1 size-4 animate-spin" /> : <LogOut className="mr-1 size-4" />}{isLoading("timeOut") ? "Recording..." : hasAfternoon ? "Time Out for Lunch" : "Time Out"}
          </Button>}

          {amOut && hasAfternoon && !pmIn && !checkInWindow.closed && <div className="space-y-1 text-right">
            <Button onClick={handlePmTimeIn} disabled={anyLoading || !canPmTimeIn}>
              {isLoading("pmTimeIn") ? <Loader2 className="mr-1 size-4 animate-spin" /> : <LogIn className="mr-1 size-4" />}{isLoading("pmTimeIn") ? "Recording..." : "Afternoon Time In"}
            </Button>
            {!canPmTimeIn && pmAvailableAt && <p className="text-xs text-muted-foreground">Afternoon Time In available at {pmAvailableAt}</p>}
          </div>}

          {pmIn && !pmOut && <Button onClick={handleTimeOut} disabled={anyLoading} variant="destructive">
            {isLoading("timeOut") ? <Loader2 className="mr-1 size-4 animate-spin" /> : <LogOut className="mr-1 size-4" />}{isLoading("timeOut") ? "Recording..." : "Time Out"}
          </Button>}
        </div>
      </div>
    </div>
  );
}
