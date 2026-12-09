"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Bell, AlertCircle } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  getNotificationPreviewsAction,
  markNotificationReadAction,
} from "@/lib/notification-actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface NotificationPreview {
  id: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
}

export function NotificationBell({ viewAllHref }: { viewAllHref: string }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [notifications, setNotifications] = useState<NotificationPreview[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [fetchError, setFetchError] = useState(false);

  function load() {
    startTransition(async () => {
      try {
        const res = await getNotificationPreviewsAction();
        setNotifications(res.notifications);
        setUnreadCount(res.unreadCount);
        setFetchError(false);
      } catch {
        setFetchError(true);
      }
    });
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, []);

  function openNotification(n: NotificationPreview) {
    const href = n.link ?? viewAllHref;
    router.push(href);
    if (!n.isRead) {
      startTransition(async () => {
        try {
          await markNotificationReadAction(n.id);
          load();
        } catch {
          // silently fail; badge will refresh on next interval
        }
      });
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="relative cursor-pointer rounded-md p-2 text-muted-foreground outline-none hover:bg-accent hover:text-foreground"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
      >
        <Bell className="size-5" />
        {unreadCount > 0 && (
          <span className="absolute top-0.5 right-0.5 flex size-4 items-center justify-center rounded-full bg-brand-accent text-[10px] font-semibold text-brand-accent-foreground">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel>
          Notifications {unreadCount > 0 && `(${unreadCount})`}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {fetchError ? (
          <p className="flex items-center justify-center gap-1 px-2 py-6 text-center text-sm text-red-600">
            <AlertCircle className="h-4 w-4" /> Could not load notifications.
          </p>
        ) : notifications.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-muted-foreground">
            You&apos;re all caught up.
          </p>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            {notifications.map((n) => (
              <DropdownMenuItem
                key={n.id}
                onSelect={() => openNotification(n)}
                className={cn(
                  "cursor-pointer flex-col items-start gap-0.5 py-2 whitespace-normal",
                  !n.isRead && "bg-accent/60"
                )}
              >
                <span className="flex w-full items-center gap-2">
                  {!n.isRead && <span className="size-1.5 shrink-0 rounded-full bg-brand-accent" />}
                  <span className="text-sm font-medium text-foreground">{n.title}</span>
                </span>
                <span className="line-clamp-2 text-xs text-muted-foreground">{n.message}</span>
              </DropdownMenuItem>
            ))}
          </div>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={viewAllHref} className="justify-center text-sm font-medium text-primary">
            View all notifications
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
