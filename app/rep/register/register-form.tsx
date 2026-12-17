"use client";

import { useState, useTransition } from "react";
import { ArrowLeft, Clock } from "lucide-react";
import { CountrySelect, Field, LatinInput, inputClass } from "@/components/apply/fields";
import { AuthCard, AuthHeading, CODE_MESSAGES, FormError, PasswordInput, PrimaryButton } from "@/components/rep/auth-card";
import { CodeInput } from "@/components/rep/code-input";
import { repConfirmRegistration, repRegister } from "@/lib/actions/rep-auth";
import { Link, useLocale } from "@/lib/i18n/client";
import { fieldErrors, registrationSchema } from "@/lib/reps/validation";

const T = {
  en: {
    eyebrow: "Country representatives",
    title: "Become a representative",
    lead: "Register your students and teachers for G.A.T.E. programs. Our team reviews every request before access opens.",
    name: "Full name",
    email: "Email",
    emailHint: "This will be your login",
    phone: "Phone",
    country: "Country",
    organization: "Organization (optional)",
    password: "Password",
    passwordHint: "At least 8 characters",
    next: "Continue",
    haveAccount: "Already registered?",
    signIn: "Sign in",
    change: "Change details",
    check: "Check your email",
    sent: (e: string) => `We sent a 6-digit code to ${e}. It expires in 10 minutes.`,
    code: "6-digit code",
    confirm: "Send request",
    resend: "Send a new code",
    doneTitle: "Request sent",
    doneLead: (e: string) => `Our team will review your request. We'll write to ${e} as soon as your account is approved. After that you can sign in.`,
    toSignIn: "Go to sign-in",
  },
  ru: {
    eyebrow: "Представителям в странах",
    title: "Станьте представителем",
    lead: "Регистрируйте учеников и учителей на программы G.A.T.E. Мы проверяем каждую заявку, прежде чем открыть доступ.",
    name: "Имя и фамилия",
    email: "Электронная почта",
    emailHint: "Это будет ваш логин",
    phone: "Телефон",
    country: "Страна",
    organization: "Организация (если есть)",
    password: "Пароль",
    passwordHint: "Не менее 8 символов",
    next: "Продолжить",
    haveAccount: "Уже зарегистрированы?",
    signIn: "Войти",
    change: "Изменить данные",
    check: "Проверьте почту",
    sent: (e: string) => `Мы отправили 6-значный код на ${e}. Он действует 10 минут.`,
    code: "6-значный код",
    confirm: "Отправить заявку",
    resend: "Отправить новый код",
    doneTitle: "Заявка отправлена",
    doneLead: (e: string) => `Мы рассмотрим вашу заявку и напишем на ${e}, как только подтвердим аккаунт. После этого вы сможете войти.`,
    toSignIn: "Перейти ко входу",
  },
};

const EMPTY = { name: "", email: "", phone: "", country: "", organization: "", password: "" };

export function RegisterForm({ detectedCountry }: { detectedCountry?: string }) {
  const locale = useLocale();
  const t = T[locale];
  const codeText = CODE_MESSAGES[locale];
  const [stage, setStage] = useState<"form" | "code" | "done">("form");
  const [values, setValues] = useState({ ...EMPTY, country: detectedCountry ?? "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const set = (key: keyof typeof EMPTY) => (v: string) => {
    setValues((prev) => ({ ...prev, [key]: v }));
    setErrors((e) => ({ ...e, [key]: "" }));
  };

  const sendCode = () => {
    setError(null);
    const parsed = registrationSchema(locale).safeParse(values);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    start(async () => {
      const res = await repRegister(values);
      if (res.ok) {
        setCode("");
        return setStage("code");
      }
      if ("errors" in res) return setErrors(res.errors);
      setError(codeText[res.reason]);
    });
  };

  const confirm = () => {
    setError(null);
    start(async () => {
      const res = await repConfirmRegistration(values, code);
      if (res.ok) return setStage("done");
      setCode("");
      if ("errors" in res) {
        setErrors(res.errors);
        return setStage("form");
      }
      setError(codeText[res.reason]);
    });
  };

  if (stage === "done") {
    return (
      <AuthCard>
        <div className="flex flex-col gap-6">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gate-gold/15 text-gate-gold">
            <Clock className="h-6 w-6" />
          </span>
          <AuthHeading eyebrow={t.eyebrow} title={t.doneTitle}>{t.doneLead(values.email)}</AuthHeading>
          <Link href="/" className="text-[14px] font-semibold text-ink hover:underline">{t.toSignIn}</Link>
        </div>
      </AuthCard>
    );
  }

  if (stage === "code") {
    return (
      <AuthCard>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            confirm();
          }}
          className="flex flex-col gap-6"
        >
          <button type="button" onClick={() => setStage("form")} className="inline-flex w-fit items-center gap-1.5 text-[13px] font-semibold text-ink-3 hover:text-ink">
            <ArrowLeft className="h-4 w-4" /> {t.change}
          </button>
          <AuthHeading eyebrow={t.eyebrow} title={t.check}>{t.sent(values.email)}</AuthHeading>
          <CodeInput value={code} onChange={setCode} label={t.code} />
          <FormError>{error}</FormError>
          <PrimaryButton pending={pending} disabled={code.length < 6}>{t.confirm}</PrimaryButton>
          <button type="button" onClick={sendCode} disabled={pending} className="text-[13px] font-semibold text-gate-gold hover:underline">
            {t.resend}
          </button>
        </form>
      </AuthCard>
    );
  }

  return (
    <AuthCard wide>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          sendCode();
        }}
        className="flex flex-col gap-6"
      >
        <AuthHeading eyebrow={t.eyebrow} title={t.title}>{t.lead}</AuthHeading>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label={t.name} error={errors.name} htmlFor="name" className="sm:col-span-2">
            <LatinInput id="name" value={values.name} onChange={set("name")} invalid={!!errors.name} placeholder="Emma Schneider" autoComplete="name" />
          </Field>
          <Field label={t.email} hint={t.emailHint} error={errors.email} htmlFor="email">
            <input id="email" type="email" value={values.email} onChange={(e) => set("email")(e.target.value)} placeholder="emma@school.eu" autoComplete="username" className={inputClass(!!errors.email)} />
          </Field>
          <Field label={t.phone} error={errors.phone} htmlFor="phone">
            <input id="phone" type="tel" value={values.phone} onChange={(e) => set("phone")(e.target.value)} placeholder="+44 7700 900123" autoComplete="tel" className={inputClass(!!errors.phone)} />
          </Field>
          <Field label={t.country} error={errors.country} htmlFor="country">
            <CountrySelect id="country" value={values.country} onChange={set("country")} invalid={!!errors.country} />
          </Field>
          <Field label={t.organization} error={errors.organization} htmlFor="organization">
            <LatinInput id="organization" value={values.organization} onChange={set("organization")} invalid={!!errors.organization} placeholder="Vienna Science School" autoComplete="organization" />
          </Field>
          <Field label={t.password} hint={t.passwordHint} error={errors.password} htmlFor="password" className="sm:col-span-2">
            <PasswordInput id="password" value={values.password} onChange={(e) => set("password")(e.target.value)} invalid={!!errors.password} autoComplete="new-password" />
          </Field>
        </div>
        <FormError>{error}</FormError>
        <PrimaryButton pending={pending}>{t.next}</PrimaryButton>
        <p className="text-center text-[13px] text-ink-3">
          {t.haveAccount}{" "}
          <Link href="/" className="font-semibold text-ink hover:underline">{t.signIn}</Link>
        </p>
      </form>
    </AuthCard>
  );
}
