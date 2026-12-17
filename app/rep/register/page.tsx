import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PortalFooter, PortalHeader } from "@/components/apply/portal-chrome";
import { CookieConsent } from "@/components/site/cookie-consent";
import { detectCountryName } from "@/lib/applications/detect-country";
import { localizePath } from "@/lib/i18n/config";
import { getLocale } from "@/lib/i18n/server";
import { getRepSession } from "@/lib/reps/auth";
import { RegisterForm } from "./register-form";

export async function generateMetadata(): Promise<Metadata> {
  const ru = (await getLocale()) === "ru";
  return { title: ru ? "Регистрация представителя" : "Representative registration", robots: { index: false } };
}

export default async function RepRegisterPage() {
  if (await getRepSession()) redirect(localizePath("/dashboard", await getLocale()));

  return (
    <div className="site flex min-h-screen flex-col">
      <PortalHeader label={{ en: "Partners", ru: "Партнёрам" }} />
      <main className="relative flex flex-1 items-center justify-center px-5 py-16">
        <div className="gold-aura pointer-events-none absolute inset-0" />
        <div className="tech-grid pointer-events-none absolute inset-0" />
        <div className="relative flex w-full justify-center">
          <RegisterForm detectedCountry={await detectCountryName()} />
        </div>
      </main>
      <PortalFooter />
      <CookieConsent />
    </div>
  );
}
