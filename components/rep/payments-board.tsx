"use client";

import { useState, useTransition } from "react";
import { CreditCard, Landmark, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { StatusPill } from "@/components/rep/status-pill";
import { repPay, repPayByTransfer } from "@/lib/actions/rep-payments";
import { useLocale } from "@/lib/i18n/client";
import { addCardFee, cardFeeLabel, type CardRate } from "@/lib/reps/card-fee";
import { money, quote, type PersonKind, type Prices } from "@/lib/reps/pricing";

export type BoardRow = { kind: PersonKind; id: number; name: string; detail: string; paid: boolean; invoiced: boolean };

const T = {
  en: {
    selectAll: "Select everyone not paid",
    clear: "Clear selection",
    student: "Student",
    parent: "Accompanying parent",
    teacher: "Teacher",
    selected: (n: number) => `${n} selected`,
    freeNote: (n: number) => `${n === 1 ? "1 teacher is" : `${n} teachers are`} free with this group`,
    pay: (a: string) => `Pay ${a} by card`,
    feeNote: (a: string, label: string) => `Card total includes ${a}, ${label.replace(/^Card fee/, "card fee")}`,
    transfer: (a: string) => `Pay ${a} by bank transfer`,
    confirmTransfer: (a: string) => `Issue an invoice for ${a} to pay by bank transfer? These people can't be paid for another way until you pay or cancel it.`,
    issued: "Invoice issued and sent to your email",
    issuedNoEmail: "Invoice issued. The email didn't go out, so download it above.",
    billingFirst: "Fill in your invoice details above to pay.",
    empty: "No one to pay for yet. Add students or teachers first.",
    allPaid: "Everyone is paid. Thank you!",
    reasons: {
      nothing_to_pay: "These people are already paid for.",
      processing: "A payment for someone in this selection is still being processed. Try again in a few minutes.",
      invoiced: "Someone in this selection is on an open invoice. Pay it or cancel it first.",
      billing: "Fill in your invoice details first.",
      closed: "Payment for this program is closed.",
      failed: "Couldn't open the payment page. Please try again.",
    },
  },
  ru: {
    selectAll: "Выбрать всех неоплаченных",
    clear: "Снять выбор",
    student: "Ученик",
    parent: "Сопровождающий родитель",
    teacher: "Учитель",
    selected: (n: number) => `Выбрано: ${n}`,
    freeNote: (n: number) => `Бесплатных мест для учителей в этой группе: ${n}`,
    pay: (a: string) => `Картой ${a}`,
    feeNote: (a: string, label: string) => `При оплате картой добавляется ${a}, ${label.replace(/^Комиссия/, "комиссия")}`,
    transfer: (a: string) => `Переводом ${a}`,
    confirmTransfer: (a: string) => `Выставить счёт на ${a} для банковского перевода? Пока вы его не оплатите или не отмените, за этих людей нельзя заплатить другим способом.`,
    issued: "Счёт выставлен и отправлен вам на почту",
    issuedNoEmail: "Счёт выставлен, но письмо не отправилось. Скачайте его выше.",
    billingFirst: "Чтобы оплатить, заполните данные для счёта выше.",
    empty: "Пока не за кого платить. Сначала добавьте учеников или учителей.",
    allPaid: "Все места оплачены. Спасибо!",
    reasons: {
      nothing_to_pay: "Эти места уже оплачены.",
      processing: "Платёж за кого-то из выбранных ещё обрабатывается. Попробуйте через несколько минут.",
      invoiced: "Кто-то из выбранных уже есть в неоплаченном счёте. Сначала оплатите или отмените его.",
      billing: "Сначала заполните данные для счёта.",
      closed: "Оплата этой программы закрыта.",
      failed: "Не удалось открыть страницу оплаты. Попробуйте ещё раз.",
    },
  },
};

const keyOf = (r: Pick<BoardRow, "kind" | "id">) => `${r.kind}-${r.id}`;

export function PaymentsBoard({ rows, prices, canTransfer, canPay, rate }: { rows: BoardRow[]; prices: Prices; canTransfer: boolean; canPay: boolean; rate: CardRate }) {
  const locale = useLocale();
  const t = T[locale];
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();

  const payable = (kind: PersonKind) => rows.filter((r) => r.kind === kind).map((r) => ({ id: r.id, paid: r.paid }));
  const chosen = (kind: PersonKind) => rows.filter((r) => r.kind === kind && !r.paid && !r.invoiced && picked.has(keyOf(r))).map((r) => r.id);
  const selection = { students: chosen("student"), parents: chosen("parent"), teachers: chosen("teacher") };
  const group = { students: payable("student"), parents: payable("parent"), teachers: payable("teacher") };
  const q = quote(group, selection, prices);
  const card = addCardFee(q.totalCents, rate);
  // Every teacher whose place would be free after this payment, ticked or not.
  const free = new Set(quote(group, { ...selection, teachers: group.teachers.map((x) => x.id) }).freeTeachers);

  const unpaid = rows.filter((r) => !r.paid);
  const selectable = unpaid.filter((r) => !r.invoiced);
  const count = selection.students.length + selection.parents.length + selection.teachers.length;

  const toggle = (key: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const pay = () =>
    start(async () => {
      const res = await repPay(selection);
      if (!res.ok) return void toast.error(t.reasons[res.reason]);
      window.location.href = res.url;
    });

  const transfer = () => {
    if (!window.confirm(t.confirmTransfer(money(q.totalCents)))) return;
    start(async () => {
      const res = await repPayByTransfer(selection);
      if (!res.ok) return void toast.error(t.reasons[res.reason]);
      setPicked(new Set());
      if (res.emailed) toast.success(t.issued);
      else toast.warning(t.issuedNoEmail);
    });
  };

  if (!rows.length) {
    return <p className="rounded-[1.5rem] border border-line bg-white px-5 py-14 text-center text-[14px] text-ink-3">{t.empty}</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      {unpaid.length === 0 ? (
        <p className="text-[14px] text-ink-2">{t.allPaid}</p>
      ) : selectable.length > 0 && (
        <button
          type="button"
          onClick={() => setPicked(count ? new Set() : new Set(selectable.map(keyOf)))}
          className="w-fit text-[13px] font-semibold text-ink underline-offset-4 hover:underline"
        >
          {count ? t.clear : t.selectAll}
        </button>
      )}

      <ul className="divide-y divide-line overflow-hidden rounded-[1.5rem] border border-line bg-white">
        {rows.map((r) => {
          const key = keyOf(r);
          const locked = r.paid || r.invoiced;
          const isFree = r.kind === "teacher" && !locked && free.has(r.id);
          return (
            <li key={key}>
              <label className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 ${locked ? "" : "cursor-pointer hover:bg-ivory/60"}`}>
                <input type="checkbox" checked={!locked && picked.has(key)} disabled={locked} onChange={() => toggle(key)} className="h-5 w-5 accent-[#0b1f3a] disabled:opacity-30" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[14px] font-semibold text-ink">{r.name}</span>
                  <span className="text-[12px] text-ink-3">{t[r.kind]}{r.detail && ` · ${r.detail}`}</span>
                </span>
                {!locked && <span className="text-[13px] font-semibold tabular-nums text-ink">{money(isFree ? 0 : prices[r.kind])}</span>}
                <StatusPill state={r.paid ? "paid" : r.invoiced ? "invoiced" : isFree ? "free" : "unpaid"} />
              </label>
            </li>
          );
        })}
      </ul>

      {count > 0 && (
        <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-4 rounded-[1.5rem] bg-ink px-6 py-4 text-ivory">
          <div className="flex flex-col">
            <span className="text-[12px] text-ivory/70">
              {t.selected(count)}
              {free.size > 0 && ` · ${t.freeNote(free.size)}`}
            </span>
            <span className="font-serif text-3xl font-medium tabular-nums">{money(q.totalCents)}</span>
            {card.feeCents > 0 && <span className="text-[12px] text-ivory/70">{t.feeNote(money(card.feeCents), cardFeeLabel(card.feeCents, card.totalCents, locale))}</span>}
          </div>
          {canPay ? (
            <div className="flex flex-wrap gap-3">
              {canTransfer && (
                <button type="button" onClick={transfer} disabled={pending || q.totalCents === 0} className="inline-flex h-12 items-center gap-2 rounded-full border border-ivory/35 px-6 text-[14px] font-semibold text-ivory hover:border-ivory disabled:opacity-60">
                  <Landmark className="h-4 w-4" /> {t.transfer(money(q.totalCents))}
                </button>
              )}
              <button type="button" onClick={pay} disabled={pending || q.totalCents === 0} className="inline-flex h-12 items-center gap-2 rounded-full bg-gate-gold px-6 text-[14px] font-semibold text-ink hover:bg-gate-gold-2 disabled:opacity-60">
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} {t.pay(money(card.totalCents))}
              </button>
            </div>
          ) : (
            <span className="text-[13px] text-ivory/80">{t.billingFirst}</span>
          )}
        </div>
      )}
    </div>
  );
}
