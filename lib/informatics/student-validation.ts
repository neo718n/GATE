// Sign-in form of the public Informatics judge (shared by the form and the server actions).

import { z } from "zod";
import type { Locale } from "@/lib/i18n/config";

const LATIN_NAME = /^[A-Za-z][A-Za-z\s'.-]*$/;

const MESSAGES = {
  en: { name: "Required, in Latin letters", email: "Enter a valid email" },
  ru: { name: "Заполните латинскими буквами", email: "Проверьте адрес электронной почты" },
};

export function studentSchema(locale: Locale = "en") {
  const m = MESSAGES[locale];
  const name = z.string().trim().min(2, m.name).max(60, m.name).regex(LATIN_NAME, m.name);
  return z.object({
    firstName: name,
    lastName: name,
    email: z.string().trim().toLowerCase().max(254, m.email).email(m.email),
  });
}

export type StudentInput = z.infer<ReturnType<typeof studentSchema>>;
