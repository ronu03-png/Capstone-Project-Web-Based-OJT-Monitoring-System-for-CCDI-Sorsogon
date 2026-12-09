import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth/dal";
import { ROLE_LABELS } from "@/lib/roles";
import { displayPreferences, TEXT_SIZE_COOKIE, MOTION_COOKIE } from "@/lib/display-preferences";
import { PageHeader } from "@/components/shared/page-header";
import { ChartCard } from "@/components/shared/chart-card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { initialsOf } from "@/lib/format";
import { AvatarUpload } from "@/components/shared/avatar-upload";
import { PersonalInformationForm } from "@/components/shared/personal-information-form";
import { AppearanceSettings } from "@/components/shared/appearance-settings";
import { PasswordChangeForm } from "@/components/shared/password-change-form";
import { Palette, UserRound, ShieldCheck } from "lucide-react";

export async function SettingsPage() {
  const user = await getCurrentUser();
  const fullName = `${user.firstName} ${user.lastName}`;
  const cookieStore = await cookies();
  const preferences = displayPreferences(cookieStore.get(TEXT_SIZE_COOKIE)?.value, cookieStore.get(MOTION_COOKIE)?.value);

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Customize your display, update your profile, and secure your account." />
      <Tabs defaultValue="appearance" className="max-w-5xl space-y-5">
        <TabsList className="grid h-auto w-full grid-cols-3 border p-1 sm:max-w-lg">
          <TabsTrigger value="appearance" className="py-2.5"><Palette aria-hidden="true" />Appearance</TabsTrigger>
          <TabsTrigger value="profile" className="py-2.5"><UserRound aria-hidden="true" />Profile</TabsTrigger>
          <TabsTrigger value="security" className="py-2.5"><ShieldCheck aria-hidden="true" />Security</TabsTrigger>
        </TabsList>
        <TabsContent value="appearance">
          <ChartCard title="Appearance & Accessibility" description="Choose a comfortable display. Changes apply immediately.">
            <AppearanceSettings initialTextSize={preferences.textSize} initialReducedMotion={preferences.reducedMotion} />
          </ChartCard>
        </TabsContent>
        <TabsContent value="profile" className="space-y-5">
          <ChartCard title="Profile Photo" description="Your photo helps identify your account.">
            <div className="flex flex-wrap items-center gap-4">
              <Avatar className="size-16"><AvatarImage src={user.avatarUrl ?? undefined} alt={fullName} /><AvatarFallback className="text-lg">{initialsOf(user.firstName, user.lastName)}</AvatarFallback></Avatar>
              <div className="min-w-0"><p className="font-semibold">{fullName}</p><p className="text-sm text-muted-foreground">{ROLE_LABELS[user.role]}</p><div className="mt-2"><AvatarUpload /></div></div>
            </div>
          </ChartCard>
          <ChartCard title="Personal Information" description="Keep your name, email address, and contact number up to date.">
            <PersonalInformationForm gmailAddress={user.gmailAddress} user={{ firstName: user.firstName, lastName: user.lastName, email: user.email, phone: user.phone }} />
          </ChartCard>
        </TabsContent>
        <TabsContent value="security">
          <ChartCard title="Change Password" description="Confirm your current password before choosing a new one."><PasswordChangeForm /></ChartCard>
        </TabsContent>
      </Tabs>
    </div>
  );
}
