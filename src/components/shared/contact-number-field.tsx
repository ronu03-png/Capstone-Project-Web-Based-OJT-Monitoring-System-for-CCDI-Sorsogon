"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { contactNumberError } from "@/lib/contact-number";

export function ContactNumberField({ id, defaultValue = "" }: { id: string; defaultValue?: string }) {
  const [value, setValue] = useState(defaultValue);
  const error = contactNumberError(value);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Contact Number</Label>
      <Input
        id={id}
        name="contactNumber"
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        placeholder="09XXXXXXXXX"
        pattern="[0-9]{11}"
        title="Enter exactly 11 digits, using numbers only."
        value={value}
        onChange={(event) => setValue(event.target.value)}
        aria-invalid={!!error}
        aria-describedby={`${id}-hint`}
        className={error ? "border-destructive text-destructive focus-visible:border-destructive focus-visible:ring-destructive" : undefined}
      />
      <p id={`${id}-hint`} aria-live="polite" className={`text-xs ${error ? "text-destructive" : "text-muted-foreground"}`}>
        {error ?? (value ? "11 digits entered." : "Optional · 11 digits, numbers only.")}
      </p>
    </div>
  );
}
