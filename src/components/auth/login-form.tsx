"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Eye, EyeOff, Loader2 } from "lucide-react";

import { loginAction } from "@/lib/actions/auth";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const [state, action, pending] = useActionState(loginAction, undefined);
  const [identifier, setIdentifier] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={action} className="space-y-6">
      <div className="mb-2 flex items-center gap-4 lg:hidden">
        <Image
          src="/assets/ccdi-logo.png"
          alt="CCDI Sorsogon logo"
          width={56}
          height={56}
          className="size-14 shrink-0 object-contain"
        />
        <div>
          <p className="text-lg leading-tight font-semibold">CCDI Sorsogon</p>
          <p className="mt-1 text-sm text-muted-foreground">OJT Monitoring System</p>
        </div>
      </div>

      <div>
        <h2 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">Welcome back</h2>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          Sign in to continue to your OJT dashboard.
        </p>
      </div>

      {!pending && state?.error && (
        <div
          role="alert"
          className="rounded-lg border border-status-danger/30 bg-status-danger-bg px-4 py-3 text-base text-status-danger"
        >
          {state.error}
        </div>
      )}

      {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}

      <div className="space-y-2.5">
        <Label htmlFor="identifier" className="text-base">Username / Student ID / Email</Label>
        <Input
          id="identifier"
          name="identifier"
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          placeholder="e.g. 2026-001"
          autoComplete="username"
          className="h-13 rounded-lg px-4 text-base"
          required
        />
        {state?.fieldErrors?.identifier && (
          <p className="text-sm text-status-danger">{state.fieldErrors.identifier[0]}</p>
        )}
      </div>

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Label htmlFor="password" className="text-base">Password</Label>
          <Link href="/forgot-password" className="py-1 text-sm font-medium text-primary hover:underline">
            Forgot password?
          </Link>
        </div>
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            className="h-13 rounded-lg pr-14 pl-4 text-base"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute top-1/2 right-1 flex size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
          >
            {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        </div>
        {state?.fieldErrors?.password && (
          <p className="text-sm text-status-danger">{state.fieldErrors.password[0]}</p>
        )}
      </div>

      <div className="flex items-center gap-3">
        <Checkbox id="remember" name="remember" className="size-5" />
        <Label htmlFor="remember" className="min-h-11 cursor-pointer text-base font-normal text-muted-foreground">
          Remember me
        </Label>
      </div>

      <Button type="submit" className="h-13 w-full rounded-lg text-base [&_svg]:size-5" disabled={pending}>
        {pending && <Loader2 className="size-4 animate-spin" />}
        {pending ? "Signing in..." : "Login"}
      </Button>

      <p role="status" className={pending ? "text-center text-sm leading-relaxed text-muted-foreground" : "sr-only"}>
        {pending ? "Checking your account. This may take longer on a slow connection." : ""}
      </p>

      <p className="text-center text-sm leading-relaxed text-muted-foreground">
        Trouble logging in? Contact your OJT administrator.
      </p>
    </form>
  );
}
