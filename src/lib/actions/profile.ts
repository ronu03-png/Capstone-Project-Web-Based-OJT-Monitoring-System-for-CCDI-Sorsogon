"use server";

import { revalidatePath } from "next/cache";

import { supabaseAdmin } from "@/lib/db/supabase";
import { getCurrentUser } from "@/lib/auth/dal";
import { contactNumberError } from "@/lib/contact-number";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { encryptStudentGmail } from "@/lib/student-gmail";
import { passwordChangeError } from "@/lib/password-change";

export async function changeOwnPasswordAction(form: FormData): Promise<{ success?: boolean; error?: string }> {
  try {
    const user = await getCurrentUser();
    const current = String(form.get("currentPassword") ?? "");
    const password = String(form.get("newPassword") ?? "");
    const confirmation = String(form.get("confirmPassword") ?? "");
    const validation = passwordChangeError(current, password, confirmation);
    if (validation) return { error: validation };
    const { data: account, error } = await supabaseAdmin.from("users").select("password_hash").eq("id", user.id).single();
    if (error || !account) return { error: "Could not verify your account. Please try again." };
    if (!await verifyPassword(current, account.password_hash)) return { error: "Your current password is incorrect." };
    const passwordHash = await hashPassword(password);
    const { data, error: updateError } = await supabaseAdmin.from("users")
      .update({ password_hash: passwordHash, updated_at: new Date().toISOString() })
      .eq("id", user.id).eq("password_hash", account.password_hash).select("id");
    if (updateError || !data?.length) return { error: "Could not update your password. Refresh and try again." };
    return { success: true };
  } catch { return { error: "Could not change your password. Please check your connection and try again." }; }
}

export async function updatePersonalInformationAction(form: FormData): Promise<{ success?: boolean; error?: string }> {
  try {
    const user = await getCurrentUser();
    const firstName = String(form.get("firstName") ?? "").trim();
    const lastName = String(form.get("lastName") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    const phone = String(form.get("phone") ?? "");
    if (!firstName || !lastName || firstName.length > 100 || lastName.length > 100) return { error: "Enter your first and last name (up to 100 characters each)." };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return { error: "Enter a valid email address." };
    const gmailField = user.role === "STUDENT" && user.student ? form.get("gmailAddress") : null;
    const gmailAddress = typeof gmailField === "string" ? gmailField.trim() : null;
    if (gmailAddress && (gmailAddress.length > 254 || !/^[a-z0-9]+(?:[.+][a-z0-9]+)*@gmail\.com$/i.test(gmailAddress))) {
      return { error: "Enter a valid @gmail.com address or leave it blank." };
    }
    const gmailUpdate = gmailAddress === null || !user.student ? {} : {
      gmail_address_encrypted: gmailAddress ? await encryptStudentGmail(gmailAddress, user.student.id) : null,
    };
    const phoneError = contactNumberError(phone);
    if (phoneError) return { error: phoneError };

    // The account is the source of truth for personal contact information.
    const { data, error } = await supabaseAdmin.from("users")
      .update({ first_name: firstName, last_name: lastName, ...(email === user.email ? {} : { email }), phone: phone || null, updated_at: new Date().toISOString() })
      .eq("id", user.id).select("id");
    if (error) return { error: error.code === "23505" ? "That email address is already registered." : "Could not save your information. Please try again." };
    if (!data?.length) return { error: "Your account could not be updated. Please refresh and try again." };
    if (user.role === "STUDENT") {
      const { error: studentError } = await supabaseAdmin.from("students")
        .update({ first_name: firstName, last_name: lastName, contact_number: phone || null, ...gmailUpdate, updated_at: new Date().toISOString() })
        .eq("user_id", user.id);
      if (studentError) {
        revalidatePath("/", "layout");
        return { error: "Your account was saved, but the student record could not be refreshed. Please save again to finish syncing." };
      }
    }
    revalidatePath("/", "layout");
    return { success: true };
  } catch {
    return { error: "Could not save your information. Please check your connection and try again." };
  }
}

export async function updateAvatarAction(avatarDataUrl: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "Not authenticated." };

    if (!avatarDataUrl.startsWith("data:image/")) {
      return { error: "Invalid image file." };
    }

    if (avatarDataUrl.length > 500_000) {
      return { error: "Image is too large. Please choose a smaller image." };
    }

    const { error } = await supabaseAdmin
      .from("users")
      .update({ avatar_url: avatarDataUrl, updated_at: new Date().toISOString() })
      .eq("id", user.id);

    if (error) return { error: error.message };

    revalidatePath("/", "layout");
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}
