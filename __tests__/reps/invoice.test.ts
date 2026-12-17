import { afterEach, describe, expect, it, vi } from "vitest";
import { bankTransfer, invoiceItems, invoiceNumber, invoiceProgramme, parseBankDetails } from "@/lib/reps/invoice";
import { quote } from "@/lib/reps/pricing";
import { billingSchema } from "@/lib/reps/validation";

afterEach(() => vi.unstubAllEnvs());

describe("EdSquare invoices", () => {
  it("uses random eight-digit numbers", () => {
    const numbers = Array.from({ length: 200 }, invoiceNumber);
    expect(numbers.every((n) => /^EDS-INV-[1-9]\d{7}$/.test(n))).toBe(true);
    expect(new Set(numbers).size).toBe(200);
  });

  it("lists everyone at G.A.T.E. prices, with free teachers at zero, and adds up to the charge", () => {
    const students = Array.from({ length: 10 }, (_, i) => ({
      id: i + 1,
      firstName: "Student",
      lastName: String(i + 1),
      reference: `REF${i + 1}`,
      parents: i === 0 ? [{ id: 7, firstName: "Anna", lastName: "Huber" }] : [],
    }));
    const teachers = [{ id: 3, firstName: "Sophie", lastName: "Bauer" }];
    const unpaid = (p: { id: number }[]) => p.map(({ id }) => ({ id, paid: false }));
    const q = quote(
      { students: unpaid(students), parents: [{ id: 7, paid: false }], teachers: unpaid(teachers) },
      { students: students.map((s) => s.id), parents: [7], teachers: [3] },
    );
    const items = invoiceItems({ students, teachers }, q);
    expect(items).toHaveLength(12);
    expect(items.reduce((n, i) => n + i.amountCents, 0)).toBe(q.totalCents);
    expect(items[10]).toEqual({ description: "Programme fee, accompanying parent: Anna Huber", detail: "travelling with Student 1", amountCents: 85_000 });
    expect(items[11]).toEqual({ description: "Programme fee, teacher: Sophie Bauer", detail: "complimentary place", amountCents: 0 });
  });

  it("names the programme in full", () => {
    expect(invoiceProgramme({ name: "GATE Winter 2027", host: "Shaoxing University", country: "China", dateLabel: "3–9 January 2027" })).toBe(
      "G.A.T.E. Winter 2027, Shaoxing University, China, 3 to 9 January 2027",
    );
  });

  it("offers a bank transfer only with bank details, up to the end of the due date in Hong Kong", () => {
    const edition = { paymentDueDate: "2026-12-25" };
    vi.stubEnv("EDSQUARE_BANK_DETAILS", "");
    expect(bankTransfer(edition, new Date("2026-12-20"))).toBeUndefined();
    vi.stubEnv("EDSQUARE_BANK_DETAILS", "Bank: Example: Bank | Account number: 1 | broken");
    expect(parseBankDetails(process.env.EDSQUARE_BANK_DETAILS)).toEqual([["Bank", "Example: Bank"], ["Account number", "1"]]);
    expect(bankTransfer(edition, new Date("2026-12-25T15:59:00Z"))?.dueOn).toBe("25 December 2026");
    expect(bankTransfer(edition, new Date("2026-12-25T16:01:00Z"))).toBeUndefined();
    expect(bankTransfer({}, new Date("2026-12-20"))).toBeUndefined();
  });

  it("accepts Latin billing details only", () => {
    const ok = { billingName: "Vienna Science School", billingAddress: "Schulgasse 12, 1010 Vienna, Austria", billingRegNo: "" };
    expect(billingSchema().safeParse(ok).success).toBe(true);
    expect(billingSchema().safeParse({ ...ok, billingName: "Школа" }).success).toBe(false);
    expect(billingSchema().safeParse({ ...ok, billingAddress: "" }).success).toBe(false);
  });
});
