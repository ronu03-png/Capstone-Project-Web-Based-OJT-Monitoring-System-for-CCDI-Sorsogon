import { getCurrentUser } from "@/lib/auth/dal";
import { AppShellClient } from "@/components/layout/app-shell-client";

export async function AppShell({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();

  return (
    <AppShellClient
      user={{
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        ...(user.role === "STUDENT" && { gmailAddress: user.gmailAddress, phone: user.phone }),
        avatarUrl: user.avatarUrl,
        role: user.role,
      }}
    >
      {children}
    </AppShellClient>
  );
}
