"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Field, inputClass } from "@/components/apply/fields";
import { AuthCard, AuthHeading, CODE_MESSAGES, FormError, PasswordInput, PrimaryButton } from "@/components/rep/auth-card";
import { CodeInput } from "@/components/rep/code-input";
import { repRequestPasswordCode, repSetPassword, repSignIn } from "@/lib/actions/rep-auth";
import { Link, useLocale } from "@/lib/i18n/client";
import { localizePath } from "@/lib/i18n/config";

const T = {
  en: {
    eyebrow: "Partner sign-in",
    welcome: "Welcome back",
    lead: "Sign in with the email and password of your representative account.",
    email: "Email",
    password: "Password",
    newPassword: "New password",
    passwordHint: "At least 8 characters",
    signIn: "Sign in",
    forgot: "Forgot your password, or never set one?",
    noAccount: "Not a representative yet?",
    register: "Register",
    invalidEmail: "Enter a valid email address.",
    invalid: "Wrong email or password.",
    locked: "Too many attempts. Please wait 15 minutes and try again.",
    pending: "Your request is being reviewed. We'll email you as soon as it is approved.",
    rejected: "Your request was not approved. Please contact us if you have questions.",
    disabled: "Your access is paused. Please contact us.",
    resetTitle: "Set a password",
    resetLead: "Enter your account email. We'll send a 6-digit code to confirm it's you.",
    send: "Send code",
    back: "Back to sign-in",
    codeTitle: "Check your email",
    codeLead: (e: string) => `If ${e} has an account, we sent a 6-digit code to it. Enter it with your new password.`,
    code: "6-digit code",
    save: "Save password",
    resend: "Send a new code",
    saved: "Password saved. You can sign in now.",
  },
  ru: {
    eyebrow: "Вход для партнёров",
    welcome: "С возвращением",
    lead: "Войдите с почтой и паролем вашего аккаунта представителя.",
    email: "Электронная почта",
    password: "Пароль",
    newPassword: "Новый пароль",
    passwordHint: "Не менее 8 символов",
    signIn: "Войти",
    forgot: "Забыли пароль или ещё не задали его?",
    noAccount: "Ещё не представитель?",
    register: "Зарегистрироваться",
    invalidEmail: "Проверьте адрес электронной почты.",
    invalid: "Неверная почта или пароль.",
    locked: "Слишком много попыток. Подождите 15 минут и попробуйте снова.",
    pending: "Ваша заявка на рассмотрении. Мы напишем вам, как только её подтвердят.",
    rejected: "Ваша заявка не подтверждена. Если есть вопросы, свяжитесь с нами.",
    disabled: "Ваш доступ приостановлен. Свяжитесь с нами.",
    resetTitle: "Задайте пароль",
    resetLead: "Укажите почту вашего аккаунта. Мы пришлём 6-значный код для подтверждения.",
    send: "Получить код",
    back: "Назад ко входу",
    codeTitle: "Проверьте почту",
    codeLead: (e: string) => `Если аккаунт ${e} существует, мы отправили на него 6-значный код. Введите его и новый пароль.`,
    code: "6-значный код",
    save: "Сохранить пароль",
    resend: "Отправить новый код",
    saved: "Пароль сохранён. Теперь вы можете войти.",
  },
};

export function RepSignIn() {
  const router = useRouter();
  const locale = useLocale();
  const t = T[locale];
  const codeText = CODE_MESSAGES[locale];
  const [stage, setStage] = useState<"sign-in" | "email" | "code">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const go = (to: typeof stage) => {
    setError(null);
    setNotice(null);
    setPassword("");
    setCode("");
    setStage(to);
  };

  const signIn = () => {
    setError(null);
    setNotice(null);
    start(async () => {
      const res = await repSignIn(email, password);
      if (!res.ok) return setError(t[res.reason]);
      router.replace(localizePath("/dashboard", locale));
      router.refresh();
    });
  };

  const sendCode = () => {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError(t.invalidEmail);
    start(async () => {
      const res = await repRequestPasswordCode(email);
      if (!res.ok) return setError(codeText[res.reason]);
      setCode("");
      setStage("code");
    });
  };

  const savePassword = () => {
    setError(null);
    start(async () => {
      const res = await repSetPassword(email, code, password);
      if (!res.ok) {
        if (res.reason !== "weak") setCode("");
        return setError(codeText[res.reason]);
      }
      go("sign-in");
      setNotice(t.saved);
    });
  };

  const emailField = (
    <Field label={t.email} htmlFor="rep-email">
      <input
        id="rep-email"
        type="email"
        autoComplete="username"
        autoFocus
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@organization.com"
        className={inputClass()}
      />
    </Field>
  );
  const back = (
    <button type="button" onClick={() => go("sign-in")} className="inline-flex w-fit items-center gap-1.5 text-[13px] font-semibold text-ink-3 hover:text-ink">
      <ArrowLeft className="h-4 w-4" /> {t.back}
    </button>
  );
  const onSubmit = (fn: () => void) => (e: React.FormEvent) => {
    e.preventDefault();
    fn();
  };

  return (
    <AuthCard>
      {stage === "sign-in" && (
        <form onSubmit={onSubmit(signIn)} className="flex flex-col gap-6">
          <AuthHeading eyebrow={t.eyebrow} title={t.welcome}>{t.lead}</AuthHeading>
          {notice && <p role="status" className="rounded-2xl bg-gate-gold/15 px-4 py-3 text-[13px] font-medium text-ink">{notice}</p>}
          {emailField}
          <Field label={t.password} htmlFor="rep-password">
            <PasswordInput id="rep-password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <FormError>{error}</FormError>
          <PrimaryButton pending={pending}>{t.signIn}</PrimaryButton>
          <div className="flex flex-col items-center gap-3 text-[13px]">
            <button type="button" onClick={() => go("email")} className="font-semibold text-gate-gold hover:underline">
              {t.forgot}
            </button>
            <p className="text-ink-3">
              {t.noAccount}{" "}
              <Link href="/register" className="font-semibold text-ink hover:underline">
                {t.register}
              </Link>
            </p>
          </div>
        </form>
      )}

      {stage === "email" && (
        <form onSubmit={onSubmit(sendCode)} className="flex flex-col gap-6">
          {back}
          <AuthHeading eyebrow={t.eyebrow} title={t.resetTitle}>{t.resetLead}</AuthHeading>
          {emailField}
          <FormError>{error}</FormError>
          <PrimaryButton pending={pending}>{t.send}</PrimaryButton>
        </form>
      )}

      {stage === "code" && (
        <form onSubmit={onSubmit(savePassword)} className="flex flex-col gap-6">
          {back}
          <AuthHeading eyebrow={t.eyebrow} title={t.codeTitle}>{t.codeLead(email)}</AuthHeading>
          <CodeInput value={code} onChange={setCode} label={t.code} />
          <Field label={t.newPassword} hint={t.passwordHint} htmlFor="rep-new-password">
            <PasswordInput id="rep-new-password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <FormError>{error}</FormError>
          <PrimaryButton pending={pending} disabled={code.length < 6}>{t.save}</PrimaryButton>
          <button type="button" onClick={sendCode} disabled={pending} className="text-[13px] font-semibold text-gate-gold hover:underline">
            {t.resend}
          </button>
        </form>
      )}
    </AuthCard>
  );
}
