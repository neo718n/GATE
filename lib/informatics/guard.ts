// Guards for the two Informatics areas. Anything not allowed gets a plain 404
// (the feature is invisible while it is off).
//
// - Dashboard (/participant/informatics): signed-in site users, by role and rollout mode.
// - Public judge (/informatics): Informatics students (lib/informatics/students.ts),
//   only when the judge is fully on.

import "server-only";
import { notFound } from "next/navigation";
import { getCurrentSession, requireRole } from "@/lib/authz";
import { judgeMode } from "@/lib/judge/config";
import { judgeAccessForRole } from "./access";
import { DASHBOARD_BASE, STUDENT_BASE, type JudgeProfile, type JudgeViewer } from "./owner";
import { getStudent } from "./students";

export async function requireJudgeAccess(): Promise<JudgeViewer> {
  const session = await requireRole(["participant", "admin", "super_admin"]);
  const access = judgeAccessForRole((session.user as { role?: string }).role);
  if (!access.canUse) notFound();
  return { owner: { kind: "user", userId: session.user.id }, isAdmin: access.isAdmin, base: DASHBOARD_BASE };
}

/** The public judge is open only when the rollout mode is "on". */
export function studentJudgeOpen(): boolean {
  return judgeMode() === "on";
}

/** Null when no student is signed in (the page then shows the sign-in form). */
export async function studentViewer(): Promise<JudgeViewer | null> {
  if (!studentJudgeOpen()) notFound();
  const student = await getStudent();
  if (!student) return null;
  return { owner: { kind: "student", studentId: student.id }, isAdmin: false, base: STUDENT_BASE };
}

/** For API routes: resolves the caller for the given area, or null. */
export async function viewerForRequest(profile: JudgeProfile): Promise<JudgeViewer | null> {
  if (profile === "student") {
    if (!studentJudgeOpen()) return null;
    const student = await getStudent();
    return student ? { owner: { kind: "student", studentId: student.id }, isAdmin: false, base: STUDENT_BASE } : null;
  }
  const session = await getCurrentSession();
  if (!session || !session.user.emailVerified) return null;
  const access = judgeAccessForRole((session.user as { role?: string }).role);
  if (!access.canUse) return null;
  return { owner: { kind: "user", userId: session.user.id }, isAdmin: access.isAdmin, base: DASHBOARD_BASE };
}
