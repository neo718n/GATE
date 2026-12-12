// @vitest-environment node
import { describe, expect, it } from "vitest";
import { judgeAccessForRole } from "@/lib/informatics/access";

describe("judgeAccessForRole", () => {
  it("is invisible to everyone when off", () => {
    expect(judgeAccessForRole("participant", "off").canUse).toBe(false);
    expect(judgeAccessForRole("super_admin", "off").canUse).toBe(false);
  });

  it("admin mode lets only admins in", () => {
    expect(judgeAccessForRole("admin", "admin")).toEqual({ isAdmin: true, canUse: true });
    expect(judgeAccessForRole("participant", "admin").canUse).toBe(false);
  });

  it("on mode adds participants, never other roles", () => {
    expect(judgeAccessForRole("participant", "on").canUse).toBe(true);
    expect(judgeAccessForRole(undefined, "on").canUse).toBe(true);
    expect(judgeAccessForRole("coordinator", "on").canUse).toBe(false);
    expect(judgeAccessForRole("partner_contact", "on").canUse).toBe(false);
  });
});
