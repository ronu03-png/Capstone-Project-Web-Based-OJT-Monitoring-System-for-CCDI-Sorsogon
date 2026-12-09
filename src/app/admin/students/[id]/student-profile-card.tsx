import Link from "next/link";
import { Calendar, GraduationCap, Phone, Pencil, UserRound } from "lucide-react";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatDate, formatHours } from "@/lib/format";

type Student = {
  firstName: string; lastName: string; studentId: string; userId: string;
  course: string; yearLevel: number; section: string | null; status: string;
  contactNumber: string | null; avatarUrl: string | null;
  startDate: string | null; expectedEndDate: string | null; actualEndDate: string | null;
  requiredHours: number; completedHours: number;
};

export function StudentProfileCard({ student }: { student: Student }) {
  const percentage = student.requiredHours > 0 ? Math.min(100, Math.max(0, student.completedHours / student.requiredHours * 100)) : 0;
  const remaining = Math.max(0, student.requiredHours - student.completedHours);
  return (
    <Card className="gap-0 overflow-hidden">
      <div className="relative flex h-20 items-start justify-between overflow-hidden bg-linear-to-r from-[#12365f] via-[#1b4d8c] to-[#3479b5] px-5 py-4 sm:px-6">
        <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-28 size-64 rounded-full border-[32px] border-white/5" />
        <p className="relative text-xs font-semibold tracking-widest text-blue-100 uppercase">Student Profile</p>
        <Button asChild variant="ghost" size="sm" className="relative -mt-1 h-8 text-white hover:bg-white/15 hover:text-white">
          <Link href={`/admin/users/${student.userId}/edit`}><Pencil className="mr-1 size-3.5" aria-hidden="true" />Edit profile</Link>
        </Button>
      </div>

      <div className="px-5 pb-5 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex min-w-0 items-end gap-4">
            <Avatar className="-mt-6 size-20 border-4 border-card bg-card shadow-sm" aria-hidden="true">
              {student.avatarUrl && <AvatarImage src={student.avatarUrl} alt="" />}
              <AvatarFallback className="bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-200"><UserRound className="size-9" /></AvatarFallback>
            </Avatar>
            <div className="min-w-0 pt-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl leading-tight font-semibold tracking-tight sm:text-2xl">{student.firstName} {student.lastName}</h2>
                <StatusBadge status={student.status} className="text-xs" />
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <span className="tabular-nums">ID: {student.studentId}</span>
                <span className="inline-flex items-center gap-1.5"><GraduationCap className="size-4 shrink-0" aria-hidden="true" />{student.course} · Year {student.yearLevel}{student.section ? ` · ${student.section}` : ""}</span>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3 rounded-lg bg-blue-50/70 px-3 py-2 dark:bg-blue-950/30">
            <Phone className="size-4 text-primary" aria-hidden="true" />
            <div>
              <p className="text-xs text-muted-foreground">Contact Number:</p>
              <p className="min-h-5 text-sm font-medium tabular-nums">{student.contactNumber ?? ""}</p>
            </div>
          </div>
        </div>

        <dl className="mt-5 grid gap-3 rounded-lg border bg-muted/25 p-3 sm:grid-cols-3 sm:gap-4">
          {[
            { label: "Start Date", date: student.startDate },
            { label: "Expected End Date", date: student.expectedEndDate },
            { label: "Actual End Date", date: student.status === "COMPLETED" ? student.actualEndDate : null },
          ].map(({ label, date }) => (
            <div key={label} className="flex items-start gap-2.5">
              <Calendar className="mt-0.5 size-4 shrink-0 text-primary/70" aria-hidden="true" />
              <div>
                <dt className="text-xs text-muted-foreground">{label}:</dt>
                <dd className="mt-0.5 min-h-5 text-sm font-medium">{date ? formatDate(date) : ""}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>

      <div className="border-t bg-linear-to-r from-blue-50/50 to-emerald-50/40 px-5 py-4 sm:px-6 dark:from-blue-950/20 dark:to-emerald-950/20">
        <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">OJT Progress</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">{formatHours(student.completedHours)} of {formatHours(student.requiredHours)} completed</p>
          </div>
          <p className="text-xl font-semibold text-primary tabular-nums">{percentage.toFixed(1)}<span className="text-sm">%</span></p>
        </div>
        <Progress value={percentage} aria-label="Completed OJT hours" className="h-2" indicatorClassName="bg-linear-to-r from-blue-600 to-teal-500" />
        <p className="mt-2 text-right text-xs text-muted-foreground">{formatHours(remaining)} remaining</p>
      </div>
    </Card>
  );
}
