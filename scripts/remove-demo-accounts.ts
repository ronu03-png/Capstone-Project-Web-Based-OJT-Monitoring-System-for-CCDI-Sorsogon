// One-time script to remove demo student accounts
// Run with: npx tsx scripts/remove-demo-accounts.ts

import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error("Missing Supabase environment variables.");
  process.exit(1);
}

const supabaseAdmin = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const DEMO_NAMES = [
  { first: "Jose Rizal", last: "Bonifacio" },
  { first: "Juan", last: "Dela Cruz" },
  { first: "Ana Marie", last: "Gonzales" },
  { first: "Andres", last: "Luna" },
  { first: "Pedro", last: "Reyes" },
  { first: "Maria Clara", last: "Santos" },
];

async function removeDemoAccounts() {
  console.log("Removing demo accounts...");

  for (const { first, last } of DEMO_NAMES) {
    const { data: students } = await supabaseAdmin
      .from("students")
      .select("id, user_id, first_name, last_name")
      .ilike("first_name", `%${first}%`)
      .ilike("last_name", `%${last}%`);

    if (!students || students.length === 0) {
      console.log(`  Not found: ${first} ${last}`);
      continue;
    }

    for (const student of students) {
      const studentId = student.id;
      const userId = student.user_id;

      console.log(`  Deleting: ${student.first_name} ${student.last_name} (${studentId})`);

      // Get weekly report IDs for this student
      const { data: reports } = await supabaseAdmin
        .from("weekly_reports")
        .select("id")
        .eq("student_id", studentId);

      const reportIds = (reports ?? []).map((r) => r.id);
      if (reportIds.length) {
        await supabaseAdmin.from("weekly_report_activities").delete().in("weekly_report_id", reportIds);
        await supabaseAdmin.from("weekly_reports").delete().in("id", reportIds);
      }

      // Delete other related records
      await supabaseAdmin.from("dtr_records").delete().eq("student_id", studentId);
      await supabaseAdmin.from("tasks").delete().eq("student_id", studentId);
      await supabaseAdmin.from("ojt_evaluations").delete().eq("student_id", studentId);
      await supabaseAdmin.from("narrative_reports").delete().eq("student_id", studentId);

      if (userId) {
        await supabaseAdmin.from("notifications").delete().eq("user_id", userId);
        await supabaseAdmin.from("audit_logs").delete().eq("user_id", userId);
        await supabaseAdmin.from("users").delete().eq("id", userId);
      }

      await supabaseAdmin.from("students").delete().eq("id", studentId);
    }
  }

  console.log("Done.");
}

removeDemoAccounts().catch((err) => {
  console.error(err);
  process.exit(1);
});
