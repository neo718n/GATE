// Prices for people registered by a country representative, and the
// free-teacher rule. Pure functions, shared by the portal, the payment link
// and the checkout code so every screen shows the amount that is charged.

export const REP_PRICE_CENTS = {
  student: 90_000,
  parent: 85_000,
  teacher: 90_000,
} as const;

export type PersonKind = keyof typeof REP_PRICE_CENTS;

/** One teacher comes free with every 10 paid students. */
export const STUDENTS_PER_FREE_TEACHER = 10;

export const freeTeacherPlaces = (paidStudents: number) => Math.floor(paidStudents / STUDENTS_PER_FREE_TEACHER);

/** "$900", or "$956.75" when there are cents. */
export const money = (cents: number) =>
  `$${(cents / 100).toLocaleString("en-US", cents % 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : undefined)}`;

type Payable = { id: number; paid: boolean };

/**
 * Teachers whose place is free once `paidStudents` students are paid. Free
 * places go to unpaid teachers in the order they were added; a teacher who was
 * already paid for never uses one up.
 */
export function freeTeacherIds(teachers: Payable[], paidStudents: number): Set<number> {
  return new Set(
    teachers
      .filter((t) => !t.paid)
      .slice(0, freeTeacherPlaces(paidStudents))
      .map((t) => t.id),
  );
}

/** Teachers paid for although the group now has enough students for a free place. */
export function overpaidTeachers(teachers: Payable[], paidStudents: number): number {
  const unpaid = teachers.filter((t) => !t.paid).length;
  return Math.min(teachers.length - unpaid, Math.max(0, freeTeacherPlaces(paidStudents) - unpaid));
}

export type Selection = { students: number[]; parents: number[]; teachers: number[] };
export type QuoteItem = { kind: PersonKind; id: number; amountCents: number };
export type Quote = { items: QuoteItem[]; freeTeachers: number[]; totalCents: number };

/**
 * What a selection costs right now. People who are already paid, or not in the
 * group at all, are ignored. Students paid in this same checkout count towards
 * free teachers. `teachers` must be in the order they were added.
 */
export function quote(group: { students: Payable[]; parents: Payable[]; teachers: Payable[] }, selection: Selection): Quote {
  const pick = (people: Payable[], ids: number[]) => {
    const wanted = new Set(ids);
    return people.filter((p) => !p.paid && wanted.has(p.id));
  };
  const students = pick(group.students, selection.students);
  const parents = pick(group.parents, selection.parents);
  const teachers = pick(group.teachers, selection.teachers);

  const paidStudents = group.students.filter((s) => s.paid).length + students.length;
  const free = freeTeacherIds(group.teachers, paidStudents);

  const item = (kind: PersonKind) => (p: Payable): QuoteItem => ({ kind, id: p.id, amountCents: REP_PRICE_CENTS[kind] });
  const items = [
    ...students.map(item("student")),
    ...parents.map(item("parent")),
    ...teachers.filter((t) => !free.has(t.id)).map(item("teacher")),
  ];
  return {
    items,
    freeTeachers: teachers.filter((t) => free.has(t.id)).map((t) => t.id),
    totalCents: items.reduce((sum, i) => sum + i.amountCents, 0),
  };
}
