// Who may use the Informatics judge, by role and rollout mode
// (INFORMATICS_JUDGE_ENABLED, see lib/judge/config.ts).

import { judgeMode, type JudgeMode } from "@/lib/judge/config";

const ADMIN_ROLES = new Set(["admin", "super_admin"]);

export interface JudgeAccess {
  canUse: boolean;
  isAdmin: boolean;
}

export function judgeAccessForRole(role: string | undefined | null, mode: JudgeMode = judgeMode()): JudgeAccess {
  const r = role ?? "participant";
  const isAdmin = ADMIN_ROLES.has(r);
  const canUse = mode === "on" ? isAdmin || r === "participant" : mode === "admin" ? isAdmin : false;
  return { isAdmin, canUse };
}
