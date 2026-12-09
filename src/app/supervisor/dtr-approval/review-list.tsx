"use client";

import { isCalamitySuspension } from "@/lib/holidays";
import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, XCircle, AlertCircle, ArrowLeft, Eye, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { canSelectDtrReview, dtrReviewCategory, dtrSelectionCategory, groupDtrStudents, toggleVisibleDtrSelection, MAX_DTR_BATCH } from "@/lib/dtr-review";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { approveDtrBatchAction, confirmDtrDayStatusAction, confirmDtrDaysBatchAction } from "./actions";
import { AdjustAttendanceButton } from "./adjust-attendance-button";

type DtrRow = {
  awaitingWorkingTimes: boolean;
  studentId: string;
  studentNumber: string;
  course: string;
  companyName: string;
  rawDate: string;
  version: string;
  isHoliday: boolean;
  isUnverifiedAbsence: boolean;
  id: string;
  date: string;
  time_in: string | null;
  time_out: string | null;
  pm_time_in: string | null;
  pm_time_out: string | null;
  total_hours: number | null;
  remarks: string | null;
  attachment_url: string | null;
  approvalStatus: string;
  isComplete: boolean;
  studentName: string;
};

export function DtrReviewList({ dtrs, initialFilter }: { dtrs: DtrRow[]; initialFilter?: string }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [activeStudentId, setActiveStudentId] = useState<string | null>(null);
  const [showSelected, setShowSelected] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [viewProof, setViewProof] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [filter, setFilter] = useState(() => initialFilter ?? (dtrs.some((record) => dtrReviewCategory(record) === "submission") ? "submission" : dtrs.some((record) => record.isUnverifiedAbsence) ? "absence" : dtrs.some((record) => record.isHoliday) ? "holiday" : "all"));
  const [batchDecision, setBatchDecision] = useState<"absent" | "unable" | "holiday" | "working" | null>(null);
  const [isPending, startTransition] = useTransition();

  // Optimistic list — items disappear immediately when approved/rejected
  const [optimisticDtrs, removeOptimistic] = useOptimistic(
    dtrs,
    (state, idsToRemove: string[]) => state.filter((d) => !idsToRemove.includes(d.id))
  );

  function toggle(id: string) {
    if (!selected.has(id) && selectedRows.length >= MAX_DTR_BATCH) { setError(`Select up to ${MAX_DTR_BATCH} records per batch.`); return; }
    setSelected((prev) => {
      const next = new Set([...prev].filter((value) => optimisticDtrs.some((record) => record.id === value)));
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected((prev) => toggleVisibleDtrSelection(prev, displayDtrs, optimisticDtrs));
  }

  const isNoShow = (d: DtrRow) => d.isUnverifiedAbsence;

  function confirmStatus(dtrId: string, decision: "absent" | "unable" | "holiday" | "working") {
    setError(null);
    startTransition(async () => {
      removeOptimistic([dtrId]);
      try {
        const res = await confirmDtrDayStatusAction(dtrId, decision);
        if (res?.error) setError(res.error);
        else {
          setSelected((prev) => { const next = new Set(prev); next.delete(dtrId); return next; });
          if (decision === "unable") setSuccess("Marked Unable to Check In. Use Verify Working Times to finish the review; this record is still pending and hidden from Admin.");
        }
        router.refresh();
      } catch {
        setError("Connection failed. Please check your network and try again.");
      }
    });
  }

  function submit(action: "approve" | "reject") {
    setError(null);
    setSuccess(null);
    if (selectionCategory !== "submission") { setError("Select completed DTR submissions for approval or rejection."); return; }
    const ids = selectedRows.map((record) => record.id);
    const fd = new FormData();
    ids.forEach((id) => fd.append("dtrIds", id));
    fd.set("action", action);
    if (action === "reject") fd.set("reason", reason);

    startTransition(async () => {
      removeOptimistic(ids);
      try {
        const res = await approveDtrBatchAction(fd);
        if (res?.error) {
          setError(res.error);
          // Revert will happen automatically when parent re-renders with fresh props
        } else {
          setSelected(new Set());
          setSuccess(`${ids.length} submission${ids.length === 1 ? "" : "s"} ${action === "approve" ? "approved" : "rejected"}.`);
        }
        // Refresh in background
        router.refresh();
      } catch {
        setError("Connection failed. Please check your network and try again.");
      } finally {
        setApproveOpen(false);
        setRejectOpen(false);
        setReason("");
      }
    });
  }

  const filteredDtrs = optimisticDtrs.filter((record) => filter === "all" || dtrReviewCategory(record) === filter);
  const studentGroups = groupDtrStudents(filteredDtrs);
  const activeStudent = optimisticDtrs.find((record) => record.studentId === activeStudentId);
  const displayDtrs = showSelected ? optimisticDtrs.filter((record) => selected.has(record.id)) : activeStudentId ? filteredDtrs.filter((record) => record.studentId === activeStudentId) : [];
  const selectable = displayDtrs.filter(canSelectDtrReview);
  const selectedRows = optimisticDtrs.filter((record) => selected.has(record.id));
  const selectedStudents = groupDtrStudents(selectedRows);
  const visibleSelectedCount = displayDtrs.filter((record) => selected.has(record.id)).length;
  const isDetailView = activeStudentId !== null || showSelected;
  const selectionCategory = dtrSelectionCategory(selectedRows);
  const decisionLabels = { absent: "Confirm Absent", unable: "Unable to Check In", holiday: "Confirm Holiday", working: "Mark Working Day" };

  function submitVerification() {
    if (!batchDecision || !selectedRows.length) return;
    const decision = batchDecision;
    const ids = selectedRows.map((record) => record.id);
    setError(null); setSuccess(null);
    startTransition(async () => {
      try {
        const result = await confirmDtrDaysBatchAction(ids, decision);
        removeOptimistic(result.completedIds);
        setSelected((prev) => new Set([...prev].filter((id) => !result.completedIds.includes(id))));
        if (result.error) setError(result.error);
        else setSuccess(decision === "working" ? `${result.completedIds.length} records marked as working days. Verify the missing attendance next.` : decision === "unable" ? `${result.completedIds.length} records marked Unable to Check In. Working times still require individual verification; these records remain pending and hidden from Admin.` : `${result.completedIds.length} attendance records verified.`);
        router.refresh();
      } catch { setError("Could not finish the batch. Refresh before retrying."); router.refresh(); }
      finally { setBatchDecision(null); }
    });
  }

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="flex items-center gap-1 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4" /> {error}
        </p>
      )}

      {success && <p role="status" className="rounded-lg border border-status-success/25 bg-status-success-bg p-3 text-sm text-status-success">{success}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="review-filter" className="text-sm font-medium">Records</label>
        <select id="review-filter" value={filter} disabled={isPending} onChange={(event) => { setFilter(event.target.value); setShowSelected(false); setError(null); }} className="h-9 rounded-lg border bg-card px-3 text-sm">
          <option value="all">All records ({optimisticDtrs.length})</option>
          <option value="submission">DTR submissions ({optimisticDtrs.filter((record) => dtrReviewCategory(record) === "submission").length})</option>
          <option value="absence">Unverified absences ({optimisticDtrs.filter((record) => record.isUnverifiedAbsence).length})</option>
          <option value="holiday">Non-working day reviews ({optimisticDtrs.filter((record) => record.isHoliday).length})</option>
        </select>
        <span className="text-xs text-muted-foreground">{filteredDtrs.length} records · {studentGroups.length} students · Up to {MAX_DTR_BATCH} per batch</span>
      </div>
      <div className="sticky top-20 z-10 space-y-4 overflow-hidden rounded-xl border bg-card shadow-sm">
        <div data-slot="section-header" className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          {isDetailView && <input type="checkbox" ref={(node) => { if (node) node.indeterminate = visibleSelectedCount > 0 && !selectable.every((record) => selected.has(record.id)); }} checked={selectable.length > 0 && selectable.every((record) => selected.has(record.id))} disabled={isPending || !selectable.length} onChange={toggleAll} className="h-4 w-4 rounded border-gray-300 accent-[var(--primary)]" />}
          {isDetailView ? "Select Visible" : "Batch selection"}
        </label>
        <div className="flex flex-wrap gap-2">
          {(selectionCategory === "none" || selectionCategory === "submission") && <>
          <Button size="sm" disabled={selectionCategory !== "submission" || isPending} onClick={() => setApproveOpen(true)}>
            {isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-1 h-4 w-4" />}
            {isPending ? "Processing..." : "Approve Selected"}
          </Button>
          <Button size="sm" variant="destructive" disabled={selectionCategory !== "submission" || isPending} onClick={() => setRejectOpen(true)}>
            <XCircle className="mr-1 h-4 w-4" /> Reject Selected
          </Button>
          </>}
          {selectionCategory === "absence" && <>
            <Button size="sm" variant="destructive" disabled={isPending} onClick={() => setBatchDecision("absent")}>Confirm Absent Selected</Button>
            <Button size="sm" variant="outline" disabled={isPending} onClick={() => setBatchDecision("unable")}>Unable to Check In Selected</Button>
            <Button size="sm" variant="outline" disabled={isPending} onClick={() => setBatchDecision("holiday")}>Mark Selected as Holiday</Button>
          </>}
          {selectionCategory === "holiday" && <>
            <Button size="sm" disabled={isPending} onClick={() => setBatchDecision("holiday")}>Confirm Selected Non-working Days</Button>
            <Button size="sm" variant="outline" disabled={isPending} onClick={() => setBatchDecision("working")}>Mark Selected as Working Days</Button>
          </>}
          {selectionCategory === "mixed" && <p className="max-w-md text-xs text-muted-foreground">Your selection includes different record types. Open Review Selected and deselect other types before applying an action.</p>}
        </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 px-4 pb-4 text-xs">
          <p role="status" className="font-medium">{selectedRows.length} selected across {selectedStudents.length} student{selectedStudents.length === 1 ? "" : "s"}{isDetailView && selectedRows.length > visibleSelectedCount ? ` · ${selectedRows.length - visibleSelectedCount} selected in other views` : ""}</p>
          <Button size="sm" variant="outline" disabled={isPending || !selectedRows.length} onClick={() => { setActiveStudentId(null); setShowSelected(true); }}>Review Selected</Button>
          <Button size="sm" variant="ghost" disabled={isPending || !selectedRows.length} onClick={() => setSelected(new Set())}>Clear Selection</Button>
          <span className="text-muted-foreground">Selections stay checked when switching students or record filters.</span>
        </div>
      </div>

      {!isDetailView && <Card className="gap-0 overflow-hidden py-0">
        <div className="border-b px-5 py-4"><h2 className="font-semibold">Pending Records by Student</h2><p className="mt-1 text-xs text-muted-foreground">Open a student to review their records and add them to your batch.</p></div>
        <Table>
          <TableHeader><TableRow><TableHead>Student</TableHead><TableHead>Course / Company</TableHead><TableHead>Pending Records</TableHead><TableHead>Selected</TableHead><TableHead className="text-right">Action</TableHead></TableRow></TableHeader>
          <TableBody>
            {studentGroups.map((group) => {
              const first = group.records[0];
              const selectedCount = optimisticDtrs.filter((record) => record.studentId === group.studentId && selected.has(record.id)).length;
              return <TableRow key={group.studentId}>
                <TableCell><p className="font-semibold">{group.studentName}</p><p className="text-xs text-muted-foreground">{first.studentNumber}</p></TableCell>
                <TableCell><p>{first.course}</p><p className="text-xs text-muted-foreground">{first.companyName}</p></TableCell>
                <TableCell>{group.records.length}</TableCell>
                <TableCell><span className={selectedCount ? "font-medium text-primary" : "text-muted-foreground"}>{selectedCount} selected</span></TableCell>
                <TableCell className="text-right"><Button size="sm" variant="outline" disabled={isPending} aria-label={`View pending DTR records for ${group.studentName}`} onClick={() => { setActiveStudentId(group.studentId); setShowSelected(false); }}>View</Button></TableCell>
              </TableRow>;
            })}
            {!studentGroups.length && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No pending records for this filter.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>}

      {isDetailView && <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
          <div><h2 className="font-semibold">{showSelected ? "Selected Attendance Records" : activeStudent?.studentName ?? "Student Attendance"}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{showSelected ? `${selectedStudents.length} students · ${selectedRows.length} selected records` : [activeStudent?.studentNumber, activeStudent?.course, activeStudent?.companyName].filter(Boolean).join(" · ")}</p>
          </div>
          <Button size="sm" variant="outline" disabled={isPending} onClick={() => { setActiveStudentId(null); setShowSelected(false); }}><ArrowLeft className="size-4" />Back to Students</Button>
        </div>
        {displayDtrs.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">No pending records for this filter.</p>
        )}
        {displayDtrs.map((dtr) => {
          const noShow = isNoShow(dtr);
          const holiday = dtr.isHoliday;
          return (
            <Card key={dtr.id} className="p-4 sm:p-5">
              <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={selected.has(dtr.id)}
                    onChange={() => toggle(dtr.id)}
                    disabled={!canSelectDtrReview(dtr) || isPending}
                    title={canSelectDtrReview(dtr) ? undefined : "Student has not timed out yet"}
                    aria-label={`Select ${dtr.studentName} - ${dtr.date}`}
                    className="mt-1 h-4 w-4 rounded border-gray-300 disabled:cursor-not-allowed disabled:opacity-40"
                  />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold">{dtr.studentName}</p>
                    {holiday ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">{isCalamitySuspension(dtr.remarks) ? "Work Suspension Review" : "Holiday Review"}</span>
                    ) : noShow ? (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                        {dtr.awaitingWorkingTimes ? "Awaiting Working-Time Verification" : "Unverified Absence"}
                      </span>
                    ) : dtr.isComplete ? (
                      <span className="rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-700">
                        {dtr.approvalStatus === "RESUBMITTED" ? "Resubmitted" : "Pending"}
                      </span>
                    ) : (
                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                        Awaiting Time Out
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {dtr.date} &bull; AM {dtr.time_in ? new Date(dtr.time_in).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"} - {dtr.time_out ? new Date(dtr.time_out).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}
                    {(dtr.pm_time_in || dtr.pm_time_out) && (
                      <> &bull; PM {dtr.pm_time_in ? new Date(dtr.pm_time_in).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"} - {dtr.pm_time_out ? new Date(dtr.pm_time_out).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}</>
                    )}
                    {" "}&bull; {(dtr.total_hours ?? 0).toFixed(2)} hrs
                  </p>
                  {noShow && <p className="mt-1 text-xs text-muted-foreground">{dtr.awaitingWorkingTimes ? "Unable to Check In — verify the worked sessions before approval. Hidden from Admin until verified." : "System-generated missing attendance · 0 hours · verify before confirming."}</p>}
                  {dtr.remarks && <p className="mt-1 text-xs text-muted-foreground">{dtr.remarks}</p>}
                  {!holiday && <div className="mt-3"><AdjustAttendanceButton record={dtr} disabled={isPending} /></div>}
                  {dtr.attachment_url && (
                    <button type="button" onClick={() => setViewProof(dtr.attachment_url)} className="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline">
                      <Eye className="h-3 w-3" /> View Proof
                    </button>
                  )}
                  {(noShow || holiday) && (
                    <p className="mt-2 text-xs text-muted-foreground">Holiday choices apply to this company on this date. No check-ins or completed hours will be changed.</p>
                  )}
                  {holiday && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" disabled={isPending} onClick={() => confirmStatus(dtr.id, "holiday")}>{isCalamitySuspension(dtr.remarks) ? "Confirm Work Suspension" : "Confirm Holiday"}</Button>
                      <Button size="sm" variant="outline" disabled={isPending} onClick={() => confirmStatus(dtr.id, "working")}>Working Day</Button>
                    </div>
                  )}
                  {noShow && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" disabled={isPending} onClick={() => confirmStatus(dtr.id, "holiday")}>Mark as Holiday</Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={isPending}
                        onClick={() => confirmStatus(dtr.id, "absent")}
                      >
                        {isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <XCircle className="mr-1 h-4 w-4" />}
                        Confirm Absent
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => confirmStatus(dtr.id, "unable")}
                      >
                        <CheckCircle2 className="mr-1 h-4 w-4" />
                        Unable to Check In
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>}

      <Dialog open={approveOpen} onOpenChange={(open) => { if (!isPending) setApproveOpen(open); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Approve {selectedRows.length} Selected DTRs</DialogTitle><DialogDescription>Confirm the reviewed submissions across {selectedStudents.length} students. This includes selected records in other student views.</DialogDescription></DialogHeader>
          <ul className="space-y-2 text-sm">{selectedStudents.map((group) => <li key={group.studentId} className="rounded-lg border p-3"><p className="font-semibold">{group.studentName} · {group.records.length} records</p><p className="mt-1 text-xs text-muted-foreground">{group.records.map((record) => record.date).join(", ")}</p></li>)}</ul>
          <DialogFooter><Button variant="outline" disabled={isPending} onClick={() => setApproveOpen(false)}>Cancel</Button><Button disabled={isPending || selectionCategory !== "submission"} onClick={() => submit("approve")}>{isPending ? "Processing…" : "Confirm Approval"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={batchDecision !== null} onOpenChange={(open) => { if (!open && !isPending) setBatchDecision(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{batchDecision ? decisionLabels[batchDecision] : "Verify Attendance"} — {selectedRows.length} records</DialogTitle>
            <DialogDescription>{batchDecision === "working" ? "These company dates will be marked as working days. Missing attendance remains pending for verification." : batchDecision === "holiday" ? "Confirm the selected non-working days with zero OJT hours. Company calendars will retain recorded work suspensions." : batchDecision === "unable" ? "Mark these records Unable to Check In. They remain pending and hidden from Admin until you individually verify the working times and session statuses. No OJT hours are credited yet." : "Confirm that you have verified these selected attendance records. They will become official records with zero OJT hours."}</DialogDescription>
          </DialogHeader>
          <div className="max-h-48 space-y-2 overflow-y-auto text-sm">{selectedStudents.map((group) => <p key={group.studentId} className="font-semibold">{group.studentName} · {group.records.length} selected</p>)}</div>
          <DialogFooter>
            <Button variant="outline" disabled={isPending} onClick={() => setBatchDecision(null)}>Cancel</Button>
            <Button variant={batchDecision === "absent" ? "destructive" : "default"} disabled={isPending || !selectedRows.length} onClick={submitVerification}>{isPending ? <><Loader2 className="size-4 animate-spin" />Processing…</> : "Confirm Selected"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject reason dialog */}
      {rejectOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-card p-6 shadow-lg">
            <h3 className="text-lg font-semibold">Reject {selectedRows.length} selected submission{selectedRows.length !== 1 ? "s" : ""}?</h3>
            <p className="mt-1 text-sm text-muted-foreground">A rejection reason is required.</p>
            <p className="mt-2 text-xs text-muted-foreground">Across {selectedStudents.length} students: {selectedStudents.map((group) => `${group.studentName} (${group.records.length})`).join(", ")}</p>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Proof of entry is unclear. Please upload a clearer image."
              className="mt-3 w-full rounded-md border border-input px-3 py-2 text-sm"
              rows={3}
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setRejectOpen(false)}>Cancel</Button>
              <Button variant="destructive" size="sm" disabled={!reason.trim() || isPending} onClick={() => submit("reject")}>
                {isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : "Confirm Rejection"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Proof viewer */}
      {viewProof && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setViewProof(null)}>
          <div className="max-h-[90vh] max-w-3xl overflow-auto rounded-xl bg-white p-2">
            <img src={viewProof} alt="Proof of entry" className="max-h-[85vh] rounded-lg" />
          </div>
        </div>
      )}
    </div>
  );
}
