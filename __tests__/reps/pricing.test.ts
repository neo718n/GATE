import { describe, expect, it } from "vitest";
import { REP_PRICE_CENTS, freeTeacherIds, overpaidTeachers, quote, repPrices } from "@/lib/reps/pricing";

const people = (n: number, paid = 0, from = 1) => Array.from({ length: n }, (_, i) => ({ id: from + i, paid: i < paid }));
const ids = (p: { id: number }[]) => p.map((x) => x.id);

describe("representative prices", () => {
  it("charges $900 per student, $850 per accompanying parent, $900 per teacher", () => {
    const q = quote({ students: people(1), parents: people(2), teachers: people(1) }, { students: [1], parents: [1, 2], teachers: [1] });
    expect(q.items.map((i) => i.amountCents)).toEqual([90_000, 85_000, 85_000, 90_000]);
    expect(q.totalCents).toBe(350_000);
  });

  it("ignores people already paid for and ids outside the group", () => {
    const q = quote({ students: people(2, 1), parents: [], teachers: [] }, { students: [1, 2, 2, 99], parents: [5], teachers: [7] });
    expect(q.items).toEqual([{ kind: "student", id: 2, amountCents: 90_000 }]);
  });
});

describe("free teachers", () => {
  it("gives one free place for every full 10 paid students", () => {
    const teachers = people(3);
    expect([...freeTeacherIds(teachers, 9)]).toEqual([]);
    expect([...freeTeacherIds(teachers, 10)]).toEqual([1]);
    expect([...freeTeacherIds(teachers, 19)]).toEqual([1]);
    expect([...freeTeacherIds(teachers, 20)]).toEqual([1, 2]);
  });

  it("counts students paid in the same checkout", () => {
    const group = { students: people(10, 4), parents: [], teachers: people(2) };
    const q = quote(group, { students: ids(group.students), parents: [], teachers: [1, 2] });
    expect(q.freeTeachers).toEqual([1]);
    expect(q.totalCents).toBe(6 * 90_000 + 90_000);
  });

  it("does not count registered students who have not paid", () => {
    const q = quote({ students: people(10), parents: [], teachers: people(1) }, { students: [], parents: [], teachers: [1] });
    expect(q.totalCents).toBe(90_000);
  });

  it("gives the free place to an unpaid teacher, and reports an overpaid one", () => {
    expect([...freeTeacherIds(people(2, 1), 10)]).toEqual([2]);
    expect(overpaidTeachers(people(2, 1), 10)).toBe(0);
    expect(overpaidTeachers(people(1, 1), 10)).toBe(1);
    expect(overpaidTeachers(people(1, 1), 9)).toBe(0);
  });
});

describe("prices agreed with one representative", () => {
  it("falls back to the standard price for every empty override", () => {
    expect(repPrices({})).toEqual(REP_PRICE_CENTS);
    expect(repPrices({ studentPriceCents: null, parentPriceCents: null, teacherPriceCents: 85_000 })).toEqual({
      student: 90_000,
      parent: 85_000,
      teacher: 85_000,
    });
  });

  it("charges the agreed teacher price and keeps the free place per 10 students", () => {
    const people = (n: number, paid = false) => Array.from({ length: n }, (_, i) => ({ id: i + 1, paid }));
    const group = { students: people(10, true), parents: [], teachers: people(3) };
    const q = quote(group, { students: [], parents: [], teachers: [1, 2, 3] }, repPrices({ teacherPriceCents: 85_000 }));
    expect(q.freeTeachers).toEqual([1]);
    expect(q.items.map((i) => i.amountCents)).toEqual([85_000, 85_000]);
    expect(q.totalCents).toBe(170_000);
  });
});
