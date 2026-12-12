// Page guard for the Informatics area: signed-in, verified, allowed by role
// and rollout mode. Anything else gets a plain 404 (the feature is invisible
// while it is off).

import { notFound } from "next/navigation";
import { requireRole } from "@/lib/authz";
import { judgeAccessForRole } from "./access";

export async function requireJudgeAccess() {
  const session = await requireRole(["participant", "admin", "super_admin"]);
  const access = judgeAccessForRole((session.user as { role?: string }).role);
  if (!access.canUse) notFound();
  return { session, ...access };
}
