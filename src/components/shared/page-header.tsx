export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div data-slot="page-header" className="relative mb-6 flex flex-col gap-3 rounded-xl border border-primary/10 border-l-[3px] border-l-primary bg-linear-to-r from-blue-50/90 via-card to-card px-5 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between dark:border-border dark:border-l-primary dark:from-[var(--panel-header)] dark:to-[var(--panel-body)] dark:inset-shadow-[0_1px_0_0_rgba(255,255,255,0.08)] print:border-0 print:bg-none print:p-0 print:shadow-none print:inset-shadow-none">
      <div className="min-w-0">
        <h1 className="text-xl leading-tight font-semibold tracking-tight text-foreground sm:text-2xl">{title}</h1>
        {description && <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
