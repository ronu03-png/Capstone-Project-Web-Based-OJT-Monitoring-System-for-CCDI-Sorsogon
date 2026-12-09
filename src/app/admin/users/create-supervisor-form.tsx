"use client";

import { useState, useTransition } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { createSupervisorAccountAction } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CreateSupervisorForm({ companies }: { companies: { id: string; name: string }[] }) {
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  function handleSubmit(formData: FormData) {
    setMessage(null);
    startTransition(async () => {
      try {
        const res = await createSupervisorAccountAction(formData);
        if (res.success) {
          setMessage({ type: "success", text: formData.get("password") ? "Supervisor registered with the temporary password you entered." : "Supervisor registered. Default password: Password123!" });
        } else {
          setMessage({ type: "error", text: res.error ?? "Unable to register supervisor." });
        }
      } catch {
        setMessage({ type: "error", text: "Connection failed. Please check your network and try again." });
      }
    });
  }

  return (
    <form action={handleSubmit} className="space-y-6">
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

      <fieldset className="min-w-0 space-y-4 border-0 border-b pb-6">
        <legend className="mb-4 text-sm font-semibold">Personal Details</legend>
        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="firstName">First Name *</Label>
          <Input id="firstName" name="firstName" placeholder="Juan" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lastName">Last Name *</Label>
          <Input id="lastName" name="lastName" placeholder="Dela Cruz" required />
        </div>
        </div>
      </fieldset>

      <fieldset className="min-w-0 space-y-4 border-0 border-b pb-6">
        <legend className="mb-4 text-sm font-semibold">Work Details</legend>
        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="companyId">Assigned Company <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <select
            id="companyId"
            name="companyId"
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
          >
            <option value="">Select company...</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="contactNumber">Phone Number <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <Input id="contactNumber" name="contactNumber" placeholder="09XX-XXX-XXXX" />
        </div>
        </div>
      </fieldset>

      <fieldset className="min-w-0 space-y-4 border-0 border-b pb-6">
        <legend className="mb-4 text-sm font-semibold">Sign-in Details</legend>
        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email *</Label>
          <Input id="email" name="email" type="email" placeholder="supervisor@ccdi.edu.ph" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="username">Sign-in Name *</Label>
          <Input id="username" name="username" placeholder="supervisor1" required />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="password">Temporary Password <span className="font-normal text-muted-foreground">(optional)</span></Label>
          <Input id="password" name="password" type="password" autoComplete="new-password" placeholder="Leave blank to use the default password" aria-describedby="password-help" />
          <p id="password-help" className="text-xs text-muted-foreground">Default password: Password123!</p>
        </div>
        </div>
      </fieldset>

      <p className="text-xs text-muted-foreground">Fields marked * are required.</p>
      <Button type="submit" disabled={isPending} className="w-full sm:w-auto">
        {isPending ? "Registering supervisor..." : "Register Supervisor"}
      </Button>
    </form>
  );
}
