"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cancelWeeklyReportAction } from "./actions";

export function CancelReportButton({ reportId }: { reportId: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleCancel() {
    if (!window.confirm("Cancel this weekly report submission? It will be removed and you can create a new one.")) return;
    setError(null);
    startTransition(async () => {
      try {
        const res = await cancelWeeklyReportAction(reportId);
        if (res?.error) {
          setError(res.error);
        } else {
          router.refresh();
        }
      } catch {
        setError("Connection failed. Please check your network and try again.");
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isPending}
        onClick={handleCancel}
        className="text-muted-foreground"
      >
        <X className="mr-1 h-4 w-4" />
        {isPending ? "Cancelling..." : "Cancel"}
      </Button>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </>
  );
}
