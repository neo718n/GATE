import { z } from "zod";
import type { Locale } from "@/lib/i18n/config";

const LATIN_NAME = /^[A-Za-z][A-Za-z\s'.-]*$/;
const LATIN_TEXT = /^[A-Za-z0-9][A-Za-z0-9\s'.,&()/-]*$/;

const PLAIN_TEXT = /^[\x20-\x7E]+$/;

const MESSAGES = {
  en: {
    name: "Required, in Latin letters as in the passport",
    text: "Required, in Latin characters",
    email: "Enter a valid email",
    phone: "Digits only, with country code",
    country: "Select a country",
    password: "Use 8 to 128 characters",
    dob: "Enter the date of birth",
    adult: "Must be at least 18 years old",
    gender: "Select gender",
  },
  ru: {
    name: "Заполните латиницей, как в загранпаспорте",
    text: "Заполните латинскими буквами",
    email: "Проверьте адрес электронной почты",
    phone: "Только цифры, с кодом страны",
    country: "Выберите страну",
    password: "От 8 до 128 символов",
    dob: "Укажите дату рождения",
    adult: "Возраст — не младше 18 лет",
    gender: "Выберите пол",
  },
};

const fields = (locale: Locale) => {
  const m = MESSAGES[locale];
  return {
    name: z.string().trim().min(2, m.name).max(80, m.name).regex(LATIN_NAME, m.name),
    text: z.string().trim().min(2, m.text).max(120, m.text).regex(LATIN_TEXT, m.text),
    email: z.string().trim().toLowerCase().email(m.email),
    phone: z.string().trim().min(6, m.phone).max(30, m.phone).regex(/^[+0-9\s()-]+$/, m.phone),
    country: z.string().trim().min(2, m.country).max(80, m.country),
    password: passwordSchema(locale),
    gender: z.enum(["male", "female"], { message: m.gender }),
    adultDob: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, m.dob)
      .refine((v) => {
        const d = new Date(`${v}T00:00:00Z`);
        return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v) && d.getUTCFullYear() > 1900;
      }, m.dob)
      .refine((v) => {
        const now = new Date();
        const limit = new Date(Date.UTC(now.getUTCFullYear() - 18, now.getUTCMonth(), now.getUTCDate()));
        return new Date(`${v}T00:00:00Z`) <= limit;
      }, m.adult),
  };
};

export function passwordSchema(locale: Locale = "en") {
  return z.string().min(8, MESSAGES[locale].password).max(128, MESSAGES[locale].password);
}

export function registrationSchema(locale: Locale = "en") {
  const f = fields(locale);
  return z.object({
    name: f.name,
    email: f.email,
    phone: f.phone,
    country: f.country,
    organization: f.text.or(z.literal("")),
    password: f.password,
  });
}

export function parentSchema(locale: Locale = "en") {
  const f = fields(locale);
  return z.object({
    firstName: f.name,
    lastName: f.name,
    dateOfBirth: f.adultDob,
    gender: f.gender,
    phone: f.phone,
    email: f.email.or(z.literal("")),
  });
}

export function teacherSchema(locale: Locale = "en") {
  const f = fields(locale);
  return z.object({
    firstName: f.name,
    lastName: f.name,
    dateOfBirth: f.adultDob,
    gender: f.gender,
    phone: f.phone,
    email: f.email,
    country: f.country,
    school: f.text,
  });
}

/** Who invoices are made out to. */
export function billingSchema(locale: Locale = "en") {
  const m = MESSAGES[locale];
  const line = (min: number, max: number) => z.string().trim().min(min, m.text).max(max, m.text).regex(PLAIN_TEXT, m.text);
  return z.object({
    billingName: line(2, 120),
    billingAddress: line(8, 200),
    billingRegNo: line(2, 60).or(z.literal("")),
  });
}

export type BillingInput = z.infer<ReturnType<typeof billingSchema>>;
export type RegistrationInput = z.infer<ReturnType<typeof registrationSchema>>;
export type ParentInput = z.infer<ReturnType<typeof parentSchema>>;
export type TeacherInput = z.infer<ReturnType<typeof teacherSchema>>;

/** First message per field, for showing next to the inputs. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0] ?? "form")] ??= issue.message;
  return out;
}
