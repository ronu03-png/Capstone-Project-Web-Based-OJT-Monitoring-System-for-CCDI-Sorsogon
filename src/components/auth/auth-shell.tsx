import Image from "next/image";

export function AuthShell({ children }: { children: React.ReactNode }) {
  const year = new Date().getFullYear();

  return (
    <div className="grid min-h-screen w-full bg-background lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between gap-12 overflow-hidden bg-sidebar p-10 text-sidebar-foreground lg:flex xl:p-14 2xl:p-16">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
            backgroundSize: "28px 28px",
          }}
        />
        <div className="relative z-10 flex items-center gap-4">
          <div className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-white p-2 shadow-sm">
            <Image
              src="/assets/ccdi-logo.png"
              alt="CCDI Sorsogon logo"
              width={48}
              height={48}
              className="h-auto w-full object-contain"
              priority
            />
          </div>
          <div>
            <p className="text-lg leading-tight font-semibold xl:text-xl">CCDI Sorsogon</p>
            <p className="mt-1 text-sm text-sidebar-foreground/80 xl:text-base">OJT Monitoring System</p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl space-y-6">
          <h1 className="text-4xl leading-tight font-semibold tracking-tight xl:text-5xl">
            Monitor. Track. Evaluate. Complete.
          </h1>
          <p className="text-lg leading-relaxed text-sidebar-foreground/80 xl:text-xl">
            One centralized platform for students, advisers, company supervisors,
            coordinators, and administrators to manage the entire On-the-Job
            Training program from application to completion.
          </p>
        </div>

        <p className="relative z-10 text-sm leading-relaxed text-sidebar-foreground/70">
          © {year} Computer Communication Development Institute &ndash; Sorsogon
        </p>
      </div>

      <div className="flex items-center justify-center px-6 py-10 sm:p-10 xl:p-14">
        <div className="w-full max-w-lg">{children}</div>
      </div>
    </div>
  );
}
