import { randomInt } from "crypto";
import type { Application } from "@/lib/db/schema";
import type { Edition } from "@/lib/editions";
import type { Quote } from "./pricing";

// What an EdSquare invoice says. The content is frozen when a payment is
// started, so later edits to names or addresses never change an issued invoice.
// It only ever holds G.A.T.E.'s own prices: whatever a representative charges
// families on top is not known to the system.

export type BillTo = { name: string; lines: string[] };
export type InvoiceItem = { description: string; detail?: string; amountCents: number };
export type BankDetails = { dueOn: string; details: [string, string][] };

/** Stored with the payment. */
export type InvoiceContent = {
  billTo: BillTo;
  programme: string;
  items: InvoiceItem[];
  /** Bank transfers only. */
  bank?: BankDetails;
  /** Teachers listed as complimentary, so the portal can show them as covered. */
  freeTeachers: number[];
};

/** Everything the PDF needs. */
export type InvoiceData = Omit<InvoiceContent, "freeTeachers"> & {
  number: string;
  issuedOn: string;
  /** Set once the money has arrived. */
  payment?: { paidOn: string; method: string; reference: string };
  sample?: boolean;
};

/** Random, so a number doesn't reveal how many invoices exist. The database keeps it unique. */
export const invoiceNumber = () => `EDS-INV-${randomInt(10_000_000, 100_000_000)}`;

/** "17 December 2026", in Hong Kong time. */
export const invoiceDate = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Hong_Kong" });

type Named = { id: number; firstName: string; lastName: string };
type People = { students: (Named & { reference: string; parents: Named[] })[]; teachers: Named[] };

const fullName = (p: Pick<Named, "firstName" | "lastName">) => `${p.firstName} ${p.lastName}`;

export const studentItem = (s: Pick<Named, "firstName" | "lastName"> & { reference: string }, amountCents: number): InvoiceItem => ({
  description: `Programme fee, student: ${fullName(s)}`,
  detail: `Application No. ${s.reference}`,
  amountCents,
});

/** For a family paying by itself, with or without a representative. */
export const familyBillTo = (
  s: Pick<Application, "firstName" | "lastName" | "guardianName" | "city" | "country" | "email">,
): BillTo => ({ name: s.guardianName, lines: [`Parent or guardian of ${fullName(s)}`, `${s.city}, ${s.country}`, s.email] });

export function invoiceItems(group: People, q: Quote): InvoiceItem[] {
  const paid = q.items.map(({ kind, id, amountCents }): InvoiceItem => {
    if (kind === "student") {
      return studentItem(group.students.find((x) => x.id === id)!, amountCents);
    }
    if (kind === "parent") {
      const s = group.students.find((x) => x.parents.some((p) => p.id === id))!;
      const parent = s.parents.find((p) => p.id === id)!;
      return { description: `Programme fee, accompanying parent: ${fullName(parent)}`, detail: `travelling with ${fullName(s)}`, amountCents };
    }
    return { description: `Programme fee, teacher: ${fullName(group.teachers.find((t) => t.id === id)!)}`, amountCents };
  });
  const free = q.freeTeachers.map((id) => ({
    description: `Programme fee, teacher: ${fullName(group.teachers.find((t) => t.id === id)!)}`,
    detail: "complimentary place",
    amountCents: 0,
  }));
  return [...paid, ...free];
}

export const invoiceProgramme = (e: Pick<Edition, "name" | "host" | "country" | "dateLabel">) =>
  `${e.name.replace(/^GATE\b/, "G.A.T.E.")}, ${e.host}, ${e.country}, ${e.dateLabel.replace(/\s*–\s*/, " to ")}`;

/** "Bank: HSBC | SWIFT / BIC: HSBC…" → rows. The account lives in the environment, never in the code. */
export const parseBankDetails = (raw: string | undefined): [string, string][] =>
  (raw ?? "").split("|").flatMap((part): [string, string][] => {
    const at = part.indexOf(":");
    const [label, value] = [part.slice(0, at).trim(), part.slice(at + 1).trim()];
    return at > 0 && label && value ? [[label, value]] : [];
  });

/** Bank details for a new invoice, or undefined when transfers aren't offered (any more). */
export function bankTransfer(edition: Pick<Edition, "paymentDueDate">, now = new Date()): BankDetails | undefined {
  const details = parseBankDetails(process.env.EDSQUARE_BANK_DETAILS);
  if (!details.length || !edition.paymentDueDate) return undefined;
  const today = now.toLocaleDateString("en-CA", { timeZone: "Asia/Hong_Kong" });
  if (today > edition.paymentDueDate) return undefined;
  return { dueOn: invoiceDate(new Date(`${edition.paymentDueDate}T00:00:00Z`)), details };
}
