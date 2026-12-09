"use client";

import { useState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Sun, Moon, Monitor } from "lucide-react";
import { TEXT_SIZE_COOKIE, MOTION_COOKIE } from "@/lib/display-preferences";

const subscribe = () => () => {};
const themes = [{ value: "light", label: "Light", icon: Sun }, { value: "dark", label: "Dark", icon: Moon }, { value: "system", label: "System", icon: Monitor }];

export function AppearanceSettings({ initialTextSize, initialReducedMotion }: { initialTextSize: "standard" | "large"; initialReducedMotion: boolean }) {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const [textSize, setTextSize] = useState(initialTextSize);
  const [reduceMotion, setReduceMotion] = useState(initialReducedMotion);
  const [saved, setSaved] = useState(false);
  function savePreference(key: string, value: string, attribute: string) {
    document.cookie = `${key}=${value}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    document.documentElement.setAttribute(attribute, value);
    setSaved(true);
  }
  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Color theme</legend>
        <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Color theme">
          {themes.map(({ value, label, icon: Icon }) => (
            <label key={value} className={`relative flex cursor-pointer flex-col items-center gap-2 rounded-lg border p-3 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring ${mounted && theme === value ? "border-primary bg-primary/10 font-semibold text-primary" : "bg-card hover:bg-muted/50"}`}>
              <input type="radio" name="theme" value={value} checked={mounted && theme === value} disabled={!mounted} onChange={() => { setTheme(value); setSaved(true); }} className="sr-only" />
              <Icon className="size-5" aria-hidden="true" />{label}
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">System follows your device’s appearance. Theme choice is remembered in this browser.</p>
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <label htmlFor="text-size" className="text-sm font-medium">Text size<span className="mt-1 block text-xs font-normal text-muted-foreground">Increase text throughout the interface.</span></label>
        <select id="text-size" value={textSize} onChange={(event) => { const size = event.target.value === "large" ? "large" : "standard"; setTextSize(size); savePreference(TEXT_SIZE_COOKIE, size, "data-text-size"); }} className="h-9 rounded-lg border bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring">
          <option value="standard">Standard</option><option value="large">Larger</option>
        </select>
      </div>
      <label className="flex cursor-pointer items-center justify-between gap-4 border-t pt-4">
        <span className="text-sm font-medium">Reduce motion<span className="mt-1 block text-xs font-normal text-muted-foreground">Turn off card hover animations and reduce interface transitions. Your device&apos;s reduced-motion preference is also respected.</span></span>
        <input type="checkbox" checked={reduceMotion} onChange={(event) => { setReduceMotion(event.target.checked); savePreference(MOTION_COOKIE, String(event.target.checked), "data-reduce-motion"); }} className="size-4 accent-[var(--primary)]" />
      </label>
      {saved && <p role="status" className="text-xs text-primary">Appearance preferences saved in this browser.</p>}
    </div>
  );
}
