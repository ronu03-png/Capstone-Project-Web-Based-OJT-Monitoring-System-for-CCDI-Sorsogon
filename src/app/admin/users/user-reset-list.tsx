"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { RotateCcw, CheckCircle2, AlertCircle, Search, Pencil } from "lucide-react";
import { resetUserPasswordAction } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/shared/status-badge";
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from "@/components/ui/table";

interface User {
  id: string;
  email: string;
  username: string | null;
  role: string;
  status: string;
  firstName: string;
  lastName: string;
  student: { studentId: string; course: string } | null;
}

const ROLE_TABS = [
  { value: "STUDENT", label: "Students" },
  { value: "SUPERVISOR", label: "Supervisors" },
];

export function UserResetList({ users }: { users: User[] }) {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("STUDENT");
  const [isPending, startTransition] = useTransition();
  const [resettingId, setResettingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const q = search.trim().toLowerCase();
  const filtered = users.filter(
    (u) =>
      u.role === role &&
      (`${u.firstName ?? ""} ${u.lastName ?? ""}`.toLowerCase().includes(q) ||
        (u.lastName ?? "").toLowerCase().includes(q) ||
        (u.email ?? "").toLowerCase().includes(q) ||
        (u.username ?? "").toLowerCase().includes(q) ||
        (u.student?.studentId ?? "").toLowerCase().includes(q))
  );

  function handleReset(userId: string) {
    setResettingId(userId);
    setMessage(null);
    const formData = new FormData();
    formData.append("userId", userId);
    formData.append("defaultPassword", "Password123!");
    startTransition(async () => {
      try {
        const res = await resetUserPasswordAction(formData);
        if (res.success) {
          setMessage({ type: "success", text: "Password reset successfully to Password123!" });
        } else {
          setMessage({ type: "error", text: res.error ?? "Failed to reset password." });
        }
      } catch {
        setMessage({ type: "error", text: "Connection failed. Please check your network and try again." });
      } finally {
        setResettingId(null);
      }
    });
  }

  return (
    <div className="space-y-4">
      {message?.type === "success" && (
        <div role="status" className="flex items-center gap-2 rounded-md border border-green-500/30 bg-green-500/10 p-3 text-sm text-green-600">
          <CheckCircle2 className="h-4 w-4" /> {message.text}
        </div>
      )}
      {message?.type === "error" && (
        <div role="alert" className="flex items-center gap-2 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-600">
          <AlertCircle className="h-4 w-4" /> {message.text}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search accounts..."
            aria-label="Search by name, email, sign-in name, or student ID"
            className="pl-9"
          />
        </div>
        <div className="flex gap-1 rounded-lg border bg-muted/30 p-1" role="group" aria-label="Account type">
          {ROLE_TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setRole(t.value)}
              aria-pressed={role === t.value}
              className={cn(
                "rounded-md px-3 py-1 text-sm font-medium transition",
                role === t.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <p className="text-xs text-muted-foreground">{filtered.length} account{filtered.length === 1 ? "" : "s"} found</p>
      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Account Holder</TableHead>
              <TableHead>Email Address</TableHead>
              <TableHead>Sign-in Name</TableHead>
              <TableHead>Account Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((user) => (
              <TableRow key={user.id}>
                <TableCell className="py-4">
                  <p className="font-semibold">{user.lastName}, {user.firstName}</p>
                  {user.student && <p className="mt-1 text-xs text-muted-foreground">{user.student.studentId} / {user.student.course}</p>}
                </TableCell>
                <TableCell className="max-w-[280px] whitespace-normal text-muted-foreground [overflow-wrap:anywhere]">{user.email}</TableCell>
                <TableCell>{user.username || user.student?.studentId || "Not set"}</TableCell>
                <TableCell><StatusBadge status={user.status} /></TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/admin/users/${user.id}/edit`} aria-label={`Edit account for ${user.firstName} ${user.lastName}`}>
                        <Pencil className="mr-1 size-3.5" aria-hidden="true" />Edit Details
                      </Link>
                    </Button>
                    <Button variant="ghost" size="sm" disabled={isPending} onClick={() => handleReset(user.id)} aria-label={`Reset password for ${user.firstName} ${user.lastName}`}>
                      <RotateCcw className="mr-1 size-3.5" aria-hidden="true" />
                      {resettingId === user.id ? "Resetting..." : "Reset Password"}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">No {role === "STUDENT" ? "student" : "supervisor"} accounts found.</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
