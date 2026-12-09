"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/db/supabase";
import type { Database } from "@/lib/db/database.types";
import { hashPassword } from "@/lib/auth/password";

export async function deployStudentAction(formData: FormData) {
  try {
    const studentId = formData.get("studentId") as string;
    const companyId = formData.get("companyId") as string;
    const supervisorName = formData.get("supervisorName") as string;
    const designation = formData.get("designation") as string;
    const startDate = formData.get("startDate") as string;
    const expectedEndDate = formData.get("expectedEndDate") as string;
    const scheduleTimeIn = formData.get("scheduleTimeIn") as string;
    const scheduleTimeOut = formData.get("scheduleTimeOut") as string;

    if (!studentId || !companyId) return { error: "Student and company are required." };

    const { data: company } = await supabaseAdmin
      .from("companies")
      .select("*")
      .eq("id", companyId)
      .single();

    if (!company) return { error: "Company not found." };

    const { error } = await supabaseAdmin
      .from("students")
      .update({
        company_id: companyId,
        company_name: company.name,
        company_address: company.address,
        supervisor_name: supervisorName || null,
        designation: designation || null,
        start_date: startDate || null,
        expected_end_date: expectedEndDate || null,
        schedule_time_in: scheduleTimeIn || null,
        schedule_time_out: scheduleTimeOut || null,
        status: "ONGOING",
      })
      .eq("id", studentId);

    if (error) return { error: error.message };

    revalidatePath("/admin/students");
    revalidatePath(`/admin/students/${studentId}`);
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}

export async function assignStudentAction(formData: FormData) {
  try {
    const studentId = formData.get("studentId") as string;
    const companyId = formData.get("companyId") as string;
    const supervisorId = formData.get("supervisorId") as string;

    if (!studentId) return { error: "Student ID is required." };

    const { data: student } = await supabaseAdmin
      .from("students")
      .select("company_id, supervisor_id, required_hours, start_date")
      .eq("id", studentId)
      .single();
    if (!student) return { error: "Student not found." };

    const updateData: Record<string, string | null> = {};

    if (companyId) {
      const { data: company } = await supabaseAdmin
        .from("companies")
        .select("*")
        .eq("id", companyId)
        .single();
      if (!company) return { error: "Company not found." };
      updateData.company_id = companyId;
      updateData.company_name = company.name;
      updateData.company_address = company.address;
      updateData.status = "ONGOING";
    }

    if (supervisorId) {
      const { data: supervisor } = await supabaseAdmin
        .from("users")
        .select("first_name, last_name")
        .eq("id", supervisorId)
        .eq("role", "SUPERVISOR")
        .single();
      if (!supervisor) return { error: "Supervisor not found." };
      updateData.supervisor_id = supervisorId;
      updateData.supervisor_name = `${supervisor.first_name} ${supervisor.last_name}`;
      updateData.status = "ONGOING";
    }

    if (Object.keys(updateData).length === 0) return { error: "Select at least one assignment." };

    const finalCompanyId = updateData.company_id ?? student.company_id;
    const finalSupervisorId = updateData.supervisor_id ?? student.supervisor_id;
    if (finalCompanyId && finalSupervisorId && !student.start_date) {
      const start = new Date();
      const weeks = Math.ceil((student.required_hours ?? 500) / 40);
      const end = new Date(start);
      end.setDate(end.getDate() + weeks * 7);
      updateData.start_date = start.toISOString();
      updateData.expected_end_date = end.toISOString();
    }

    const { error } = await supabaseAdmin
      .from("students")
      .update(updateData as Database["public"]["Tables"]["students"]["Update"])
      .eq("id", studentId);

    if (error) return { error: error.message };

    revalidatePath("/admin/students");
    revalidatePath(`/admin/students/${studentId}`);
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}

export async function batchAssignStudentsAction(formData: FormData) {
  try {
    const studentIds = formData.getAll("studentIds") as string[];
    const companyId = formData.get("companyId") as string;
    const supervisorId = formData.get("supervisorId") as string;

    if (!studentIds.length) return { error: "No students selected." };
    if (!companyId && !supervisorId) return { error: "Select a company or supervisor." };

    // Fetch company
    let companyName: string | null = null;
    let companyAddress: string | null = null;
    if (companyId) {
      const { data: company } = await supabaseAdmin
        .from("companies")
        .select("name, address")
        .eq("id", companyId)
        .single();
      if (!company) return { error: "Company not found." };
      companyName = company.name;
      companyAddress = company.address;
    }

    // Fetch supervisor
    let supervisorName: string | null = null;
    if (supervisorId) {
      const { data: supervisor } = await supabaseAdmin
        .from("users")
        .select("first_name, last_name")
        .eq("id", supervisorId)
        .eq("role", "SUPERVISOR")
        .single();
      if (!supervisor) return { error: "Supervisor not found." };
      supervisorName = `${supervisor.first_name} ${supervisor.last_name}`;
    }

    // Build update object
    const updateData: Record<string, string | null> = {};
    if (companyId) {
      updateData.company_id = companyId;
      updateData.company_name = companyName;
      updateData.company_address = companyAddress;
      updateData.status = "ONGOING";
    }
    if (supervisorId) {
      updateData.supervisor_id = supervisorId;
      updateData.supervisor_name = supervisorName;
      updateData.status = "ONGOING";
    }

    // Apply to all selected students
    const { error } = await supabaseAdmin
      .from("students")
      .update(updateData as Database["public"]["Tables"]["students"]["Update"])
      .in("id", studentIds);

    if (error) return { error: error.message };

    revalidatePath("/admin/students");
    return { success: true, count: studentIds.length };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}

export async function deleteStudentsAction(formData: FormData) {
  try {
    const studentIds = formData.getAll("studentIds") as string[];
    if (!studentIds.length) return { error: "No students selected." };

    // Get user_ids linked to these students
    const { data: students } = await supabaseAdmin
      .from("students")
      .select("id, user_id")
      .in("id", studentIds);

    const userIds = (students ?? []).map((s) => s.user_id).filter(Boolean);

    // Get weekly report IDs for these students
    const { data: reports } = await supabaseAdmin
      .from("weekly_reports")
      .select("id")
      .in("student_id", studentIds);
    const reportIds = (reports ?? []).map((r) => r.id);

    // Delete related records first
    if (reportIds.length) {
      await supabaseAdmin.from("weekly_report_activities").delete().in("weekly_report_id", reportIds);
      await supabaseAdmin.from("weekly_reports").delete().in("id", reportIds);
    }
    await supabaseAdmin.from("dtr_records").delete().in("student_id", studentIds);
    await supabaseAdmin.from("tasks").delete().in("student_id", studentIds);
    await supabaseAdmin.from("ojt_evaluations").delete().in("student_id", studentIds);
    await supabaseAdmin.from("narrative_reports").delete().in("student_id", studentIds);
    if (userIds.length) {
      await supabaseAdmin.from("notifications").delete().in("user_id", userIds);
      await supabaseAdmin.from("audit_logs").delete().in("user_id", userIds);
    }

    // Delete students then users
    await supabaseAdmin.from("students").delete().in("id", studentIds);
    if (userIds.length) {
      await supabaseAdmin.from("users").delete().in("id", userIds);
    }

    revalidatePath("/admin/students");
    return { success: true, count: studentIds.length };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}

export async function resetAccountAction(formData: FormData) {
  try {
    const userId = formData.get("userId") as string;
    const defaultPassword = (formData.get("defaultPassword") as string) || "Password123!";

    if (!userId) return { error: "User ID is required." };

    const passwordHash = await hashPassword(defaultPassword);

    const { error } = await supabaseAdmin
      .from("users")
      .update({ password_hash: passwordHash })
      .eq("id", userId);

    if (error) return { error: error.message };

    revalidatePath("/admin/students");
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}
