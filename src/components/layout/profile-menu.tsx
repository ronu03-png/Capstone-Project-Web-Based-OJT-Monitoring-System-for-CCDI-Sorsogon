"use client";

import Link from "next/link";
import { ChevronDown, LogOut, Settings as SettingsIcon } from "lucide-react";

import { logoutAction } from "@/lib/actions/auth";
import { ROLE_LABELS, ROLE_BASE_PATH } from "@/lib/roles";
import type { UserRole } from "@/lib/db/database.types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface ProfileMenuUser {
  firstName: string;
  lastName: string;
  email: string;
  gmailAddress?: string;
  phone?: string | null;
  avatarUrl: string | null;
  role: UserRole;
}

export function ProfileMenu({ user }: { user: ProfileMenuUser }) {
  const initials = `${user.firstName[0] ?? ""}${user.lastName[0] ?? ""}`.toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex cursor-pointer items-center gap-2 rounded-md p-1.5 outline-none hover:bg-accent">
        <Avatar className="size-8">
          <AvatarImage src={user.avatarUrl ?? undefined} alt={`${user.firstName} ${user.lastName}`} />
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
        <div className="hidden text-left leading-tight sm:block">
          <p className="text-sm font-semibold">
            {user.firstName} {user.lastName}
          </p>
          <p className="text-xs text-muted-foreground">{ROLE_LABELS[user.role]}</p>
        </div>
        <ChevronDown className="hidden size-4 text-muted-foreground sm:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={user.role === "STUDENT" ? "w-72 max-w-[calc(100vw-1rem)]" : "w-60"}>
        <DropdownMenuLabel className="font-normal">
          <p className="text-sm font-semibold text-foreground">
            {user.firstName} {user.lastName}
          </p>
          {user.role === "STUDENT" ? (
            <dl className="mt-3 space-y-2 text-xs">
              <div>
                <dt className="text-muted-foreground">Sign-in Email</dt>
                <dd className="wrap-anywhere">{user.email}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Gmail Address</dt>
                <dd className="wrap-anywhere">{user.gmailAddress || "Not added"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Contact Number</dt>
                <dd>{user.phone || "Not added"}</dd>
              </div>
            </dl>
          ) : (
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`${ROLE_BASE_PATH[user.role]}/settings`}>
            <SettingsIcon className="size-4" />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onSelect={(event) => {
            event.preventDefault();
            void logoutAction();
          }}
        >
          <LogOut className="size-4" />
          Logout
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
