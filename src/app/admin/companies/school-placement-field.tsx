export function SchoolPlacementField({ defaultChecked = false }: { defaultChecked?: boolean }) {
  return <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
    <label className="flex items-start gap-2 text-sm font-medium">
      <input type="checkbox" name="isSchoolPlacement" defaultChecked={defaultChecked} className="mt-0.5 size-4 accent-[var(--primary)]" />
      School/CCDI placement
    </label>
    <p className="text-xs leading-relaxed text-muted-foreground">For CCDI offices and departments, such as the school library. Allows Admins to manage this placement&apos;s working days and holidays. Leave unchecked for external companies, including other schools.</p>
  </div>;
}
