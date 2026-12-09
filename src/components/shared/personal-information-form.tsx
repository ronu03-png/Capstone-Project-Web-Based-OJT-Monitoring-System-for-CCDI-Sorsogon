"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updatePersonalInformationAction } from "@/lib/actions/profile";
import { contactNumberError } from "@/lib/contact-number";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

export function PersonalInformationForm({ user, gmailAddress }: { gmailAddress?: string; user: { firstName: string; lastName: string; email: string; phone: string | null } }) {
  const router = useRouter();
  const [gmail, setGmail] = useState(gmailAddress ?? "");
  const [phone, setPhone] = useState(user.phone ?? "");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ error?: string; success?: boolean } | null>(null);
  const phoneError = contactNumberError(phone);
  function save(form: FormData) {
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await updatePersonalInformationAction(form);
        setMessage(result);
        if (result.success) router.refresh();
      } catch { setMessage({ error: "Could not save. Check your connection and try again." }); }
    });
  }
  return (
    <form action={save}>
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="firstName">First Name</Label>
          <Input id="firstName" name="firstName" defaultValue={user.firstName} required maxLength={100} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="lastName">Last Name</Label>
          <Input id="lastName" name="lastName" defaultValue={user.lastName} required maxLength={100} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Sign-in Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" defaultValue={user.email} required maxLength={254} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Contact Number</Label>
          <Input id="phone" name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" pattern="[0-9]{11}" title="Enter exactly 11 digits, using numbers only." value={phone} onChange={(event) => setPhone(event.target.value)} aria-invalid={!!phoneError} aria-describedby="phone-hint" className={phoneError ? "border-destructive text-destructive focus-visible:border-destructive focus-visible:ring-destructive" : undefined} />
          <p id="phone-hint" aria-live="polite" className={`text-xs ${phoneError ? "text-destructive" : "text-muted-foreground"}`}>{phoneError ?? "Optional · 11 digits, numbers only."}</p>
        </div>
        {gmailAddress !== undefined && (
          <div className="space-y-2">
            <Label htmlFor="gmailAddress">Gmail Address (optional)</Label>
            <Input id="gmailAddress" name="gmailAddress" type="email" autoComplete="off" value={gmail} onChange={(event) => setGmail(event.target.value)} maxLength={254} aria-describedby="gmail-hint" />
            <p id="gmail-hint" className="text-xs text-muted-foreground">Your assigned supervisor can see this address.</p>
          </div>
        )}
      </fieldset>
      <Separator className="my-4" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div aria-live="polite">
          {message?.error && <p role="alert" className="text-sm text-destructive">{message.error}</p>}
          {message?.success && <p role="status" className="text-sm text-green-700 dark:text-green-400">Personal information saved.</p>}
        </div>
        <Button type="submit" disabled={pending || !!phoneError}>{pending ? "Saving..." : "Save Changes"}</Button>
      </div>
    </form>
  );
}
