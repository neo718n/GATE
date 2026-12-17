import { describe, expect, it } from "vitest";
import { parentSchema, registrationSchema, teacherSchema } from "@/lib/reps/validation";

const parent = { firstName: "Anna", lastName: "Huber", dateOfBirth: "1984-02-20", gender: "female", phone: "+43 660 1234567", email: "" };

describe("representative forms", () => {
  it("accepts an adult parent without an email", () => {
    expect(parentSchema().safeParse(parent).success).toBe(true);
  });

  it("rejects minors, impossible dates and non-Latin names", () => {
    const year = new Date().getUTCFullYear() - 10;
    expect(parentSchema().safeParse({ ...parent, dateOfBirth: `${year}-01-01` }).success).toBe(false);
    expect(parentSchema().safeParse({ ...parent, dateOfBirth: "1984-02-31" }).success).toBe(false);
    expect(parentSchema().safeParse({ ...parent, firstName: "Анна" }).success).toBe(false);
  });

  it("requires an email, country and school for teachers", () => {
    const res = teacherSchema().safeParse({ ...parent, country: "", school: "" });
    expect(res.success).toBe(false);
    expect(res.error?.issues.map((i) => i.path[0])).toEqual(expect.arrayContaining(["email", "country", "school"]));
  });

  it("drops fields a visitor must not set when registering", () => {
    const data = registrationSchema().parse({
      name: "Emma Schneider", email: " Emma@School.EU ", phone: "+43 660 1234567", country: "Austria", organization: "", password: "longenough", status: "approved", active: true,
    });
    expect(data.email).toBe("emma@school.eu");
    expect(data).not.toHaveProperty("status");
  });
});
