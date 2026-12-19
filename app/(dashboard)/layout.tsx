import Link from "next/link";
import { Toaster } from "sonner";
import { ThemeAwareLogo } from "@/components/brand/theme-aware-logo";
import { requireSession } from "@/lib/authz";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import { SignOutButton } from "@/components/sign-out-button";
import { DashboardMobileNav } from "@/components/dashboard-mobile-nav";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { judgeAccessForRole } from "@/lib/informatics/access";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();
  const role = (session.user as { role?: string }).role ?? "participant";

  const navMap: Record<string, { href: string; label: string }[]> = {
    super_admin: [
      { href: "/admin", label: "Overview" },
      { href: "/admin/users", label: "Users & Roles" },
      { href: "/admin/question-providers", label: "Question Providers" },
      { href: "/admin/applications", label: "Applications" },
      { href: "/admin/representatives", label: "Representatives" },
      { href: "/admin/program-results", label: "Program Results" },
      { href: "/admin/participants", label: "Participants" },
      { href: "/admin/cycles", label: "Assessment Cycles" },
      { href: "/admin/subjects", label: "Subjects" },
      { href: "/admin/exams", label: "Online Exams" },
      { href: "/admin/payments", label: "Payments" },
      { href: "/admin/notifications", label: "Notifications" },
      { href: "/admin/partners", label: "Partner Applications" },
      { href: "/admin/careers", label: "Career Applications" },
      { href: "/admin/waitlist", label: "China Camp Waitlist" },
      { href: "/admin/content", label: "Content" },
      { href: "/admin/analytics", label: "Analytics" },
      { href: "/admin/downloads", label: "Sample Downloads" },
      { href: "/admin/informatics", label: "Informatics Analytics" },
      { href: "/admin/settings", label: "System Settings" },
      { href: "/admin/integrations", label: "Integrations" },
    ],
    admin: [
      { href: "/admin", label: "Overview" },
      { href: "/admin/representatives", label: "Representatives" },
      { href: "/admin/program-results", label: "Program Results" },
      { href: "/admin/participants", label: "Participants" },
      { href: "/admin/exams", label: "Online Exams" },
      { href: "/admin/results", label: "Results" },
      { href: "/admin/payments", label: "Payments" },
      { href: "/admin/notifications", label: "Notifications" },
      { href: "/admin/certificates", label: "Certificates" },
      { href: "/admin/certificates/verifications", label: "Verifications" },
      { href: "/admin/downloads", label: "Sample Downloads" },
      { href: "/admin/informatics", label: "Informatics Analytics" },
      { href: "/admin/inquiries", label: "Academic Inquiries" },
      { href: "/admin/waitlist", label: "China Camp Waitlist" },
      { href: "/admin/content", label: "Content" },
    ],
    coordinator: [
      { href: "/coordinator", label: "Overview" },
      { href: "/coordinator/participants", label: "My Participants" },
      { href: "/coordinator/reports", label: "Reports" },
    ],
    partner_contact: [
      { href: "/partner", label: "Overview" },
      { href: "/partner/profile", label: "Organization Profile" },
      { href: "/partner/status", label: "Partnership Status" },
    ],
    participant: [
      { href: "/participant", label: "Overview" },
      { href: "/participant/profile", label: "My Profile" },
      { href: "/participant/enrollment", label: "Enroll" },
      { href: "/participant/enrollments", label: "My Enrollments" },
      { href: "/participant/exams", label: "Exams" },
      { href: "/participant/results", label: "Results" },
      { href: "/participant/certificates", label: "Certificates" },
      { href: "/participant/documents", label: "My Documents" },
    ],
  };

  // Informatics judge: staged rollout (INFORMATICS_JUDGE_ENABLED); no link while it is off.
  if (judgeAccessForRole(role).canUse && navMap[role]) {
    const informatics = { href: "/participant/informatics", label: role === "participant" ? "Informatics" : "Informatics Judge" };
    const at = role === "participant" ? navMap[role].findIndex((l) => l.href === "/participant/exams") + 1 : navMap[role].length;
    navMap[role].splice(at > 0 ? at : navMap[role].length, 0, informatics);
  }

  const links = navMap[role] ?? navMap.participant;
  const roleLabel = role
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <div className="flex min-h-screen bg-background">
      {/* Skip to main content link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-gate-gold focus:text-white focus:rounded-lg focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-gate-gold focus:ring-offset-2"
      >
        Skip to main content
      </a>

      {/* Sidebar */}
      <aside className="hidden md:flex w-60 flex-col border-r border-border bg-card shrink-0">
        {/* Logo */}
        <div className="px-5 py-5 border-b border-border">
          <Link href="/">
            <ThemeAwareLogo size="xs" showTagline={false} />
          </Link>
        </div>

        {/* User info */}
        <div className="px-4 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-gate-gold/10 shrink-0">
              <span className="text-[13px] font-bold text-gate-gold">
                {session.user.name?.charAt(0).toUpperCase() ?? "U"}
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gate-gold truncate">
                {roleLabel}
              </p>
              <p className="text-xs font-light text-muted-foreground mt-0.5 truncate">
                {session.user.email}
              </p>
            </div>
          </div>
        </div>

        <DashboardSidebar links={links} />

        {/* Bottom actions */}
        <div className="p-3 border-t border-border space-y-1">
          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              Theme
            </span>
            <ThemeToggle />
          </div>
          <SignOutButton className="flex w-full items-center gap-3 px-3 py-2.5 rounded-xl text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground hover:text-destructive hover:bg-destructive/8 transition-all duration-200">
            Sign Out
          </SignOutButton>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile header */}
        <header className="md:hidden relative flex items-center justify-between px-5 py-4 border-b border-border bg-card">
          <Link href="/">
            <ThemeAwareLogo size="xs" showTagline={false} />
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <DashboardMobileNav links={links} roleLabel={roleLabel} email={session.user.email} />
          </div>
        </header>

        <main id="main-content" className="flex-1 p-5 md:p-8">{children}</main>
        <Toaster position="top-right" richColors closeButton />
      </div>
    </div>
  );
}
