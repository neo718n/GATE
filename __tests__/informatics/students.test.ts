import { describe, expect, it } from "vitest";
import { ownerValues, ownsSubmission } from "@/lib/informatics/owner";
import { studentSchema } from "@/lib/informatics/student-validation";

describe("submission owner", () => {
  const student = { kind: "student" as const, studentId: 7 };
  const user = { kind: "user" as const, userId: "u1" };

  it("stores exactly one owner column", () => {
    expect(ownerValues(student)).toEqual({ userId: null, studentId: 7 });
    expect(ownerValues(user)).toEqual({ userId: "u1", studentId: null });
  });

  it("matches only the owner's own submissions", () => {
    expect(ownsSubmission(student, { userId: null, studentId: 7 })).toBe(true);
    expect(ownsSubmission(student, { userId: null, studentId: 8 })).toBe(false);
    expect(ownsSubmission(student, { userId: "u1", studentId: null })).toBe(false);
    expect(ownsSubmission(user, { userId: "u1", studentId: null })).toBe(true);
    expect(ownsSubmission(user, { userId: null, studentId: 7 })).toBe(false);
  });
});

describe("student sign-in form", () => {
  const ok = { firstName: "Emma", lastName: "Schneider", email: " Emma.Schneider@Example.com " };

  it("accepts Latin names and lower-cases the email", () => {
    const r = studentSchema("en").safeParse(ok);
    expect(r.success).toBe(true);
    expect(r.data?.email).toBe("emma.schneider@example.com");
  });

  it("rejects non-Latin names, short names and bad emails", () => {
    expect(studentSchema("en").safeParse({ ...ok, firstName: "Эмма" }).success).toBe(false);
    expect(studentSchema("en").safeParse({ ...ok, lastName: "S" }).success).toBe(false);
    expect(studentSchema("en").safeParse({ ...ok, email: "emma@" }).success).toBe(false);
  });

  it("allows hyphens and apostrophes in names", () => {
    expect(studentSchema("en").safeParse({ ...ok, firstName: "Anne-Marie", lastName: "O'Neill" }).success).toBe(true);
  });
});
