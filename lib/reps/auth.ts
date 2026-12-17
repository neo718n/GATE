import "server-only";
import { createHash, randomBytes, randomInt } from "crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, desc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { db } from "@/lib/db";
import { repOtps, repSessions, representatives, type Representative } from "@/lib/db/schema";
import { DEFAULT_FROM, resend } from "@/lib/email";
import { localizePath } from "@/lib/i18n/config";
import { getLocale } from "@/lib/i18n/server";
import type { RegistrationInput } from "./validation";

// Representative sign-in is separate from better-auth. Representatives register
// themselves, an admin approves them, and they sign in with email + password.
// Emailed codes prove who owns an address: when registering and when setting
// or resetting a password. A session lasts 90 days.

export const REP_COOKIE = "gate_rep_session";
const SESSION_DAYS = 90;
const OTP_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_PER_WINDOW = 3;
const MAX_FAILED_LOGINS = 10;
const LOCK_MINUTES = 15;

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
const normalize = (email: string) => email.trim().toLowerCase();

const findRep = (email: string) =>
  db.query.representatives.findFirst({ where: eq(representatives.email, normalize(email)) });

/** Approved by an admin and not switched off. */
export const hasAccess = (rep: Pick<Representative, "active" | "status">) => rep.active && rep.status === "approved";

/* ───────────────────────── Emailed codes ───────────────────────── */

export type SendCodeResult = { ok: true } | { ok: false; reason: "registered" | "rate_limited" | "send_failed" };

