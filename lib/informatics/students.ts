import "server-only";
import { createHash, randomBytes, randomInt } from "crypto";
import { cookies, headers } from "next/headers";
import { and, desc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  informaticsStudentOtps,
  informaticsStudents,
  informaticsStudentSessions,
  type InformaticsStudent,
} from "@/lib/db/schema";
import { DEFAULT_FROM, resend } from "@/lib/email";
import { geoFromHeaders } from "./events";

// Informatics students are a separate profile from site accounts (better-auth)
// and representatives. A student types a name and an email, gets a 6-digit
// code by email and is signed in: no password. The first confirmed code
// creates the profile, later codes sign in to it. A session lasts 90 days.

export const STUDENT_COOKIE = "gate_inf_session";
const SESSION_DAYS = 90;
const OTP_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_PER_WINDOW = 3;

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export type SendCodeResult = { ok: true } | { ok: false; reason: "rate_limited" | "send_failed" };

export async function sendStudentCode(rawEmail: string, firstName: string, ru: boolean): Promise<SendCodeResult> {
  const email = normalizeEmail(rawEmail);
  const windowStart = new Date(Date.now() - OTP_MINUTES * 60_000);
  const recent = await db
    .select({ id: informaticsStudentOtps.id })
    .from(informaticsStudentOtps)
    .where(and(eq(informaticsStudentOtps.email, email), gt(informaticsStudentOtps.createdAt, windowStart)));
  if (recent.length >= OTP_MAX_PER_WINDOW) return { ok: false, reason: "rate_limited" };

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.insert(informaticsStudentOtps).values({
    email,
    codeHash: sha256(`${email}:${code}`),
    expiresAt: new Date(Date.now() + OTP_MINUTES * 60_000),
  });

  const t = ru
    ? {
        subject: `${code} — код входа G.A.T.E. Informatics`,
        hello: `Здравствуйте, ${escapeHtml(firstName)}!`,
        use: "Введите этот код на сайте, чтобы начать решать задачи по информатике.",
        expires: `Код действует ${OTP_MINUTES} минут. Если вы его не запрашивали, просто проигнорируйте это письмо.`,
      }
    : {
        subject: `${code} is your G.A.T.E. Informatics sign-in code`,
        hello: `Hello ${escapeHtml(firstName)},`,
        use: "Enter this code on the website to start solving the Informatics problems.",
        expires: `The code expires in ${OTP_MINUTES} minutes. If you didn't request it, you can ignore this email.`,
      };

  const { error } = await resend.emails.send({
    from: DEFAULT_FROM,
    to: email,
    subject: t.subject,
    html: `<div lang="${ru ? "ru" : "en"}" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:40px 32px;background:#FAF7F0;border-radius:24px">
      <p style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.28em;color:#C9993A;margin:0 0 24px">G.A.T.E. Informatics</p>
      <h1 style="font-size:26px;font-weight:500;color:#0B1F3A;margin:0 0 8px;font-family:Georgia,serif">${t.hello}</h1>
      <p style="font-size:14px;color:#3A4A62;line-height:1.7;margin:0 0 28px">${t.use}</p>
      <div style="text-align:center;padding:26px;background:#FFFFFF;border-radius:18px;margin:0 0 28px">
        <span style="font-size:38px;letter-spacing:0.35em;color:#0B1F3A;font-family:Georgia,serif">${code}</span>
      </div>
      <p style="font-size:12px;color:#6B7A90;line-height:1.7;margin:0">${t.expires}</p>
    </div>`,
  });
  if (error) return { ok: false, reason: "send_failed" };
  return { ok: true };
}

export type CodeFailure = "invalid" | "expired" | "too_many_attempts";

/** Checks the latest code sent to an address and uses it up. Null means it was right. */
async function consumeCode(email: string, code: string): Promise<CodeFailure | null> {
  const otp = await db.query.informaticsStudentOtps.findFirst({
    where: and(eq(informaticsStudentOtps.email, email), isNull(informaticsStudentOtps.usedAt)),
    orderBy: desc(informaticsStudentOtps.createdAt),
  });
  if (!otp || otp.expiresAt < new Date()) return "expired";

  // Count the attempt first, in one statement, so parallel guesses can't get past the limit.
  const [attempt] = await db
    .update(informaticsStudentOtps)
    .set({ attempts: sql`${informaticsStudentOtps.attempts} + 1` })
    .where(and(eq(informaticsStudentOtps.id, otp.id), lt(informaticsStudentOtps.attempts, OTP_MAX_ATTEMPTS)))
    .returning({ id: informaticsStudentOtps.id });
  if (!attempt) return "too_many_attempts";
  if (otp.codeHash !== sha256(`${email}:${code.trim()}`)) return "invalid";

  const [used] = await db
    .update(informaticsStudentOtps)
    .set({ usedAt: new Date() })
    .where(and(eq(informaticsStudentOtps.id, otp.id), isNull(informaticsStudentOtps.usedAt)))
    .returning({ id: informaticsStudentOtps.id });
  return used ? null : "expired";
}

/**
 * Confirms the code, creates the profile on first sign-in (the typed name is
 * kept up to date on later ones) and starts a session.
 */
export async function signInStudent(input: {
  email: string;
  firstName: string;
  lastName: string;
  code: string;
}): Promise<{ ok: true } | { ok: false; reason: CodeFailure }> {
  const email = normalizeEmail(input.email);
  const failure = await consumeCode(email, input.code);
  if (failure) return { ok: false, reason: failure };

  const now = new Date();
  const requestHeaders = await headers();
  const geo = geoFromHeaders(requestHeaders);
  const [student] = await db
    .insert(informaticsStudents)
    .values({ email, firstName: input.firstName, lastName: input.lastName, lastLoginAt: now, ...geo })
    .onConflictDoUpdate({
      target: informaticsStudents.email,
      // Geo is where the profile was created; filled later only if it was unknown then.
      set: {
        firstName: input.firstName,
        lastName: input.lastName,
        lastLoginAt: now,
        countryCode: sql`coalesce(${informaticsStudents.countryCode}, excluded.country_code)`,
        region: sql`coalesce(${informaticsStudents.region}, excluded.region)`,
        city: sql`coalesce(${informaticsStudents.city}, excluded.city)`,
      },
    })
    .returning();

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(informaticsStudentSessions).values({
    studentId: student.id,
    tokenHash: sha256(token),
    expiresAt,
    userAgent: requestHeaders.get("user-agent")?.slice(0, 300) ?? null,
  });
  (await cookies()).set({
    name: STUDENT_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return { ok: true };
}

export async function getStudent(): Promise<InformaticsStudent | null> {
  const token = (await cookies()).get(STUDENT_COOKIE)?.value;
  if (!token) return null;
  const session = await db.query.informaticsStudentSessions.findFirst({
    where: and(eq(informaticsStudentSessions.tokenHash, sha256(token)), gt(informaticsStudentSessions.expiresAt, new Date())),
    with: { student: true },
  });
  return session?.student ?? null;
}

export async function signOutStudent() {
  const jar = await cookies();
  const token = jar.get(STUDENT_COOKIE)?.value;
  if (token) await db.delete(informaticsStudentSessions).where(eq(informaticsStudentSessions.tokenHash, sha256(token)));
  jar.delete(STUDENT_COOKIE);
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
