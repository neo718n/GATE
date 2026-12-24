import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, or } from "drizzle-orm";
import { requireRole } from "@/lib/authz";
import { db } from "@/lib/db";
import { repPayments, representatives } from "@/lib/db/schema";
import { getCurrentEdition } from "@/lib/editions";
import { loadGroup, payables } from "@/lib/reps/payments";
import { REP_PRICE_CENTS, freeTeacherIds, money, overpaidTeachers, repPrices } from "@/lib/reps/pricing";
import { ConfirmTransferForm, RepresentativePricesForm } from "../client";

const th = "px-5 py-3";
const td = "px-5 py-3 align-top";

export default async function RepresentativePage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(["super_admin", "admin"]);
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const rep = await db.query.representatives.findFirst({ where: eq(representatives.id, id) });
  if (!rep) notFound();

  const edition = getCurrentEdition();
  const [group, all] = await Promise.all([
    loadGroup(id, edition.slug),
    db.query.repPayments.findMany({
      where: and(eq(repPayments.representativeId, id), or(eq(repPayments.status, "paid"), eq(repPayments.method, "bank"))),
      orderBy: [desc(repPayments.paidAt), desc(repPayments.createdAt)],
      with: { items: { columns: { id: true, amountCents: true } } },
    }),
  ]);
  const payments = all.filter((p) => p.status === "paid");
  // Cancelled invoices stay here in case the money arrives after all.
  const transfers = all.filter((p) => p.status !== "paid");
  const cardFee = (p: (typeof all)[number]) => p.amountCents - p.items.reduce((n, i) => n + i.amountCents, 0);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Hong_Kong" });
  const { students, teachers } = payables(group);
  const paidStudents = students.filter((s) => s.paid).length;
  const free = freeTeacherIds(teachers, paidStudents);
  const overpaid = overpaidTeachers(teachers, paidStudents);

  const rows = [
    ...group.students.flatMap((s) => [
      { key: `s${s.id}`, name: `${s.firstName} ${s.lastName}`, role: "Student", detail: `${s.reference} · ${s.subject}, grade ${s.grade}`, paid: s.status === "paid", free: false },
      ...s.parents.map((p) => ({ key: `p${p.id}`, name: `${p.firstName} ${p.lastName}`, role: "Accompanying parent", detail: `With ${s.firstName} ${s.lastName} · ${p.phone}`, paid: !!p.paidAt, free: false })),
    ]),
    ...group.teachers.map((t) => ({ key: `t${t.id}`, name: `${t.firstName} ${t.lastName}`, role: "Teacher", detail: `${t.school}, ${t.country} · ${t.phone}`, paid: !!t.paidAt, free: free.has(t.id) })),
  ];

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <Link href="/admin/representatives" className="w-fit text-xs font-semibold text-foreground/60 hover:text-foreground">
          All representatives
        </Link>
        <h1 className="font-serif text-4xl font-light text-foreground">{rep.name}</h1>
        <p className="text-sm text-foreground/60">{[rep.email, rep.phone, rep.country, rep.organization].filter(Boolean).join(" · ")}</p>
        <p className="text-sm text-foreground/60">
          {edition.name}: {paidStudents} of {students.length} students paid
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-2xl font-light text-foreground">Prices for this representative</h2>
        <RepresentativePricesForm
          id={rep.id}
          fields={[
            { key: "student", label: "Student", standard: REP_PRICE_CENTS.student, agreed: rep.studentPriceCents },
            { key: "parent", label: "Accompanying parent", standard: REP_PRICE_CENTS.parent, agreed: rep.parentPriceCents },
            { key: "teacher", label: "Teacher", standard: REP_PRICE_CENTS.teacher, agreed: rep.teacherPriceCents },
          ]}
        />
      </section>

      {overpaid > 0 && (
        <p className="rounded-2xl border border-destructive/40 px-5 py-4 text-sm text-foreground">
          {overpaid} teacher{overpaid > 1 ? "s were" : " was"} paid for before the group earned a free place. Refund due:{" "}
          <strong>{money(overpaid * repPrices(rep).teacher)}</strong>.
        </p>
      )}

      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-border bg-muted/40 text-left text-[10px] uppercase tracking-[0.2em] text-foreground/55">
            <tr>
              <th className={th}>Name</th>
              <th className={th}>Role</th>
              <th className={th}>Details</th>
              <th className={th}>Payment</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-b border-border last:border-0">
                <td className={`${td} font-semibold text-foreground`}>{r.name}</td>
                <td className={`${td} text-foreground/70`}>{r.role}</td>
                <td className={`${td} text-foreground/70`}>{r.detail}</td>
                <td className={`${td} font-semibold ${r.paid ? "text-green-700" : "text-foreground/70"}`}>{r.paid ? "Paid" : r.free ? "Free place" : "Not paid"}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-5 py-12 text-center text-foreground/50">No one registered for this program yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {transfers.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-serif text-2xl font-light text-foreground">Bank transfers not received yet</h2>
          <ul className="divide-y divide-border rounded-2xl border border-border bg-card text-sm">
            {transfers.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
                <span className="font-semibold text-foreground">{money(p.amountCents)}</span>
                <span className="font-mono text-xs text-foreground/70">{p.invoiceNumber}</span>
                <span className="text-foreground/60">
                  {p.items.length} {p.items.length === 1 ? "person" : "people"} · issued {p.createdAt.toLocaleDateString("en-GB")}
                </span>
                {p.status === "pending" ? (
                  <a href={`/admin/representatives/invoices/${p.id}`} className="text-xs font-semibold underline underline-offset-4">Invoice (PDF)</a>
                ) : (
                  <span className="text-xs font-semibold text-foreground/60">Cancelled by the representative</span>
                )}
                <ConfirmTransferForm id={p.id} amount={money(p.amountCents)} today={today} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {payments.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-serif text-2xl font-light text-foreground">Payments</h2>
          <ul className="divide-y divide-border rounded-2xl border border-border bg-card text-sm">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-4">
                <span className="font-semibold text-foreground">{money(p.amountCents)}</span>
                {cardFee(p) > 0 && <span className="text-xs text-foreground/60">incl. {money(cardFee(p))} card fee</span>}
                <span className="text-foreground/70">
                  {p.payer === "family" ? "Family" : "Representative"} · {p.items.length} {p.items.length === 1 ? "person" : "people"}
                </span>
                <span className="text-foreground/60">{p.paidAt?.toLocaleDateString("en-GB")}</span>
                <span className="font-mono text-xs text-foreground/60">{p.method === "bank" ? `Bank: ${p.bankReference}` : p.stripePaymentIntentId}</span>
                {p.invoiceNumber && <a href={`/admin/representatives/invoices/${p.id}`} className="text-xs font-semibold underline underline-offset-4">{p.invoiceNumber}</a>}
                {p.needsReview && <span className="text-xs font-semibold text-destructive">Someone here was already paid for: refund the difference</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
