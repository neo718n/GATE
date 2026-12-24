import { and, desc, eq, or } from "drizzle-orm";
import { PaymentsBoard, type BoardRow } from "@/components/rep/payments-board";
import { BillingForm } from "@/components/rep/billing-form";
import { CancelInvoiceButton } from "@/components/rep/cancel-invoice-button";
import { PageTitle } from "@/components/rep/rep-shell";
import { db } from "@/lib/db";
import { repPayments } from "@/lib/db/schema";
import { getCurrentEdition } from "@/lib/editions";
import { localizeEdition, subjectLabel } from "@/lib/editions-ru";
import { localizePath } from "@/lib/i18n/config";
import { getLocale } from "@/lib/i18n/server";
import { requireRep } from "@/lib/reps/auth";
import { cardRate } from "@/lib/reps/card-rate";
import { bankTransfer } from "@/lib/reps/invoice";
import { loadGroup, reconcilePending } from "@/lib/reps/payments";
import { STUDENTS_PER_FREE_TEACHER, money, repPrices, type Prices } from "@/lib/reps/pricing";

const T = {
  en: {
    title: "Payments",
    prices: (p: Prices) => `Student ${money(p.student)} · Accompanying parent ${money(p.parent)} · Teacher ${money(p.teacher)}. One teacher is free for every ${STUDENTS_PER_FREE_TEACHER} paid students.`,
    grade: (g: number) => `Grade ${g}`,
    with: (n: string) => `with ${n}`,
    history: "Completed payments",
    you: "Paid by you",
    family: "Paid by the family",
    people: (n: number) => `${n} ${n === 1 ? "person" : "people"}`,
    open: "Waiting for your bank transfer",
    openLead: "Quote the invoice number in your transfer. We mark it as paid when the money reaches our account.",
    due: (d: string) => `Due ${d}`,
    invoice: "Invoice (PDF)",
    dateLocale: "en-GB",
  },
  ru: {
    title: "Оплата",
    prices: (p: Prices) => `Ученик ${money(p.student)} · Сопровождающий родитель ${money(p.parent)} · Учитель ${money(p.teacher)}. На каждые ${STUDENTS_PER_FREE_TEACHER} оплаченных учеников — один учитель бесплатно.`,
    grade: (g: number) => `${g} класс`,
    with: (n: string) => `с учеником ${n}`,
    history: "Завершённые платежи",
    you: "Оплатили вы",
    family: "Оплатила семья",
    people: (n: number) => `Человек: ${n}`,
    open: "Ждём ваш банковский перевод",
    openLead: "Укажите в переводе номер счёта. Мы отметим оплату, когда деньги поступят на наш счёт.",
    due: (d: string) => `Оплатить до ${d}`,
    invoice: "Счёт (PDF)",
    dateLocale: "ru-RU",
  },
};

