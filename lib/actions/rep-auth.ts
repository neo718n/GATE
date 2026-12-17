"use server";

import { headers } from "next/headers";
import { getLocale } from "@/lib/i18n/server";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  completeRegistration,
  requestPasswordCode,
  requestRegistrationCode,
  setPasswordWithCode,
  signInRep,
} from "@/lib/reps/auth";
import { notifyNewRepresentative } from "@/lib/reps/emails";
import { fieldErrors, passwordSchema, registrationSchema } from "@/lib/reps/validation";

const MINUTE = 60_000;

/** Per-address brake on top of the limits stored in the database. */
async function allowed(action: string, limit: number) {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  return checkRateLimit(`rep-${action}:${ip}`, limit, 15 * MINUTE).ok;
}

export async function repSignIn(email: string, password: string) {
  if (typeof email !== "string" || typeof password !== "string" || password.length > 128) {
    return { ok: false as const, reason: "invalid" as const };
  }
  if (!(await allowed("login", 30))) return { ok: false as const, reason: "locked" as const };
  return signInRep(email, password);
}

export async function repRegister(raw: unknown) {
  const parsed = registrationSchema(await getLocale()).safeParse(raw);
  if (!parsed.success) return { ok: false as const, errors: fieldErrors(parsed.error) };
  if (!(await allowed("code", 10))) return { ok: false as const, reason: "rate_limited" as const };
  return requestRegistrationCode(parsed.data);
}

export async function repConfirmRegistration(raw: unknown, code: string) {
  const parsed = registrationSchema(await getLocale()).safeParse(raw);
  if (!parsed.success) return { ok: false as const, errors: fieldErrors(parsed.error) };
  const res = await completeRegistration(parsed.data, String(code));
  if (!res.ok) return res;
  await notifyNewRepresentative(res.rep).catch((e) => console.error("Representative notice failed:", e));
  return { ok: true as const };
}

export async function repRequestPasswordCode(email: string) {
  if (!(await allowed("code", 10))) return { ok: false as const, reason: "rate_limited" as const };
  return requestPasswordCode(String(email));
}

export async function repSetPassword(email: string, code: string, password: string) {
  const parsed = passwordSchema(await getLocale()).safeParse(password);
  if (!parsed.success) return { ok: false as const, reason: "weak" as const };
  return setPasswordWithCode(String(email), String(code), parsed.data);
}
