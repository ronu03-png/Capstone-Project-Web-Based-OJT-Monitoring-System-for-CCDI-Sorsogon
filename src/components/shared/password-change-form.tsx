"use client";

import { useState, useTransition } from "react";
import { changeOwnPasswordAction } from "@/lib/actions/profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PasswordChangeForm() {
  const [pending, startTransition] = useTransition();
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState<{ error?: string; success?: boolean } | null>(null);
  function save(form: FormData) {
    setMessage(null);
    startTransition(async () => {
      try { setMessage(await changeOwnPasswordAction(form)); }
      catch { setMessage({ error: "Could not change your password. Please try again." }); }
    });
  }
  return (
    <form action={save} className="space-y-4">
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="currentPassword">Current Password</Label><Input id="currentPassword" name="currentPassword" type={visible ? "text" : "password"} autoComplete="current-password" required /></div>
        <div className="space-y-1.5"><Label htmlFor="newPassword">New Password</Label><Input id="newPassword" name="newPassword" type={visible ? "text" : "password"} autoComplete="new-password" minLength={8} required /></div>
        <div className="space-y-1.5"><Label htmlFor="confirmPassword">Confirm New Password</Label><Input id="confirmPassword" name="confirmPassword" type={visible ? "text" : "password"} autoComplete="new-password" minLength={8} required /></div>
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><span>Use at least 8 characters and a unique password.</span><label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={visible} onChange={(event) => setVisible(event.target.checked)} className="accent-[var(--primary)]" />Show passwords</label></div>
      {message?.error && <p role="alert" className="text-sm text-destructive">{message.error}</p>}
      {message?.success && <p role="status" className="text-sm text-green-700 dark:text-green-400">Password updated successfully.</p>}
      <div className="flex justify-end border-t pt-4"><Button type="submit" disabled={pending}>{pending ? "Updating..." : "Update Password"}</Button></div>
    </form>
  );
}
