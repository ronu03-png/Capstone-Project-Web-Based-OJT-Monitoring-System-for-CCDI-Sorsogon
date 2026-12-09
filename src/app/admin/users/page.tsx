import { Users, GraduationCap, BriefcaseBusiness } from "lucide-react";
import { supabaseAdmin } from "@/lib/db/supabase";

import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CreateStudentForm } from "./create-student-form";
import { CreateSupervisorForm } from "./create-supervisor-form";
import { UserResetList } from "./user-reset-list";

export default async function AdminUsersPage() {
  const [{ data: users }, { data: companies }, { data: studentsData }] = await Promise.all([
    supabaseAdmin
      .from("users")
      .select("id, email, username, role, status, first_name, last_name")
      .in("role", ["STUDENT", "SUPERVISOR"])
      .order("last_name", { ascending: true }),
    supabaseAdmin.from("companies").select("id, name").order("name", { ascending: true }),
    supabaseAdmin.from("students").select("user_id, student_id, course"),
  ]);

  // Deduplicate companies by name
  const seen = new Set<string>();
  const companyList = (companies ?? []).filter((c) => {
    if (seen.has(c.name)) return false;
    seen.add(c.name);
    return true;
  });

  // Build student lookup by user_id
  const studentMap = new Map<string, { studentId: string; course: string }>();
  (studentsData ?? []).forEach((s) => {
    if (s.user_id) {
      studentMap.set(s.user_id, { studentId: s.student_id, course: s.course });
    }
  });

  const userList = (users ?? []).map((u) => {
    const studentInfo = studentMap.get(u.id);
    return {
      id: u.id,
      email: u.email,
      username: u.username,
      role: u.role,
      status: u.status,
      firstName: u.first_name ?? "",
      lastName: u.last_name ?? "",
      student: studentInfo ? { studentId: studentInfo.studentId, course: studentInfo.course } : null,
    };
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Account Administration"
        description="Register students and supervisors, update account details, and assist with sign-in."
      />

      <Tabs defaultValue="reset" className="space-y-5">
        <TabsList className="grid h-auto w-full grid-cols-1 gap-1 rounded-xl border bg-muted/50 p-1.5 sm:max-w-3xl sm:grid-cols-3">
          <TabsTrigger value="reset" className="justify-start px-4 py-3 sm:justify-center"><Users aria-hidden="true" />Account Directory</TabsTrigger>
          <TabsTrigger value="create-student" className="justify-start px-4 py-3 sm:justify-center"><GraduationCap aria-hidden="true" />Register Student</TabsTrigger>
          <TabsTrigger value="create-supervisor" className="justify-start px-4 py-3 sm:justify-center"><BriefcaseBusiness aria-hidden="true" />Register Supervisor</TabsTrigger>
        </TabsList>

        <TabsContent value="create-student" className="space-y-4">
          <Card className="max-w-5xl gap-0 overflow-hidden">
            <div className="border-b bg-blue-50/40 px-5 py-5 sm:px-7 dark:bg-blue-950/20">
              <h2 className="text-lg font-semibold">Register Student</h2>
              <p className="mt-1 text-sm text-muted-foreground">Enter the student&apos;s details and sign-in information.</p>
            </div>
            <div className="p-5 sm:p-7">
              <CreateStudentForm />
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="create-supervisor" className="space-y-4">
          <Card className="max-w-5xl gap-0 overflow-hidden">
            <div className="border-b bg-blue-50/40 px-5 py-5 sm:px-7 dark:bg-blue-950/20">
              <h2 className="text-lg font-semibold">Register Supervisor</h2>
              <p className="mt-1 text-sm text-muted-foreground">Enter the supervisor&apos;s details, company, and sign-in information.</p>
            </div>
            <div className="p-5 sm:p-7">
              <CreateSupervisorForm companies={companyList} />
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="reset" className="space-y-4">
          <Card className="gap-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-5 sm:px-6">
              <div>
                <h2 className="text-lg font-semibold">Account Directory</h2>
                <p className="mt-1 text-sm text-muted-foreground">Find an account to edit its details or reset its password.</p>
              </div>
              <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">{userList.length} account{userList.length === 1 ? "" : "s"}</span>
            </div>
            <div className="p-5 sm:p-6"><UserResetList users={userList} /></div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
