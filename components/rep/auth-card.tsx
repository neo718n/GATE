"use client";

import { useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { inputClass } from "@/components/apply/fields";
import { useLocale } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

export function AuthCard({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div
      className={cn(
        "w-full rounded-[2rem] border border-line bg-white p-8 shadow-[0_40px_80px_-40px_rgba(11,31,58,0.45)] md:p-10",
        wide ? "max-w-xl" : "max-w-md",
      )}
    >
      {children}
    </div>
  );
}

export function AuthHeading({ eyebrow, title, children }: { eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gate-gold">{eyebrow}</span>
      <h1 className="font-serif text-4xl font-medium leading-tight text-ink">{title}</h1>
      <p className="text-[14px] leading-relaxed text-ink-2">{children}</p>
    </div>
  );
}

export function PrimaryButton({ pending, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { pending?: boolean }) {
  return (
    <button
      type="submit"
      {...rest}
      disabled={pending || rest.disabled}
      className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-ink px-6 text-[14px] font-semibold text-ivory transition-colors hover:bg-gate-700 disabled:opacity-60"
    >
      {pending && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function FormError({ children }: { children: React.ReactNode }) {
  return children ? (
    <p role="alert" className="text-[13px] font-medium text-[#b03030]">
      {children}
    </p>
  ) : null;
}

export function PasswordInput({
  invalid,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  const [shown, setShown] = useState(false);
  const ru = useLocale() === "ru";
  const label = shown ? (ru ? "Скрыть пароль" : "Hide password") : ru ? "Показать пароль" : "Show password";
  return (
    <div className="relative">
      <input {...rest} type={shown ? "text" : "password"} maxLength={128} className={cn(inputClass(invalid), "pr-12")} />
      <button
        type="button"
        aria-label={label}
        onClick={() => setShown((v) => !v)}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-xl p-2.5 text-ink-3 hover:text-ink"
      >
        {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

/** Messages for emailed codes, shared by registration and password reset. */
export const CODE_MESSAGES = {
  en: {
    rate_limited: "Too many codes requested. Please wait a few minutes and try again.",
    send_failed: "We couldn't send the email. Please try again.",
    too_many_attempts: "Too many attempts. Request a new code.",
    expired: "This code has expired. Request a new one.",
    invalid: "That code isn't right. Check the email and try again.",
    registered: "This email is already registered. Sign in, or set a new password on the sign-in page.",
    weak: "Use a password of 8 to 128 characters.",
  },
  ru: {
    rate_limited: "Слишком много запросов кода. Подождите несколько минут и попробуйте снова.",
    send_failed: "Не удалось отправить письмо. Попробуйте ещё раз.",
    too_many_attempts: "Слишком много попыток. Запросите новый код.",
    expired: "Срок действия кода истёк. Запросите новый.",
    invalid: "Код неверный. Проверьте письмо и попробуйте ещё раз.",
    registered: "Эта почта уже зарегистрирована. Войдите или задайте новый пароль на странице входа.",
    weak: "Пароль должен содержать от 8 до 128 символов.",
  },
};
