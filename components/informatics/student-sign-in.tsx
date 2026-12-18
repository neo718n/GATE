"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Field, inputClass, LatinInput } from "@/components/apply/fields";
import { AuthCard, AuthHeading, CODE_MESSAGES, FormError, PrimaryButton } from "@/components/rep/auth-card";
import { CodeInput } from "@/components/rep/code-input";
import { confirmStudentCode, requestStudentCode } from "@/lib/actions/informatics-student";
import { useLocale } from "@/lib/i18n/client";

const T = {
  en: {
    eyebrow: "GATE Informatics",
    title: "Solve the sample problems online",
    lead: "Type your name and email. We'll send a 6-digit code, and you can start right away. No password needed.",
    firstName: "First name",
    lastName: "Last name",
    email: "Email",
    send: "Send code",
    codeTitle: "Check your email",
    codeLead: (e: string) => `We sent a 6-digit code to ${e}. It may take a minute; check the spam folder too.`,
    code: "6-digit code",
    confirm: "Start solving",
    resend: "Send a new code",
    sent: "A new code is on its way.",
    back: "Change name or email",
    closed: "The Informatics judge is not open right now.",
  },
  ru: {
    eyebrow: "GATE Informatics",
    title: "Решайте задачи онлайн",
    lead: "Укажите имя и почту. Мы пришлём 6-значный код, и можно сразу начинать. Пароль не нужен.",
    firstName: "Имя",
    lastName: "Фамилия",
    email: "Электронная почта",
    send: "Получить код",
    codeTitle: "Проверьте почту",
    codeLead: (e: string) => `Мы отправили 6-значный код на ${e}. Письмо может прийти через минуту; проверьте и папку «Спам».`,
    code: "6-значный код",
    confirm: "Начать решать",
    resend: "Отправить новый код",
    sent: "Новый код уже в пути.",
    back: "Изменить имя или почту",
    closed: "Проверка задач по информатике сейчас закрыта.",
  },
};

export function StudentSignIn() {
  const router = useRouter();
  const locale = useLocale();
  const t = T[locale];
  const codeText = CODE_MESSAGES[locale];
  const [stage, setStage] = useState<"details" | "code">("details");
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "" });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  function sendCode() {
    setError("");
    setNotice("");
    startTransition(async () => {
      const res = await requestStudentCode(form);
      if (res.ok) {
        if (stage === "code") setNotice(t.sent);
        setFields({});
        setCode("");
        setStage("code");
        return;
      }
      if (res.reason === "invalid_form") setFields(res.fields ?? {});
      else setError(res.reason === "closed" ? t.closed : codeText[res.reason]);
    });
  }

  function confirm(value = code) {
    if (value.length !== 6) return;
    setError("");
    startTransition(async () => {
      const res = await confirmStudentCode(form, value);
      if (res.ok) {
        router.refresh();
        return;
      }
      setCode("");
      if (res.reason === "invalid_form") setStage("details");
      else setError(res.reason === "closed" ? t.closed : codeText[res.reason]);
    });
  }

  if (stage === "code") {
    return (
      <AuthCard>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            confirm();
          }}
          className="flex flex-col gap-7"
        >
          <AuthHeading eyebrow={t.eyebrow} title={t.codeTitle}>
            {t.codeLead(form.email.trim().toLowerCase())}
          </AuthHeading>
          <CodeInput value={code} onChange={setCode} onComplete={confirm} label={t.code} />
          <FormError>{error}</FormError>
          {notice && <p className="text-[13px] font-medium text-gate-gold">{notice}</p>}
          <PrimaryButton pending={pending} disabled={code.length !== 6}>
            {t.confirm}
          </PrimaryButton>
          <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
            <button
              type="button"
              onClick={() => {
                setStage("details");
                setError("");
              }}
              className="inline-flex items-center gap-1.5 font-semibold text-ink-2 hover:text-ink"
            >
              <ArrowLeft className="h-4 w-4" /> {t.back}
            </button>
            <button type="button" onClick={sendCode} disabled={pending} className="font-semibold text-gate-gold hover:underline">
              {t.resend}
            </button>
          </div>
        </form>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendCode();
        }}
        className="flex flex-col gap-6"
        noValidate
      >
        <AuthHeading eyebrow={t.eyebrow} title={t.title}>
          {t.lead}
        </AuthHeading>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <Field label={t.firstName} htmlFor="inf-first" error={fields.firstName}>
            <LatinInput
              id="inf-first"
              value={form.firstName}
              onChange={set("firstName")}
              invalid={!!fields.firstName}
              placeholder="Emma"
              maxLength={60}
              autoComplete="given-name"
            />
          </Field>
          <Field label={t.lastName} htmlFor="inf-last" error={fields.lastName}>
            <LatinInput
              id="inf-last"
              value={form.lastName}
              onChange={set("lastName")}
              invalid={!!fields.lastName}
              placeholder="Schneider"
              maxLength={60}
              autoComplete="family-name"
            />
          </Field>
        </div>
        <Field label={t.email} htmlFor="inf-email" error={fields.email}>
          <input
            id="inf-email"
            type="email"
            inputMode="email"
            value={form.email}
            onChange={(e) => set("email")(e.target.value)}
            className={inputClass(!!fields.email)}
            placeholder="emma.schneider@example.com"
            maxLength={254}
            autoComplete="email"
            spellCheck={false}
          />
        </Field>
        <FormError>{error}</FormError>
        <PrimaryButton pending={pending}>{t.send}</PrimaryButton>
      </form>
    </AuthCard>
  );
}
