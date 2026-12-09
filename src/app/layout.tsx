import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { cookies } from "next/headers";
import { ThemeProvider } from "@/components/theme-provider";
import { displayPreferences, TEXT_SIZE_COOKIE, MOTION_COOKIE } from "@/lib/display-preferences";

export const metadata: Metadata = {
  title: "CCDI Sorsogon | OJT Monitoring System",
  description:
    "Web-based On-the-Job Training monitoring, evaluation, and management system for Computer Communication Development Institute - Sorsogon.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const cookieStore = await cookies();
  const preferences = displayPreferences(cookieStore.get(TEXT_SIZE_COOKIE)?.value, cookieStore.get(MOTION_COOKIE)?.value);
  return (
    <html
      lang="en"
      className="h-full font-sans antialiased"
      suppressHydrationWarning
      data-text-size={preferences.textSize}
      data-reduce-motion={String(preferences.reducedMotion)}
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {children}
          <Toaster position="top-right" />
        </ThemeProvider>
      </body>
    </html>
  );
}
