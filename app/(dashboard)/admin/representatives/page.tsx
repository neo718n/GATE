import Link from "next/link";
import { and, desc, eq, sql } from "drizzle-orm";
import { requireRole } from "@/lib/authz";
import { db } from "@/lib/db";
import { applications, repPaymentItems, repPayments, representatives, type Representative } from "@/lib/db/schema";
import { PARTNERS_URL } from "@/lib/portal-urls";
import { money } from "@/lib/reps/pricing";
import { AddRepresentativeForm, RepresentativeToggle, ReviewButtons } from "./client";

function Requests({ title, reps, rejected }: { title: string; reps: Representative[]; rejected?: boolean }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-serif text-2xl font-light text-foreground">
        {title} ({reps.length})
      </h2>
      <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
        {reps.map((r) => (
          <li key={r.id} className="grid items-center gap-x-6 gap-y-3 px-5 py-4 text-sm md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_6rem_11rem]">
            <div className="min-w-0">
              <div className="font-semibold text-foreground">{r.name}</div>
              <div className="text-xs text-foreground/60">{[r.email, r.phone].filter(Boolean).join(" · ")}</div>
            </div>
            <div className="text-foreground/70">{[r.country, r.organization].filter(Boolean).join(" · ") || "—"}</div>
            <div className="text-xs text-foreground/60">{r.createdAt.toLocaleDateString("en-GB")}</div>
            <ReviewButtons id={r.id} name={r.name} rejected={rejected} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function RepresentativesPage() {
  await requireRole(["super_admin", "admin"]);
  const [all, counts, sums, transfers] = await Promise.all([
    db.query.representatives.findMany({ orderBy: desc(representatives.createdAt) }),
    db
      .select({ repId: applications.representativeId, n: sql<number>`count(*)::int` })
      .from(applications)
      .where(sql`${applications.status} <> 'cancelled' and ${applications.representativeId} is not null`)
      .groupBy(applications.representativeId),
    db
      .select({
        repId: repPayments.representativeId,
        // Program fees only, without the card fee that goes to Stripe.
        cents: sql<number>`sum(${repPaymentItems.amountCents})::int`,
        review: sql<boolean>`bool_or(${repPayments.needsReview})`,
      })
      .from(repPayments)
      .innerJoin(repPaymentItems, eq(repPaymentItems.paymentId, repPayments.id))
      .where(eq(repPayments.status, "paid"))
      .groupBy(repPayments.representativeId),
    db
      .select({ repId: repPayments.representativeId, cents: sql<number>`sum(${repPayments.amountCents})::int` })
      .from(repPayments)
      .where(and(eq(repPayments.status, "pending"), eq(repPayments.method, "bank")))
      .groupBy(repPayments.representativeId),
  ]);
  const countOf = (id: number) => counts.find((c) => c.repId === id)?.n ?? 0;
  const awaiting = (id: number) => transfers.find((c) => c.repId === id)?.cents;
  const sumOf = (id: number) => sums.find((c) => c.repId === id);
  const pending = all.filter((r) => r.status === "pending");
  const rejected = all.filter((r) => r.status === "rejected");
  const reps = all.filter((r) => r.status === "approved");

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-gate-gold">Partners</span>
        <h1 className="font-serif text-4xl font-light text-foreground">Country representatives</h1>
        <p className="max-w-2xl text-sm text-foreground/60">
          Representatives register at <span className="font-mono">{PARTNERS_URL.replace(/^https?:\/\//, "")}/register</span> and can
          sign in only after you accept them. Disabling one signs them out and closes their registration and payment links.
        </p>
      </div>

      {pending.length > 0 && <Requests title="Waiting for approval" reps={pending} />}

      <section className="flex flex-col gap-3">
        <h2 className="font-serif text-2xl font-light text-foreground">Add one yourself</h2>
        <AddRepresentativeForm />
      </section>

      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b border-border bg-muted/40 text-left text-[10px] uppercase tracking-[0.2em] text-foreground/55">
            <tr>
              <th className="px-5 py-3">Representative</th>
              <th className="px-5 py-3">Country · Organization</th>
              <th className="px-5 py-3">Students</th>
              <th className="px-5 py-3">Paid</th>
              <th className="px-5 py-3">Last sign-in</th>
              <th className="px-5 py-3">Access</th>
            </tr>
          </thead>
          <tbody>
            {reps.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0">
                <td className="px-5 py-4">
                  <Link href={`/admin/representatives/${r.id}`} className="font-semibold text-foreground underline-offset-4 hover:underline">
                    {r.name}
                  </Link>
                  <div className="text-xs text-foreground/55">{r.email}</div>
                </td>
                <td className="px-5 py-4 text-foreground/70">{[r.country, r.organization].filter(Boolean).join(" · ") || "—"}</td>
                <td className="px-5 py-4 font-semibold text-foreground">{countOf(r.id)}</td>
                <td className="px-5 py-4 text-foreground">
                  {money(sumOf(r.id)?.cents ?? 0)}
                  {awaiting(r.id) && <div className="text-xs font-semibold text-foreground/60">Transfer awaited: {money(awaiting(r.id)!)}</div>}
                  {sumOf(r.id)?.review && <div className="text-xs font-semibold text-destructive">Refund needed</div>}
                </td>
                <td className="px-5 py-4 text-foreground/60">{r.lastLoginAt ? r.lastLoginAt.toLocaleDateString("en-GB") : "Never"}</td>
                <td className="px-5 py-4">
                  <RepresentativeToggle id={r.id} active={r.active} />
                </td>
              </tr>
            ))}
            {reps.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-foreground/50">
                  No approved representatives yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {rejected.length > 0 && <Requests title="Rejected" reps={rejected} rejected />}
    </div>
  );
}
