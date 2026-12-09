"use client";

import { useState, useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { GraduationCap, UserPlus, UserRound, Building2, AlertCircle, Loader2, Trash2, Search, X } from "lucide-react";

import { batchAssignStudentsAction, deleteStudentsAction } from "./actions";
import { AssignStudentForm } from "./assign-student-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/shared/status-badge";
import { Progress } from "@/components/ui/progress";
import { Pagination } from "@/components/shared/pagination";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

interface Student {
  id: string;
  studentId: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  course: string;
  yearLevel: number;
  section: string | null;
  companyId: string | null;
  companyName: string | null;
  supervisorId: string | null;
  supervisorName: string | null;
  requiredHours: number;
  completedHours: number;
  startDate: string | null;
  expectedEndDate: string | null;
  status: string;
}

const STATUS_OPTIONS = [
  { value: "NOT_STARTED", label: "Not Deployed" },
  { value: "ONGOING", label: "Ongoing" },
  { value: "COMPLETED", label: "Completed" },
  { value: "FAILED", label: "Failed" },
];

function formatDate(date: string | null) {
  if (!date) return "—";
  return new Date(date).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

function formatHours(hours: number) {
  return `${hours} hrs`;
}

const PAGE_SIZE = 10;

interface Props {
  allStudents: Student[];
  courses: string[];
  companyNames: string[];
  companies: { id: string; name: string }[];
  supervisors: { id: string; name: string }[];
  initialSearch?: string;
  initialStatus?: string;
  initialCourse?: string;
  initialCompany?: string;
  initialDeployment?: string;
  initialPage?: number;
}

export function StudentsTableClient({
  allStudents,
  courses,
  companyNames,
  companies,
  supervisors,
  initialSearch = "",
  initialStatus = "",
  initialCourse = "",
  initialCompany = "",
  initialDeployment = "",
  initialPage = 1,
}: Props) {
  const router = useRouter();

  // Filter state — initialized from URL but fully controlled by React
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState(initialStatus);
  const [course, setCourse] = useState(initialCourse);
  const [company, setCompany] = useState(initialCompany);
  const [deployment, setDeployment] = useState(initialDeployment);
  const [page, setPage] = useState(initialPage);

  // Apply filters locally — this recomputes on every state change
  const filtered = useMemo(() => {
    return allStudents.filter((s) => {
      if (search && !(`${s.firstName} ${s.lastName} ${s.studentId}`.toLowerCase().includes(search.toLowerCase()))) return false;
      if (status && s.status !== status) return false;
      if (course && s.course !== course) return false;
      if (company && s.companyName !== company) return false;
      if (deployment === "deployed" && !s.companyId) return false;
      if (deployment === "not_deployed" && s.companyId) return false;
      return true;
    });
  }, [allStudents, search, status, course, company, deployment]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const from = (safePage - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE;
  const pageStudents = filtered.slice(from, to);

  // Batch select state
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [batchError, setBatchError] = useState<string | null>(null);
  const [batchCompanyId, setBatchCompanyId] = useState("");
  const [batchSupervisorId, setBatchSupervisorId] = useState("");
  const [showBatchAssign, setShowBatchAssign] = useState(false);
  const [isPending, startTransition] = useTransition();

  const isFullyAssigned = (s: Student) => !!s.companyId && !!s.supervisorId;
  const selectableStudents = pageStudents.filter((s) => !isFullyAssigned(s));

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    const selectableIds = selectableStudents.map((s) => s.id);
    const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));
    setSelected((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        selectableIds.forEach((id) => next.delete(id));
      } else {
        selectableIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }

  function handleBatchAssign() {
    if (!selected.size) return;
    setBatchError(null);
    const fd = new FormData();
    selected.forEach((id) => fd.append("studentIds", id));
    if (batchCompanyId) fd.set("companyId", batchCompanyId);
    if (batchSupervisorId) fd.set("supervisorId", batchSupervisorId);

    startTransition(async () => {
      try {
        const res = await batchAssignStudentsAction(fd);
        if (res?.error) {
          setBatchError(res.error);
        } else {
          setSelected(new Set());
          setShowBatchAssign(false);
          setBatchCompanyId("");
          setBatchSupervisorId("");
          router.refresh();
        }
      } catch {
        setBatchError("Connection failed. Please check your network and try again.");
      }
    });
  }

  function handleBatchDelete() {
    if (!selected.size) return;
    if (!window.confirm(`Delete ${selected.size} selected student(s)? This cannot be undone.`)) return;
    setBatchError(null);
    const fd = new FormData();
    selected.forEach((id) => fd.append("studentIds", id));

    startTransition(async () => {
      try {
        const res = await deleteStudentsAction(fd);
        if (res?.error) {
          setBatchError(res.error);
        } else {
          setSelected(new Set());
          router.refresh();
        }
      } catch {
        setBatchError("Connection failed. Please check your network and try again.");
      }
    });
  }

  const allSelected = selectableStudents.length > 0 && selectableStudents.every((s) => selected.has(s.id));

  function syncUrl() {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (status) params.set("status", status);
    if (course) params.set("course", course);
    if (company) params.set("company", company);
    if (deployment) params.set("deployment", deployment);
    if (safePage > 1) params.set("page", String(safePage));
    const qs = params.toString();
    router.replace(`/admin/students${qs ? "?" + qs : ""}`, { scroll: false });
  }

  function applySearch() {
    setSearch(searchInput);
    setPage(1);
  }

  function clearFilters() {
    setSearchInput("");
    setSearch("");
    setStatus("");
    setCourse("");
    setCompany("");
    setDeployment("");
    setPage(1);
    router.replace("/admin/students", { scroll: false });
  }

  const hasFilters = search || status || course || company || deployment;

  // Build searchParams for pagination links
  const paginationParams: Record<string, string | undefined> = {};
  if (search) paginationParams.search = search;
  if (status) paginationParams.status = status;
  if (course) paginationParams.course = course;
  if (company) paginationParams.company = company;
  if (deployment) paginationParams.deployment = deployment;

  return (
    <div className="space-y-4">
      {/* Inline filter controls */}
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="flex gap-2">
          <Input
            placeholder="Search by name or ID..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applySearch(); } }}
            className="w-64"
          />
          <Button size="sm" variant="secondary" onClick={applySearch}>
            <Search className="mr-1 h-4 w-4" /> Filter
          </Button>
        </div>
        <select
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); syncUrl(); }}
          className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
        >
          <option value="">All Statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <select
          value={course}
          onChange={(e) => { setCourse(e.target.value); setPage(1); syncUrl(); }}
          className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
        >
          <option value="">All Courses</option>
          {courses.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={company}
          onChange={(e) => { setCompany(e.target.value); setPage(1); syncUrl(); }}
          className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
        >
          <option value="">All Companies</option>
          {companyNames.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={deployment}
          onChange={(e) => { setDeployment(e.target.value); setPage(1); syncUrl(); }}
          className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
        >
          <option value="">All Deployments</option>
          <option value="deployed">Deployed</option>
          <option value="not_deployed">Not Deployed</option>
        </select>
        {hasFilters && (
          <Button size="sm" variant="ghost" onClick={clearFilters}>
            <X className="mr-1 h-4 w-4" /> Clear
          </Button>
        )}
      </div>

      {/* Batch actions bar */}
      {selected.size > 0 && (
        <div className="rounded-lg border bg-accent/40 p-3">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm font-medium">{selected.size} selected</p>
            <Button type="button" size="sm" variant="outline" onClick={() => setShowBatchAssign((v) => !v)}>
              <UserPlus className="mr-1 h-4 w-4" /> Batch Assign
            </Button>
            <Button type="button" size="sm" variant="destructive" disabled={isPending} onClick={handleBatchDelete}>
              {isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Trash2 className="mr-1 h-4 w-4" />}
              Delete Selected
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
          </div>

          {showBatchAssign && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs text-muted-foreground">Company</label>
                <select
                  value={batchCompanyId}
                  onChange={(e) => setBatchCompanyId(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-input bg-transparent px-3 py-1.5 text-sm"
                >
                  <option value="">Keep existing</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Supervisor</label>
                <select
                  value={batchSupervisorId}
                  onChange={(e) => setBatchSupervisorId(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-input bg-transparent px-3 py-1.5 text-sm"
                >
                  <option value="">Keep existing</option>
                  {supervisors.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <Button
                  type="button"
                  size="sm"
                  className="w-full"
                  disabled={isPending || (!batchCompanyId && !batchSupervisorId)}
                  onClick={handleBatchAssign}
                >
                  {isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Building2 className="mr-1 h-4 w-4" />}
                  {isPending ? "Assigning..." : `Assign ${selected.size} Student${selected.size !== 1 ? "s" : ""}`}
                </Button>
              </div>
            </div>
          )}

          {batchError && (
            <p className="mt-2 flex items-center gap-1 text-xs text-red-600">
              <AlertCircle className="h-3 w-3" /> {batchError}
            </p>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="py-12 text-center">
          <GraduationCap className="mx-auto h-10 w-10 text-muted-foreground" />
          <h3 className="mt-3 text-lg font-medium">No students found</h3>
          <p className="mt-1 text-sm text-muted-foreground">Try adjusting your search or filters.</p>
        </div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {filtered.length} result{filtered.length !== 1 ? "s" : ""}
          </p>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[40px]">
                  {selectableStudents.length > 0 && (
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                  )}
                </TableHead>
                <TableHead>Student</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Company / Supervisor</TableHead>
                <TableHead>Progress</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Dates</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageStudents.map((student) => {
                const progressPct = student.requiredHours > 0
                  ? Math.min(100, (student.completedHours / student.requiredHours) * 100)
                  : 0;
                return (
                  <TableRow key={student.id} className={selected.has(student.id) ? "bg-accent/30" : undefined}>
                    <TableCell>
                      {!isFullyAssigned(student) && (
                        <input
                          type="checkbox"
                          checked={selected.has(student.id)}
                          onChange={() => toggle(student.id)}
                          className="h-4 w-4 rounded border-gray-300"
                        />
                      )}
                    </TableCell>
                    <TableCell>
                      <Link href={`/admin/students/${student.id}`} className="group flex items-center gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
                        <Avatar className="size-10 border border-border" aria-hidden="true">
                          {student.avatarUrl && <AvatarImage src={student.avatarUrl} alt="" />}
                          <AvatarFallback className="bg-muted text-muted-foreground">
                            <UserRound className="size-5" />
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground group-hover:underline">
                            {student.firstName} {student.lastName}
                          </p>
                          <p className="text-xs text-muted-foreground">{student.studentId}</p>
                        </div>
                      </Link>
                    </TableCell>
                    <TableCell>
                      <p className="text-sm text-foreground">{student.course}</p>
                      <p className="text-xs text-muted-foreground">
                        Year {student.yearLevel}{student.section ? ` - ${student.section}` : ""}
                      </p>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div>
                          <p className="text-sm text-foreground">{student.companyName ?? "Not deployed"}</p>
                          <p className="text-xs text-muted-foreground">{student.supervisorName ?? "No supervisor"}</p>
                        </div>
                        <AssignStudentForm
                          studentId={student.id}
                          currentCompanyId={student.companyId}
                          currentSupervisorId={student.supervisorId}
                          companies={companies}
                          supervisors={supervisors}
                        />
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <Progress value={progressPct} className="h-2 w-24" />
                        <p className="text-xs text-muted-foreground">
                          {formatHours(student.completedHours)} / {formatHours(student.requiredHours)}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell><StatusBadge status={student.status} /></TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      <div>Start Date: {formatDate(student.startDate)}</div>
                      <div>Expected End Date: {formatDate(student.expectedEndDate)}</div>
                      <div>Actual End Date: </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          <Pagination page={safePage} totalPages={pageCount} basePath="/admin/students" searchParams={paginationParams} />
        </>
      )}
    </div>
  );
}
