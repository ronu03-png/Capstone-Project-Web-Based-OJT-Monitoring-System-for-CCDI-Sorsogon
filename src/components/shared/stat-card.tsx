import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

const TONE_CLASSES: Record<string, string> = {
  default: "bg-primary/10 text-primary",
  success: "bg-status-success-bg text-status-success",
  warning: "bg-status-warning-bg text-status-warning",
  danger: "bg-status-danger-bg text-status-danger",
  info: "bg-status-info-bg text-status-info",
};

const SURFACE_CLASSES: Record<string, string> = {
  default: "border-slate-200 bg-linear-to-br from-card to-slate-100/80 dark:border-[#344f6b] dark:from-[#1e334f] dark:to-[#14243b]",
  info: "border-blue-200/70 bg-linear-to-br from-card to-blue-50/80 dark:border-[#385b82] dark:from-[#213d60] dark:to-[#152a43]",
  success: "border-emerald-200/70 bg-linear-to-br from-card to-emerald-50/80 dark:border-[#315b5a] dark:from-[#1a3b3e] dark:to-[#142b33]",
  warning: "border-amber-200/70 bg-linear-to-br from-card to-amber-50/80 dark:border-[#5b5144] dark:from-[#393128] dark:to-[#282a30]",
  danger: "border-rose-200/70 bg-linear-to-br from-card to-rose-50/80 dark:border-[#5b4053] dark:from-[#36283a] dark:to-[#272337]",
};

const ACCENT_CLASSES = {
  default: "border-l-slate-400 dark:border-l-[#6692c4]",
  info: "border-l-blue-500",
  success: "border-l-emerald-500 dark:border-l-[#58b4a5]",
  warning: "border-l-amber-500",
  danger: "border-l-rose-500",
};

export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  tone = "default",
  className,
}: {
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
  hint?: string;
  tone?: "default" | "success" | "warning" | "danger" | "info";
  className?: string;
}) {
  return (
    <Card className={cn("h-full gap-0 border-l-[3px] p-5", SURFACE_CLASSES[tone], ACCENT_CLASSES[tone], className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs leading-snug font-semibold tracking-wide text-muted-foreground uppercase">
            {label}
          </p>
          <p className="mt-2 text-3xl leading-none font-semibold tracking-tight text-foreground tabular-nums">{value}</p>
          {hint && <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{hint}</p>}
        </div>
        {Icon && (
          <div
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ring-black/5 dark:ring-white/5",
              TONE_CLASSES[tone]
            )}
          >
            <Icon className="size-5" />
          </div>
        )}
      </div>
    </Card>
  );
}
