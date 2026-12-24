import type { Metadata } from "next";
import { and, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { CheckCircle2, Link2Off } from "lucide-react";
import { db } from "@/lib/db";
import { accompanyingParents, applications, repPaymentItems, repPayments } from "@/lib/db/schema";
import { getEdition, isPast } from "@/lib/editions";
import { localizeEdition, subjectLabel } from "@/lib/editions-ru";
import { getLocale } from "@/lib/i18n/server";
import { hasAccess } from "@/lib/reps/auth";
import { reconcilePending } from "@/lib/reps/payments";
import { addCardFee, cardFeeLabel } from "@/lib/reps/card-fee";
import { cardRate } from "@/lib/reps/card-rate";
import { money, repPrices } from "@/lib/reps/pricing";
import { PayButton } from "./pay-button";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLocale()) === "ru" ? "Оплата участия" : "Program payment", robots: { index: false }, referrer: "no-referrer" };
}

const T = {
  en: {
    inactive: "This payment link is no longer active",
    inactiveLead: "Please ask your representative for a new one.",
    title: "Program payment",
    paidTitle: "Payment complete",
    paidLead: (n: string) => `Thank you. ${n}'s place is paid for.`,
    checking: "If you have just paid, the confirmation can take a few seconds. Refresh this page before paying again.",
    via: (p: string) => `Registered by ${p}`,
    student: "Student",
    parent: "Accompanying parent",
    grade: (g: number) => `Grade ${g}`,
    total: "Total",
    paid: "Paid",
    secure: "Secure card payment by Stripe.",
    number: "Application number",
    invoice: "Download invoice (PDF)",
  },
  ru: {
    inactive: "Эта ссылка на оплату больше не действует",
    inactiveLead: "Попросите у вашего представителя новую.",
    title: "Оплата участия",
    paidTitle: "Оплата прошла",
    paidLead: (n: string) => `Спасибо! Участие оплачено: ${n}.`,
    checking: "Если вы только что оплатили, подтверждение может занять несколько секунд. Обновите страницу, прежде чем платить снова.",
    via: (p: string) => `Регистрация через ${p}`,
    student: "Ученик",
    parent: "Сопровождающий родитель",
    grade: (g: number) => `${g} класс`,
    total: "Итого",
    paid: "Оплачено",
    secure: "Безопасная оплата картой через Stripe.",
    number: "Номер заявки",
    invoice: "Скачать счёт (PDF)",
  },
};

const load = (token: string) =>
  db.query.applications.findFirst({
    where: eq(applications.payToken, token),
    with: { representative: true, parents: { where: isNull(accompanyingParents.cancelledAt) } },
  });

async function familyInvoices(studentId: number) {
  const items = await db.query.repPaymentItems.findMany({
    where: or(
      eq(repPaymentItems.applicationId, studentId),
      inArray(
        repPaymentItems.parentId,
        db.select({ id: accompanyingParents.id }).from(accompanyingParents).where(eq(accompanyingParents.applicationId, studentId)),
      ),
    ),
    columns: { paymentId: true },
  });
  if (!items.length) return [];
  return db.query.repPayments.findMany({
    where: and(
      inArray(repPayments.id, items.map((i) => i.paymentId)),
      eq(repPayments.payer, "family"),
      eq(repPayments.status, "paid"),
      isNotNull(repPayments.invoiceNumber),
    ),
    columns: { id: true, invoiceNumber: true },
  });
}

