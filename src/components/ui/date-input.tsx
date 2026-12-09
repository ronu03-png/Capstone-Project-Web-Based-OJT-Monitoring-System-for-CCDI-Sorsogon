"use client";

import { useRef, useState, useEffect } from "react";
import { Calendar } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function toMMDDYYYY(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d.getTime())) return "";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${mm}/${dd}/${yyyy}`;
}

function toISODate(mmddyyyy: string): string {
  const m = mmddyyyy.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return "";
  const mm = m[1].padStart(2, "0");
  const dd = m[2].padStart(2, "0");
  const yyyy = m[3];
  // Validate month and day ranges
  const month = Number(mm);
  const day = Number(dd);
  if (month < 1 || month > 12 || day < 1 || day > 31) return "";
  return `${yyyy}-${mm}-${dd}`;
}

interface DateInputProps {
  value: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  id?: string;
  name?: string;
}

export function DateInput({
  value,
  onChange,
  placeholder = "mm/dd/yyyy",
  required,
  disabled,
  className,
  id,
  name,
}: DateInputProps) {
  const hiddenRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(toMMDDYYYY(value));
  const [showPicker, setShowPicker] = useState(false);

  // Sync when value prop changes externally
  useEffect(() => {
    setText(toMMDDYYYY(value));
  }, [value]);

  function handleTextChange(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value;
    setText(raw);
    const iso = toISODate(raw);
    if (iso || raw === "") {
      onChange(iso);
    }
  }

  function handleTextBlur() {
    // Normalize display on blur
    const iso = toISODate(text);
    if (iso) {
      setText(toMMDDYYYY(iso));
      onChange(iso);
    } else if (!text.trim()) {
      onChange("");
    } else {
      // Invalid format — keep what they typed for now
      // but mark it as cleared for submission
      onChange("");
    }
  }

  function handlePickerClick() {
    if (hiddenRef.current) {
      hiddenRef.current.showPicker?.();
    }
  }

  function handlePickerChange(e: React.ChangeEvent<HTMLInputElement>) {
    const iso = e.target.value;
    onChange(iso);
    setText(toMMDDYYYY(iso));
    setShowPicker(false);
  }

  return (
    <div className={cn("relative", className)}>
      <input
        ref={hiddenRef}
        type="date"
        value={value}
        onChange={handlePickerChange}
        className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
        tabIndex={-1}
        aria-hidden="true"
      />
      <div className="relative flex items-center">
        <Input
          id={id}
          name={name}
          type="text"
          value={text}
          onChange={handleTextChange}
          onBlur={handleTextBlur}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          className="pr-9"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute right-1 h-7 w-7 text-muted-foreground"
          onClick={handlePickerClick}
          tabIndex={-1}
        >
          <Calendar className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
