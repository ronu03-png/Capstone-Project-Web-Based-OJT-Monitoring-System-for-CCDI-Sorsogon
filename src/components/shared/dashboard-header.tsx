import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function DashboardHeader({ title, description, actionLabel, actionHref }: {
  title: string;
  description: string;
  actionLabel: string;
  actionHref: string;
}) {
  return (
    <section className="relative isolate overflow-hidden rounded-2xl border border-blue-900/20 bg-linear-to-br from-[#0f3260] via-[#1b4d8c] to-[#176d86] px-6 py-7 text-white shadow-sm sm:px-8 sm:py-8">
      <div aria-hidden="true" className="pointer-events-none absolute -top-28 -right-16 -z-10 size-80 rounded-full border border-white/10 bg-white/5" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-4 -bottom-44 -z-10 size-80 rounded-full border border-white/10" />
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="mb-2 text-xs font-medium tracking-widest text-blue-100 uppercase">CCDI Sorsogon</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-blue-100">{description}</p>
        </div>
        <Button asChild variant="outline" className="w-fit max-w-full shrink-0 border-white/80 bg-white bg-none text-[#123a6b] shadow-sm hover:border-white hover:bg-blue-50 hover:text-[#123a6b] focus-visible:ring-white">
          <Link href={actionHref}>{actionLabel}<ArrowUpRight className="ml-2 size-4" aria-hidden="true" /></Link>
        </Button>
      </div>
    </section>
  );
}