export default async function RepPaymentsPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const rep = await requireRep();
  const locale = await getLocale();
  const t = T[locale];
  const edition = getCurrentEdition();
  const prices = repPrices(rep);
  if ((await searchParams).done) await reconcilePending(eq(repPayments.representativeId, rep.id));

  const [group, payments, rate] = await Promise.all([
    loadGroup(rep.id, edition.slug),
    db.query.repPayments.findMany({
      where: and(
        eq(repPayments.representativeId, rep.id),
        or(eq(repPayments.status, "paid"), and(eq(repPayments.status, "pending"), eq(repPayments.method, "bank"))),
      ),
      orderBy: [desc(repPayments.paidAt), desc(repPayments.createdAt)],
      with: { items: true },
    }),
    cardRate(),
  ]);

  const history = payments.filter((p) => p.status === "paid");
  const open = payments.filter((p) => p.status === "pending");
  const invoicedItems = open.flatMap((p) => p.items);
  const invoiced = {
    student: new Set(invoicedItems.map((i) => i.applicationId)),
    parent: new Set(invoicedItems.map((i) => i.parentId)),
    teacher: new Set([...invoicedItems.map((i) => i.teacherId), ...open.flatMap((p) => p.invoice?.freeTeachers ?? [])]),
  };
  const date = (d: Date) => d.toLocaleDateString(t.dateLocale, { day: "numeric", month: "short", year: "numeric" });
  const pdf = (id: string) => localizePath(`/payments/${id}/invoice`, locale);
  const linkClass = "font-semibold text-ink underline underline-offset-4 hover:text-gate-gold";

  const rows: BoardRow[] = [
    ...group.students.flatMap((s): BoardRow[] => [
      {
        kind: "student",
        id: s.id,
        name: `${s.firstName} ${s.lastName}`,
        detail: `${subjectLabel(s.subject, locale)} · ${t.grade(s.grade)}`,
        paid: s.status === "paid",
        invoiced: invoiced.student.has(s.id),
      },
      ...s.parents.map((p): BoardRow => ({
        kind: "parent",
        id: p.id,
        name: `${p.firstName} ${p.lastName}`,
        detail: t.with(`${s.firstName} ${s.lastName}`),
        paid: !!p.paidAt,
        invoiced: invoiced.parent.has(p.id),
      })),
    ]),
    ...group.teachers.map((x): BoardRow => ({
      kind: "teacher",
      id: x.id,
      name: `${x.firstName} ${x.lastName}`,
      detail: x.school,
      paid: !!x.paidAt,
      invoiced: invoiced.teacher.has(x.id),
    })),
  ];

  return (
    <>
      <PageTitle eyebrow={localizeEdition(edition, locale).name} title={t.title} />
      <p className="mb-6 max-w-3xl text-[14px] text-ink-2">{t.prices(prices)}</p>
      <div className="flex flex-col gap-6">
        <BillingForm
          initial={{ billingName: rep.billingName ?? "", billingAddress: rep.billingAddress ?? "", billingRegNo: rep.billingRegNo ?? "" }}
          suggestedName={rep.organization ?? rep.name}
        />
        {open.length > 0 && (
          <section className="rounded-[1.5rem] border border-gate-gold/50 bg-white">
            <div className="flex flex-col gap-1 px-5 pt-5">
              <h2 className="font-serif text-2xl font-medium text-ink">{t.open}</h2>
              <p className="text-[13px] text-ink-2">{t.openLead}</p>
            </div>
            <ul className="divide-y divide-line">
              {open.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 text-[13px]">
                  <span className="font-semibold tabular-nums text-ink">{p.invoiceNumber}</span>
                  <span className="text-ink-3">{t.people(p.items.length)}</span>
                  {edition.paymentDueDate && <span className="text-ink-3">{t.due(date(new Date(edition.paymentDueDate)))}</span>}
                  <span className="font-semibold tabular-nums text-ink">{money(p.amountCents)}</span>
                  <a href={pdf(p.id)} className={`${linkClass} sm:ml-auto`}>{t.invoice}</a>
                  <CancelInvoiceButton id={p.id} />
                </li>
              ))}
            </ul>
          </section>
        )}
        <PaymentsBoard rows={rows} prices={prices} canTransfer={!!bankTransfer(edition)} rate={rate} canPay={!!rep.billingName && !!rep.billingAddress} />
      </div>
      {history.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 font-serif text-2xl font-medium text-ink">{t.history}</h2>
          <ul className="divide-y divide-line overflow-hidden rounded-[1.5rem] border border-line bg-white">
            {history.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-4 text-[13px]">
                <span className="font-semibold text-ink">{p.payer === "family" ? t.family : t.you}</span>
                <span className="text-ink-3">{t.people(p.items.length)}</span>
                <span className="text-ink-3">{p.paidAt && date(p.paidAt)}</span>
                <span className="font-semibold tabular-nums text-ink">{money(p.amountCents)}</span>
                {p.invoiceNumber && <a href={pdf(p.id)} className={linkClass}>{t.invoice}</a>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