async function sendCode(rawEmail: string, name: string, purpose: "register" | "password"): Promise<SendCodeResult> {
  const email = normalize(rawEmail);
  const windowStart = new Date(Date.now() - OTP_MINUTES * 60_000);
  const recent = await db
    .select({ id: repOtps.id })
    .from(repOtps)
    .where(and(eq(repOtps.email, email), gt(repOtps.createdAt, windowStart)));
  if (recent.length >= OTP_MAX_PER_WINDOW) return { ok: false, reason: "rate_limited" };

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.insert(repOtps).values({
    email,
    codeHash: sha256(`${email}:${code}`),
    expiresAt: new Date(Date.now() + OTP_MINUTES * 60_000),
  });

  const ru = (await getLocale()) === "ru";
  const t = ru
    ? {
        subject: `${code} — код подтверждения G.A.T.E.`,
        hello: `Здравствуйте, ${escapeHtml(name)}!`,
        use:
          purpose === "register"
            ? "Введите этот код, чтобы подтвердить почту и отправить заявку представителя."
            : "Введите этот код, чтобы задать новый пароль для кабинета партнёра.",
        expires: `Код действует ${OTP_MINUTES} минут. Если вы его не запрашивали, просто проигнорируйте это письмо.`,
      }
    : {
        subject: `${code} is your G.A.T.E. confirmation code`,
        hello: `Hello ${escapeHtml(name)},`,
        use:
          purpose === "register"
            ? "Use this code to confirm your email and send your representative request."
            : "Use this code to set a new password for your partner dashboard.",
        expires: `The code expires in ${OTP_MINUTES} minutes. If you didn't request it, you can ignore this email.`,
      };

  const { error } = await resend.emails.send({
    from: DEFAULT_FROM,
    to: email,
    subject: t.subject,
    html: `<div lang="${ru ? "ru" : "en"}" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:40px 32px;background:#FAF7F0;border-radius:24px">
      <p style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.28em;color:#C9993A;margin:0 0 24px">G.A.T.E. Partners</p>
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
async function consumeCode(rawEmail: string, code: string): Promise<CodeFailure | null> {
  const email = normalize(rawEmail);
  const otp = await db.query.repOtps.findFirst({
    where: and(eq(repOtps.email, email), isNull(repOtps.usedAt)),
    orderBy: desc(repOtps.createdAt),
  });
  if (!otp || otp.expiresAt < new Date()) return "expired";

  // Count the attempt first, in one statement, so parallel guesses can't
  // get past the limit.
  const [attempt] = await db
    .update(repOtps)
    .set({ attempts: sql`${repOtps.attempts} + 1` })
    .where(and(eq(repOtps.id, otp.id), lt(repOtps.attempts, OTP_MAX_ATTEMPTS)))
    .returning({ id: repOtps.id });
  if (!attempt) return "too_many_attempts";
  if (otp.codeHash !== sha256(`${email}:${code.trim()}`)) return "invalid";

  const [used] = await db
    .update(repOtps)
    .set({ usedAt: new Date() })
    .where(and(eq(repOtps.id, otp.id), isNull(repOtps.usedAt)))
    .returning({ id: repOtps.id });
  return used ? null : "expired";
}

/* ───────────────────────── Registration ───────────────────────── */

export async function requestRegistrationCode(data: RegistrationInput): Promise<SendCodeResult> {
  if (await findRep(data.email)) return { ok: false, reason: "registered" };
  return sendCode(data.email, data.name, "register");
}

/**
 * Creates the pending representative. Nothing is stored before the code is
 * confirmed, so nobody can register an address they don't own.
 */
export async function completeRegistration(
  data: RegistrationInput,
  code: string,
): Promise<{ ok: true; rep: Representative } | { ok: false; reason: CodeFailure | "registered" }> {
  const failure = await consumeCode(data.email, code);
  if (failure) return { ok: false, reason: failure };
  const [rep] = await db
    .insert(representatives)
    .values({
      email: data.email,
      name: data.name,
      phone: data.phone,
      country: data.country,
      organization: data.organization || null,
      passwordHash: await hashPassword(data.password),
      status: "pending",
    })
    .onConflictDoNothing({ target: representatives.email })
    .returning();
  return rep ? { ok: true, rep } : { ok: false, reason: "registered" };
}

/* ───────────────────────── Password ───────────────────────── */

/** Always reports success for unknown emails, so it can't be used to find accounts. */
export async function requestPasswordCode(email: string): Promise<SendCodeResult> {
  const rep = await findRep(email);
  if (!rep) return { ok: true };
  return sendCode(rep.email, rep.name, "password");
}

/** Sets a new password and signs the representative out everywhere. */
export async function setPasswordWithCode(
  email: string,
  code: string,
  password: string,
): Promise<{ ok: true } | { ok: false; reason: CodeFailure }> {
  const rep = await findRep(email);
  if (!rep) return { ok: false, reason: "expired" };
  const failure = await consumeCode(email, code);
  if (failure) return { ok: false, reason: failure };
  await db
    .update(representatives)
    .set({ passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null, updatedAt: new Date() })
    .where(eq(representatives.id, rep.id));
  await db.delete(repSessions).where(eq(repSessions.representativeId, rep.id));
  return { ok: true };
}

/* ───────────────────────── Sign-in ───────────────────────── */

export type SignInResult = { ok: true } | { ok: false; reason: "invalid" | "locked" | "pending" | "rejected" | "disabled" };

export async function signInRep(email: string, password: string): Promise<SignInResult> {
  const rep = await findRep(email);
  if (!rep?.passwordHash) {
    // Same work as a real check, so timing doesn't reveal which emails exist.
    await hashPassword(password);
    return { ok: false, reason: "invalid" };
  }
  if (rep.lockedUntil && rep.lockedUntil > new Date()) return { ok: false, reason: "locked" };

  if (!(await verifyPassword({ hash: rep.passwordHash, password }))) {
    const [row] = await db
      .update(representatives)
      .set({ failedLogins: sql`${representatives.failedLogins} + 1` })
      .where(eq(representatives.id, rep.id))
      .returning({ failed: representatives.failedLogins });
    if (row && row.failed >= MAX_FAILED_LOGINS) {
      await db
        .update(representatives)
        .set({ failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) })
        .where(eq(representatives.id, rep.id));
    }
    return { ok: false, reason: "invalid" };
  }

  // The account's state is only revealed to someone who knows the password.
  if (rep.status !== "approved") return { ok: false, reason: rep.status };
  if (!rep.active) return { ok: false, reason: "disabled" };

  await startSession(rep);
  return { ok: true };
}

async function startSession(rep: Representative) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(repSessions).values({
    representativeId: rep.id,
    tokenHash: sha256(token),
    expiresAt,
    userAgent: (await headers()).get("user-agent")?.slice(0, 300) ?? null,
  });
  await db
    .update(representatives)
    .set({ lastLoginAt: new Date(), failedLogins: 0, lockedUntil: null })
    .where(eq(representatives.id, rep.id));

  (await cookies()).set({
    name: REP_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function getRepSession(): Promise<Representative | null> {
  const token = (await cookies()).get(REP_COOKIE)?.value;
  if (!token) return null;
  const session = await db.query.repSessions.findFirst({
    where: and(eq(repSessions.tokenHash, sha256(token)), gt(repSessions.expiresAt, new Date())),
    with: { representative: true },
  });
  if (!session || !hasAccess(session.representative)) return null;
  return session.representative;
}

/** Use in rep pages; sends signed-out visitors to the sign-in screen. */
export async function requireRep(): Promise<Representative> {
  const rep = await getRepSession();
  if (!rep) redirect(localizePath("/", await getLocale()));
  return rep;
}

export async function signOutRep() {
  const jar = await cookies();
  const token = jar.get(REP_COOKIE)?.value;
  if (token) await db.delete(repSessions).where(eq(repSessions.tokenHash, sha256(token)));
  jar.delete(REP_COOKIE);
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
