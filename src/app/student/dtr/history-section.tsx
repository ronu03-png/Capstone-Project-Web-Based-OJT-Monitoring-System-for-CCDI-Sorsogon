"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, History } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const DTR_HISTORY_OPEN_EVENT = "student-dtr-history-open";

export function DtrHistorySection({ count, children }: { count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    const onHashChange = () => { if (window.location.hash === "#dtr-history") show(); };
    window.addEventListener(DTR_HISTORY_OPEN_EVENT, show);
    window.addEventListener("hashchange", onHashChange);
    const frame = requestAnimationFrame(onHashChange);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener(DTR_HISTORY_OPEN_EVENT, show);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);
  return <Card id="dtr-history" className="scroll-mt-24 gap-0 overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4 sm:px-6">
      <div><h2 className="flex items-center gap-2 text-base font-semibold"><History className="size-4 text-primary" aria-hidden="true" />DTR History</h2><p className="mt-1 text-xs text-muted-foreground">Previous attendance records and supervisor review status.</p></div>
      <div className="flex items-center gap-3">
        <span className="rounded-md border bg-card/80 px-2.5 py-1 text-xs font-medium">{count} record{count === 1 ? "" : "s"}</span>
        <Button type="button" variant="outline" size="sm" aria-expanded={open} aria-controls="dtr-history-records" onClick={() => setOpen((value) => !value)}>{open ? "Hide History" : "View History"}{open ? <ChevronUp className="size-4" aria-hidden="true" /> : <ChevronDown className="size-4" aria-hidden="true" />}</Button>
      </div>
    </div>
    <div id="dtr-history-records" hidden={!open}>{open && children}</div>
  </Card>;
}
