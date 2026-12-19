import { notFound } from "next/navigation";
import { LogOut } from "lucide-react";
import { PortalFooter, PortalHeader } from "@/components/apply/portal-chrome";
import { CookieConsent } from "@/components/site/cookie-consent";
import { signOutStudentAction } from "@/lib/actions/informatics-student";
import { studentJudgeOpen } from "@/lib/informatics/guard";
import { getStudent } from "@/lib/informatics/students";
import { Link } from "@/lib/i18n/client";
import { getLocale } from "@/lib/i18n/server";

// Public Informatics judge for students (separate profile: name + email + emailed code).
export default async function InformaticsLayout({ children }: { children: React.ReactNode }) {
  if (!studentJudgeOpen()) notFound();
  const [student, locale] = await Promise.all([getStudent(), getLocale()]);
  const ru = locale === "ru";

  return (
    <div className="site flex min-h-screen flex-col bg-ivory">
      <PortalHeader
        label={{ en: "Informatics", ru: "Информатика" }}
        right={
          student ? (
            <form action={signOutStudentAction} className="flex items-center gap-3">
              <Link
                href="/informatics/me"
                className="group flex items-center gap-2 rounded-full py-1 pl-1 pr-1 transition-colors hover:bg-ink/5 sm:pr-3"
                aria-label={ru ? "Мой профиль" : "My profile"}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-gate-gold/50 bg-gate-gold/10 text-[11px] font-semibold text-[#A87A1F]">
                  {`${student.firstName[0] ?? ""}${student.lastName[0] ?? ""}`.toUpperCase()}
                </span>
                <span className="hidden text-[13px] font-semibold text-ink sm:inline">
                  {student.firstName} {student.lastName}
                </span>
              </Link>
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-[13px] font-semibold text-ink-2 transition-colors hover:border-ink/30 hover:text-ink"
              >
                <LogOut className="h-4 w-4" />
                {ru ? "Выйти" : "Sign out"}
              </button>
            </form>
          ) : undefined
        }
      />
      <main className="flex-1">{children}</main>
      <PortalFooter />
      <CookieConsent />
    </div>
  );
}
