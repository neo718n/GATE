import { and, desc, eq } from "drizzle-orm";
import { PaymentsBoard, type BoardRow } from "@/components/rep/payments-board";
import { PageTitle } from "@/components/rep/rep-shell";
import { db } from "@/lib/db";
import { repPayments } from "@/lib/db/schema";
import { getCurrentEdition } from "@/lib/editions";
import { localizeEdition, subjectLabel } from "@/lib/editions-ru";
import { getLocale } from "@/lib/i18n/server";
import { requireRep } from "@/lib/reps/auth";
import { loadGroup, reconcilePending } from "@/lib/reps/payments";
import { REP_PRICE_CENTS, STUDENTS_PER_FREE_TEACHER, money } from "@/lib/reps/pricing";

const T = {
  en: {
    title: "Payments",
    prices: `Student ${money(REP_PRICE_CENTS.student)} · Accompanying parent ${money(REP_PRICE_CENTS.parent)} · Teacher ${money(REP_PRICE_CENTS.teacher)}. One teacher is free for every ${STUDENTS_PER_FREE_TEACHER} paid students.`,
    grade: (g: number) => `Grade ${g}`,
    with: (n: string) => `with ${n}`,
    history: "Completed payments",
    you: "Paid by you",
    family: "Paid by the family",
    people: (n: number) => `${n} ${n === 1 ? "person" : "people"}`,
    dateLocale: "en-GB",
  },
  ru: {
    title: "Оплата",
    prices: `Ученик ${money(REP_PRICE_CENTS.student)} · Сопровождающий родитель ${money(REP_PRICE_CENTS.parent)} · Учитель ${money(REP_PRICE_CENTS.teacher)}. На каждые ${STUDENTS_PER_FREE_TEACHER} оплаченных учеников — один учитель бесплатно.`,
    grade: (g: number) => `${g} класс`,
    with: (n: string) => `с учеником ${n}`,
    history: "Завершённые платежи",
    you: "Оплатили вы",
    family: "Оплатила семья",
    people: (n: number) => `Человек: ${n}`,
    dateLocale: "ru-RU",
  },
};

export default async function RepPaymentsPage({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const rep = await requireRep();
  const locale = await getLocale();
  const t = T[locale];
  const edition = getCurrentEdition();
  if ((await searchParams).done) await reconcilePending(eq(repPayments.representativeId, rep.id));

  const [group, history] = await Promise.all([
    loadGroup(rep.id, edition.slug),
    db.query.repPayments.findMany({
      where: and(eq(repPayments.representativeId, rep.id), eq(repPayments.status, "paid")),
      orderBy: desc(repPayments.paidAt),
      with: { items: { columns: { id: true } } },
    }),
  ]);

  const rows: BoardRow[] = [
    ...group.students.flatMap((s): BoardRow[] => [
      {
        kind: "student",
        id: s.id,
        name: `${s.firstName} ${s.lastName}`,
        detail: `${subjectLabel(s.subject, locale)} · ${t.grade(s.grade)}`,
        paid: s.status === "paid",
      },
      ...s.parents.map((p): BoardRow => ({
        kind: "parent",
        id: p.id,
        name: `${p.firstName} ${p.lastName}`,
        detail: t.with(`${s.firstName} ${s.lastName}`),
        paid: !!p.paidAt,
      })),
    ]),
    ...group.teachers.map((x): BoardRow => ({
      kind: "teacher",
      id: x.id,
      name: `${x.firstName} ${x.lastName}`,
      detail: x.school,
      paid: !!x.paidAt,
    })),
  ];

  return (
    <>
      <PageTitle eyebrow={localizeEdition(edition, locale).name} title={t.title} />
      <p className="mb-6 max-w-3xl text-[14px] text-ink-2">{t.prices}</p>
      <PaymentsBoard rows={rows} />
      {history.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 font-serif text-2xl font-medium text-ink">{t.history}</h2>
          <ul className="divide-y divide-line overflow-hidden rounded-[1.5rem] border border-line bg-white">
            {history.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-4 text-[13px]">
                <span className="font-semibold text-ink">{p.payer === "family" ? t.family : t.you}</span>
                <span className="text-ink-3">{t.people(p.items.length)}</span>
                <span className="text-ink-3">{p.paidAt?.toLocaleDateString(t.dateLocale, { day: "numeric", month: "short", year: "numeric" })}</span>
                <span className="font-semibold tabular-nums text-ink">{money(p.amountCents)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
