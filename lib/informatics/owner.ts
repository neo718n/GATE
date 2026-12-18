// Who a submission belongs to: a site user (admins testing from the dashboard)
// or an Informatics student (the public judge at /informatics).

import { eq, type SQL } from "drizzle-orm";
import { informaticsSubmissions } from "@/lib/db/schema";

export type JudgeOwner = { kind: "user"; userId: string } | { kind: "student"; studentId: number };

/** Which area a page or request belongs to; also sent by the client as `profile`. */
export type JudgeProfile = JudgeOwner["kind"];

export interface JudgeViewer {
  owner: JudgeOwner;
  isAdmin: boolean;
  /** Base path of the area's pages, e.g. "/informatics" or "/participant/informatics". */
  base: string;
}

export function ownerWhere(owner: JudgeOwner): SQL {
  return owner.kind === "user"
    ? eq(informaticsSubmissions.userId, owner.userId)
    : eq(informaticsSubmissions.studentId, owner.studentId);
}

export function ownerValues(owner: JudgeOwner): { userId: string | null; studentId: number | null } {
  return owner.kind === "user"
    ? { userId: owner.userId, studentId: null }
    : { userId: null, studentId: owner.studentId };
}

export function ownsSubmission(owner: JudgeOwner, sub: { userId: string | null; studentId: number | null }): boolean {
  return owner.kind === "user" ? sub.userId === owner.userId : sub.studentId === owner.studentId;
}

export const STUDENT_BASE = "/informatics";
export const DASHBOARD_BASE = "/participant/informatics";
