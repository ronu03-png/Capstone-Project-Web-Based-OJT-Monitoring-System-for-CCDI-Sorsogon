"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export function AttendanceMonth({ label, count, initiallyOpen, children }: {
  label: string;
  count: number;
  initiallyOpen: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const id = useId();
  return (
    <section className="overflow-hidden rounded-lg border">
      <h3>
        <button type="button" aria-expanded={open} aria-controls={`${id}-content`} id={`${id}-heading`}
          onClick={() => setOpen(previous => !previous)}
          className="flex w-full cursor-pointer items-center gap-3 bg-muted/40 px-4 py-4 text-left text-sm font-semibold hover:bg-muted/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring">
          <ChevronDown aria-hidden="true" className={`size-4 shrink-0 ${open ? "" : "-rotate-90"}`} />
          <span>{label}</span>
          <span className="text-xs font-normal text-muted-foreground">{count} {count === 1 ? "record" : "records"}</span>
        </button>
      </h3>
      <div id={`${id}-content`} aria-labelledby={`${id}-heading`} hidden={!open} className="border-t">
        {children}
      </div>
    </section>
  );
}
