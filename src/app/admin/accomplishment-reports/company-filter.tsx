"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CompanyFilter({ companies, value }: { companies: { id: string; name: string }[]; value: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function update(company: string) {
    startTransition(() => router.push(`/admin/accomplishment-reports${company ? `?company=${encodeURIComponent(company)}` : ""}`));
  }
  return (
    <div className="flex flex-wrap items-center gap-3" aria-busy={pending}>
      <label htmlFor="report-company" className="text-sm font-medium">Company</label>
      <select id="report-company" value={value} disabled={pending} onChange={(event) => update(event.target.value)} className="h-10 w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm sm:w-auto sm:max-w-lg">
        <option value="">All companies</option>
        {value && !companies.some((company) => company.id === value) && <option value={value}>Company unavailable</option>}
        {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
      </select>
      {value && <Button variant="ghost" size="sm" disabled={pending} onClick={() => update("")}>Clear filter</Button>}
      {pending && <span role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Loading reports…</span>}
    </div>
  );
}
