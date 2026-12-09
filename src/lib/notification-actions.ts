"use server";

import { supabaseAdmin } from "@/lib/db/supabase";
import { getCurrentUser } from "@/lib/auth/dal";

export async function getNotificationPreviewsAction() {
  try {
    const user = await getCurrentUser();
    if (!user?.id) return { notifications: [] as { id: string; title: string; message: string; link: string | null; isRead: boolean }[], unreadCount: 0 };

    const [{ data: notifications }, { count: unreadCount }] = await Promise.all([
      supabaseAdmin
        .from("notifications")
        .select("id, title, message, link, is_read")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(6),
      supabaseAdmin
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("is_read", false),
    ]);

    return {
      notifications: (notifications ?? []).map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        link: n.link,
        isRead: n.is_read,
      })),
      unreadCount: unreadCount ?? 0,
    };
  } catch {
    return { notifications: [] as { id: string; title: string; message: string; link: string | null; isRead: boolean }[], unreadCount: 0 };
  }
}

export async function markNotificationReadAction(notificationId: string) {
  try {
    const user = await getCurrentUser();
    if (!user?.id) return { error: "Not authenticated." };

    const { error } = await supabaseAdmin
      .from("notifications")
      .update({ is_read: true })
      .eq("id", notificationId)
      .eq("user_id", user.id);

    if (error) return { error: error.message };
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}

export async function markAllNotificationsReadAction() {
  try {
    const user = await getCurrentUser();
    if (!user?.id) return { error: "Not authenticated." };

    const { error } = await supabaseAdmin
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", user.id)
      .eq("is_read", false);

    if (error) return { error: error.message };
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}
