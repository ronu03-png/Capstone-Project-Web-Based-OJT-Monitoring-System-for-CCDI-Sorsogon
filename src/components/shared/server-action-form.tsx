"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

export function ServerActionForm({
  action,
  children,
  className,
  onSuccess,
}: {
  action: (formData: FormData) => Promise<{ error?: string; success?: boolean } | undefined>;
  children: React.ReactNode;
  className?: string;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      try {
        const res = await action(formData);
        if (res?.error) {
          setError(res.error);
        } else {
          if (onSuccess) onSuccess();
          router.refresh();
        }
      } catch {
        setError("Connection failed. Please check your network and try again.");
      }
    });
  }

  return (
    <form action={handleSubmit} className={className}>
      {children}
      {isPending && (
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" /> Submitting...
        </p>
      )}
      {error && (
        <p className="text-sm text-red-600">{error}</p>
      )}
    </form>
  );
}
