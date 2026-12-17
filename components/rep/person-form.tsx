"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { ChipGroup, CountrySelect, DateOfBirthPicker, Field, LatinInput, inputClass } from "@/components/apply/fields";
import { FormError } from "@/components/rep/auth-card";
import type { PersonResult } from "@/lib/actions/rep-people";
import { useLocale } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { fieldErrors, parentSchema, teacherSchema } from "@/lib/reps/validation";

const T = {
  en: {
    firstName: "First name",
    lastName: "Last name",
    dob: "Date of birth",
    gender: "Gender",
    male: "Male",
    female: "Female",
    phone: "Phone",
    email: "Email",
    emailOptional: "Email (optional)",
    country: "Country",
    school: "School",
    passport: "Exactly as in the passport, in Latin letters",
    cancel: "Cancel",
  },
  ru: {
    firstName: "Имя",
    lastName: "Фамилия",
    dob: "Дата рождения",
    gender: "Пол",
    male: "Мужской",
    female: "Женский",
    phone: "Телефон",
    email: "Электронная почта",
    emailOptional: "Email (необязательно)",
    country: "Страна",
    school: "Школа",
    passport: "Точно как в загранпаспорте, латиницей",
    cancel: "Отмена",
  },
};

const EMPTY = { firstName: "", lastName: "", dateOfBirth: "", gender: "", phone: "", email: "", country: "", school: "" };
export type PersonValues = typeof EMPTY;

/** Passport details of an adult: an accompanying parent or a teacher. */
export function PersonForm({
  kind,
  initial,
  submit,
  submitLabel,
  onSaved,
  onCancel,
}: {
  kind: "parent" | "teacher";
  initial?: Partial<PersonValues>;
  submit: (values: unknown) => Promise<PersonResult>;
  submitLabel: string;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const locale = useLocale();
  const t = T[locale];
  const [values, setValues] = useState<PersonValues>({ ...EMPTY, ...initial });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  const set = (key: keyof PersonValues) => (v: string) => {
    setValues((prev) => ({ ...prev, [key]: v }));
    setErrors((e) => ({ ...e, [key]: "" }));
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const schema = kind === "parent" ? parentSchema(locale) : teacherSchema(locale);
    const parsed = schema.safeParse(values);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    start(async () => {
      const res = await submit(values);
      if (!res.ok) return setErrors(res.errors);
      onSaved();
    });
  };

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
      <div className={cn("grid grid-cols-1 gap-5 md:grid-cols-2", kind === "parent" && "lg:grid-cols-1 2xl:grid-cols-2")}>
        <Field label={t.firstName} hint={t.passport} error={errors.firstName} htmlFor={`${kind}-first`}>
          <LatinInput id={`${kind}-first`} value={values.firstName} onChange={set("firstName")} invalid={!!errors.firstName} placeholder="e.g. Anna" />
        </Field>
        <Field label={t.lastName} hint={t.passport} error={errors.lastName} htmlFor={`${kind}-last`}>
          <LatinInput id={`${kind}-last`} value={values.lastName} onChange={set("lastName")} invalid={!!errors.lastName} placeholder="e.g. Schneider" />
        </Field>
        <Field label={t.dob} error={errors.dateOfBirth} htmlFor={`${kind}-dob`}>
          <DateOfBirthPicker id={`${kind}-dob`} adult value={values.dateOfBirth} onChange={set("dateOfBirth")} invalid={!!errors.dateOfBirth} />
        </Field>
        <Field label={t.gender} error={errors.gender}>
          <ChipGroup
            layoutGroup={`${kind}-gender`}
            columns="grid-cols-2"
            options={[
              { value: "female", label: t.female },
              { value: "male", label: t.male },
            ]}
            value={values.gender || undefined}
            onChange={set("gender")}
          />
        </Field>
        <Field label={t.phone} error={errors.phone} htmlFor={`${kind}-phone`}>
          <input id={`${kind}-phone`} type="tel" value={values.phone} onChange={(e) => set("phone")(e.target.value)} placeholder="+44 7700 900123" className={inputClass(!!errors.phone)} />
        </Field>
        <Field label={kind === "parent" ? t.emailOptional : t.email} error={errors.email} htmlFor={`${kind}-email`}>
          <input id={`${kind}-email`} type="email" value={values.email} onChange={(e) => set("email")(e.target.value)} placeholder="anna@example.eu" className={inputClass(!!errors.email)} />
        </Field>
        {kind === "teacher" && (
          <>
            <Field label={t.country} error={errors.country} htmlFor="teacher-country">
              <CountrySelect id="teacher-country" value={values.country} onChange={set("country")} invalid={!!errors.country} />
            </Field>
            <Field label={t.school} error={errors.school} htmlFor="teacher-school">
              <LatinInput id="teacher-school" value={values.school} onChange={set("school")} invalid={!!errors.school} placeholder="e.g. Gymnasium Mitte" />
            </Field>
          </>
        )}
      </div>
      <FormError>{errors.form}</FormError>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-6 text-[13px] font-semibold text-ivory hover:bg-gate-700 disabled:opacity-60">
          {pending && <Loader2 className="h-4 w-4 animate-spin" />} {submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="inline-flex h-11 items-center rounded-full border border-ink/15 px-5 text-[13px] font-semibold text-ink hover:border-gate-gold">
            {t.cancel}
          </button>
        )}
      </div>
    </form>
  );
}
