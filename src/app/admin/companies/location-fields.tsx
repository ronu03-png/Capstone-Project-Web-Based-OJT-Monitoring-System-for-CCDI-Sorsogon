"use client";

import { useState } from "react";
import { Label } from "@/components/ui/label";
import { companyLocationParts } from "@/lib/company-location";

export function CompanyLocationFields({ defaultValue = "", idPrefix }: { defaultValue?: string; idPrefix: string }) {
  const initial = companyLocationParts(defaultValue);
  const [region, setRegion] = useState(initial.region);
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-location`}>Location</Label>
        <select id={`${idPrefix}-location`} name="locationRegion" value={region} onChange={(event) => setRegion(event.target.value)} className="flex h-9 w-full rounded-md border border-input bg-card px-3 text-sm">
          <option value="">Select location...</option>
          <option value="Within Sorsogon">Within Sorsogon</option>
          <option value="Outside Sorsogon">Outside Sorsogon</option>
        </select>
      </div>
    </div>
  );
}
