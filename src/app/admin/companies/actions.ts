"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/db/supabase";
import { companyLocationInput } from "@/lib/company-location";
import { contactNumberError } from "@/lib/contact-number";
import { getCurrentUser } from "@/lib/auth/dal";

export async function createCompanyAction(formData: FormData) {
  try {
    if ((await getCurrentUser()).role !== "ADMIN") return { error: "Admin access required." };
    const locationInput = companyLocationInput(formData);
    if (locationInput.error) return { error: locationInput.error };
    const name = formData.get("name") as string;
    const address = formData.get("address") as string;
    const industry = formData.get("industry") as string;
    const contactNumber = String(formData.get("contactNumber") ?? "");
    const phoneError = contactNumberError(contactNumber);
    if (phoneError) return { error: phoneError };
    const email = formData.get("email") as string;

    if (!name || !industry) {
      return { error: "Company name and industry are required." };
    }

    const { error } = await supabaseAdmin
      .from("companies")
      .insert({
        name,
        location: locationInput.location,
        address: address || null,
        industry: industry || null,
        contact_number: contactNumber || null,
        email: email || null,
        is_it_company: industry === "Information Technology",
        is_school_placement: formData.get("isSchoolPlacement") === "on",
      });

    if (error) return { error: error.message };

    revalidatePath("/admin/companies");
    revalidatePath("/admin/dtr-monitoring", "layout");
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}

export async function updateCompanyAction(formData: FormData) {
  try {
    if ((await getCurrentUser()).role !== "ADMIN") return { error: "Admin access required." };
    const locationInput = companyLocationInput(formData);
    if (locationInput.error) return { error: locationInput.error };
    const id = formData.get("id") as string;
    const name = formData.get("name") as string;
    const address = formData.get("address") as string;
    const industry = formData.get("industry") as string;
    const contactNumber = String(formData.get("contactNumber") ?? "");
    const phoneError = contactNumberError(contactNumber);
    if (phoneError) return { error: phoneError };
    const email = formData.get("email") as string;

    if (!id || !name || !industry) {
      return { error: "Company name and industry are required." };
    }

    const { error } = await supabaseAdmin
      .from("companies")
      .update({
        name,
        address: address || null,
        location: locationInput.location,
        industry: industry || null,
        contact_number: contactNumber || null,
        email: email || null,
        is_it_company: industry === "Information Technology",
        is_school_placement: formData.get("isSchoolPlacement") === "on",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) return { error: error.message };

    revalidatePath("/admin/companies");
    revalidatePath(`/admin/companies/${id}`);
    revalidatePath("/admin/dtr-monitoring", "layout");
    revalidatePath("/supervisor/dtr-approval");
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}

export async function deleteCompanyAction(formData: FormData) {
  try {
    if ((await getCurrentUser()).role !== "ADMIN") return { error: "Admin access required." };
    const id = formData.get("id") as string;
    if (!id) return { error: "Company ID is required." };

    // Check if any students are assigned to this company
    const { data: assignedStudents, error: countError } = await supabaseAdmin
      .from("students")
      .select("id")
      .eq("company_id", id)
      .limit(1);

    if (countError) return { error: countError.message };
    if (assignedStudents && assignedStudents.length > 0) {
      return { error: "Cannot delete this company because students are still assigned to it. Please reassign the students first." };
    }

    const { error } = await supabaseAdmin.from("companies").delete().eq("id", id);
    if (error) return { error: error.message };

    revalidatePath("/admin/companies");
    return { success: true };
  } catch {
    return { error: "Connection failed. Please check your network and try again." };
  }
}
