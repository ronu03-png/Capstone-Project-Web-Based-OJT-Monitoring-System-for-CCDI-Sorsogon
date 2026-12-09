"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { supabaseAdmin } from "@/lib/db/supabase";
import { verifyPassword } from "@/lib/auth/password";
import { createSession, deleteSession } from "@/lib/auth/session";
import { getSession, homeForRole } from "@/lib/auth/dal";
import { loginSchema, type LoginFormState } from "@/lib/validations/auth";
import { logAudit } from "@/lib/audit";
import { ROLE_BASE_PATH } from "@/lib/roles";

const invalidCredentials = "Invalid credentials. Please check your username, student ID, or email and password.";
const signInUnavailable = "Sign-in is temporarily unavailable. Please try again in a moment.";
const signInTimeout = "The sign-in request timed out. Check your connection and try again.";
const SIGN_IN_LOOKUP_TIMEOUT_MS = 30_000;
const SIGN_IN_LOG_TIMEOUT_MS = 8_000;
const SIGN_IN_USER_FIELDS = "id,role,status,password_hash,first_name,last_name";

function logLookupFailure(
  lookup: "user" | "student",
  status: number,
  error: { code: string; details: string | null },
  timedOut: boolean
) {
  const networkCode = status === 0
    ? error.details?.match(/\b(?:ENOTFOUND|EAI_AGAIN|EACCES|ECONNREFUSED|ECONNRESET|ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT)\b/)?.[0]
    : undefined;
  const code = error.code || networkCode || (timedOut ? "TIMEOUT" : "UNKNOWN");
  console.error(`Sign-in database lookup failed (${lookup}, status ${status}, ${code})`);
}

export async function loginAction(
  _prevState: LoginFormState,
  formData: FormData
): Promise<LoginFormState> {
  const parsed = loginSchema.safeParse({
    identifier: formData.get("identifier"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }

  let target: string;
  try {
    const { identifier, password } = parsed.data;
    const filterValue = JSON.stringify(identifier);
    const lookupDeadline = AbortSignal.timeout(SIGN_IN_LOOKUP_TIMEOUT_MS);
    const userLookup = await supabaseAdmin
      .from("users")
      .select(SIGN_IN_USER_FIELDS)
      .or(`email.eq.${filterValue},username.eq.${filterValue}`)
      .abortSignal(lookupDeadline)
      .maybeSingle();

    if (userLookup.error) {
      logLookupFailure("user", userLookup.status, userLookup.error, lookupDeadline.aborted);
      return { error: lookupDeadline.aborted ? signInTimeout : signInUnavailable };
    }

    let user = userLookup.data;
    if (!user) {
      const studentLookup = await supabaseAdmin
        .from("students")
        .select(`user:users(${SIGN_IN_USER_FIELDS})`)
        .eq("student_id", identifier)
        .abortSignal(lookupDeadline)
        .maybeSingle();

      if (studentLookup.error) {
        logLookupFailure("student", studentLookup.status, studentLookup.error, lookupDeadline.aborted);
        return { error: lookupDeadline.aborted ? signInTimeout : signInUnavailable };
      }

      const linkedUser = studentLookup.data?.user;
      user = (Array.isArray(linkedUser) ? linkedUser[0] : linkedUser) ?? null;
    }

    if (!user) {
      return { error: invalidCredentials };
    }

    const { id, role, status, password_hash, first_name, last_name } = user;
    if (!(await verifyPassword(password, password_hash))) {
      after(async () => {
        const { error } = await logAudit(
          { userId: id, action: "LOGIN_FAILED", description: "Invalid password attempt" },
          AbortSignal.timeout(SIGN_IN_LOG_TIMEOUT_MS),
        );
        if (error) console.error("Failed sign-in audit could not be saved");
      });
      return { error: invalidCredentials };
    }

    if (status === "DISABLED") {
      return { error: "Your account has been disabled. Please contact the administrator." };
    }
    if (status === "PENDING") {
      return { error: "Your account is pending activation. Please contact the administrator." };
    }

    const remember = formData.get("remember") === "on";
    await createSession(id, role, remember);
    const signedInAt = new Date().toISOString();
    after(async () => {
      const signal = AbortSignal.timeout(SIGN_IN_LOG_TIMEOUT_MS);
      const [lastLogin, audit] = await Promise.all([
        supabaseAdmin.from("users").update({ last_login_at: signedInAt }).eq("id", id)
          .or(`last_login_at.is.null,last_login_at.lt.${signedInAt}`).abortSignal(signal),
        logAudit({
          userId: id,
          action: "LOGIN",
          description: `${first_name} ${last_name} logged in`,
          entityType: "User",
          entityId: id,
        }, signal),
      ]);
      if (lastLogin.error) console.error("Last sign-in time could not be saved");
      if (audit.error) console.error("Successful sign-in audit could not be saved");
    });

    const nextPath = formData.get("next")?.toString();
    target = nextPath && nextPath.startsWith(ROLE_BASE_PATH[role]) ? nextPath : homeForRole(role);
  } catch (error) {
    console.error("Sign-in could not be completed", { errorType: error instanceof Error ? error.name : "unknown" });
    return { error: signInUnavailable };
  }

  redirect(target);
}

export async function logoutAction() {
  try {
    const session = await getSession();
    if (session) {
      await logAudit({ userId: session.userId, action: "LOGOUT", entityType: "User", entityId: session.userId });
    }
    await deleteSession();
    redirect("/login");
  } catch (e) {
    if (e instanceof Error && e.message.includes("NEXT_REDIRECT")) throw e;
    redirect("/login");
  }
}