export default async function FamilyPaymentPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ done?: string }>;
}) {
  const { token } = await params;
  const { done } = await searchParams;
  const locale = await getLocale();
  const t = T[locale];

  let student = await load(token);
  if (done && student) {
    await reconcilePending(
      inArray(
        repPayments.id,
        db.select({ id: repPaymentItems.paymentId }).from(repPaymentItems).where(eq(repPaymentItems.applicationId, student.id)),
      ),
    );
    student = await load(token);
  }

  // Only what the family paid itself. A payment by the representative stays between them and G.A.T.E.
  const invoices = student ? await familyInvoices(student.id) : [];

  const base = student ? getEdition(student.editionSlug) : undefined;
  const prices = repPrices(student?.representative ?? {});
  const lines = student
    ? [
        {
          key: "student",
          name: `${student.firstName} ${student.lastName}`,
          detail: `${t.student} · ${subjectLabel(student.subject, locale)} · ${t.grade(student.grade)}`,
          paid: student.status === "paid",
          price: prices.student,
        },
        ...student.parents.map((p) => ({
          key: `parent-${p.id}`,
          name: `${p.firstName} ${p.lastName}`,
          detail: t.parent,
          paid: !!p.paidAt,
          price: prices.parent,
        })),
      ]
    : [];
  const due = lines.filter((l) => !l.paid).reduce((sum, l) => sum + l.price, 0);
  const card = due > 0 ? addCardFee(due, await cardRate()) : { feeCents: 0, totalCents: 0 };
  const open =
    !!student?.representative &&
    student.status !== "cancelled" &&
    !!base &&
    (due === 0 || (hasAccess(student.representative) && !isPast(base)));

  if (!student || !open) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-5 py-24 text-center">
        <Link2Off className="h-8 w-8 text-ink-3" />
        <h1 className="font-serif text-4xl font-medium text-ink">{t.inactive}</h1>
        <p className="text-ink-2">{t.inactiveLead}</p>
      </div>
    );
  }

  const edition = localizeEdition(base!, locale);
  const rep = student.representative!;
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-8 px-5 py-16 md:py-24">
      <div className="flex flex-col gap-3">
        {due === 0 && <CheckCircle2 className="h-10 w-10 text-gate-gold" />}
        <h1 className="font-serif text-4xl font-medium leading-tight text-ink md:text-5xl">{due === 0 ? t.paidTitle : t.title}</h1>
        <p className="text-[15px] leading-relaxed text-ink-2">
          {due === 0 ? t.paidLead(student.firstName) : `${edition.name} · ${edition.city} · ${edition.dateLabel}`}
        </p>
        <p className="text-[13px] text-ink-3">
          {t.via(rep.organization ?? rep.name)} · {t.number} {student.reference}
        </p>
      </div>

      <div className="rounded-[2rem] border border-line bg-white p-6 md:p-8">
        <ul className="divide-y divide-line">
          {lines.map((l) => (
            <li key={l.key} className="flex items-center justify-between gap-4 py-4 first:pt-0">
              <span className="flex min-w-0 flex-col">
                <span className="text-[15px] font-semibold text-ink">{l.name}</span>
                <span className="text-[13px] text-ink-3">{l.detail}</span>
              </span>
              <span className="text-[15px] font-semibold tabular-nums text-ink">{l.paid ? t.paid : money(l.price)}</span>
            </li>
          ))}
          {due > 0 && (
            <li className="flex items-center justify-between gap-4 py-4">
              <span className="text-[15px] text-ink-2">{cardFeeLabel(card.feeCents, card.totalCents, locale)}</span>
              <span className="text-[15px] font-semibold tabular-nums text-ink">{money(card.feeCents)}</span>
            </li>
          )}
        </ul>
        {due > 0 && (
          <div className="mt-2 flex items-end justify-between border-t border-ink/15 pt-5">
            <span className="text-[14px] text-ink-2">{t.total}</span>
            <span className="font-serif text-4xl font-medium tabular-nums text-ink">{money(card.totalCents)}</span>
          </div>
        )}
      </div>

      {invoices.map((i) => (
        <a key={i.id} href={`/pay/${token}/invoice/${i.id}`} className="w-fit text-[14px] font-semibold text-ink underline underline-offset-4 hover:text-gate-gold">
          {t.invoice} · {i.invoiceNumber}
        </a>
      ))}

      {due > 0 && (
        <div className="flex flex-col gap-3">
          {done && <p role="status" className="rounded-2xl bg-gate-gold/15 px-4 py-3 text-[13px] text-ink">{t.checking}</p>}
          <PayButton token={token} amount={money(card.totalCents)} />
          <p className="text-center text-[12px] text-ink-3">{t.secure}</p>
        </div>
      )}
    </div>
  );
}
