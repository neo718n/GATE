"use server";

// Sign-in of the public Informatics judge: name + email -> emailed 6-digit code.

import { redirect } from "next/navigation";
import { studentJudgeOpen } from "@/lib/informatics/guard";
import { studentSchema } from "@/lib/informatics/student-validation";
import { sendStudentCode, signInStudent, signOutStudent, type CodeFailure } from "@/lib/informatics/students";
import { localizePath } from "@/lib/i18n/config";
import { getLocale } from "@/lib/i18n/server";

type Fail<R extends string> = { ok: false; reason: R; fields?: Record<string, string> };

export async function requestStudentCode(
  input: unknown,
): Promise<{ ok: true } | Fail<"invalid_form" | "closed" | "rate_limited" | "send_failed">> {
  if (!studentJudgeOpen()) return { ok: false, reason: "closed" };
  const locale = await getLocale();
  const parsed = studentSchema(locale).safeParse(input);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0])] ??= issue.message;
    return { ok: false, reason: "invalid_form", fields };
  }
  return sendStudentCode(parsed.data.email, parsed.data.firstName, locale === "ru");
}

export async function confirmStudentCode(
  input: unknown,
  code: string,
): Promise<{ ok: true } | Fail<"invalid_form" | "closed" | CodeFailure>> {
  if (!studentJudgeOpen()) return { ok: false, reason: "closed" };
  const parsed = studentSchema(await getLocale()).safeParse(input);
  if (!parsed.success || typeof code !== "string" || !/^\d{6}$/.test(code.trim())) {
    return { ok: false, reason: "invalid_form" };
  }
  return signInStudent({ ...parsed.data, code });
}

export async function signOutStudentAction() {
  await signOutStudent();
  redirect(localizePath("/informatics", await getLocale()));
}
