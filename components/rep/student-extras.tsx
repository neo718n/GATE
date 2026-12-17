"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Link2, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PersonForm, type PersonValues } from "@/components/rep/person-form";
import { StatusPill } from "@/components/rep/status-pill";
import { repPaymentLink, repRemoveParent, repSaveParent } from "@/lib/actions/rep-people";
import { useLocale } from "@/lib/i18n/client";
import { REP_PRICE_CENTS, money } from "@/lib/reps/pricing";

const T = {
  en: {
    parents: "Accompanying parents",
    parentsLead: (p: string) => `Add each parent who travels with this student. ${p} per parent.`,
    none: "No accompanying parents.",
    add: "Add a parent",
    save: "Save changes",
    edit: "Edit",
    remove: "Remove",
    confirm: "Remove this parent?",
    removeFailed: "Couldn't remove: the payment may already be completed or on an open invoice.",
    saved: "Saved",
    removed: "Parent removed",
    payment: "Payment link",
    paymentLead: "Send this link to the student or parent. They pay online by card, and the status here changes by itself.",
    paymentTotal: "The link charges",
    create: "Create payment link",
    copy: "Copy link",
    copied: "Copied",
    allPaid: "Everything for this student is paid.",
    failed: "Something went wrong. Please try again.",
  },
  ru: {
    parents: "Сопровождающие родители",
    parentsLead: (p: string) => `Добавьте каждого родителя, который едет с учеником. ${p} за одного родителя.`,
    none: "Сопровождающих родителей нет.",
    add: "Добавить родителя",
    save: "Сохранить",
    edit: "Изменить",
    remove: "Удалить",
    confirm: "Удалить этого родителя?",
    removeFailed: "Не удалось удалить: возможно, оплата уже прошла или выставлен счёт.",
    saved: "Сохранено",
    removed: "Родитель удалён",
    payment: "Ссылка на оплату",
    paymentLead: "Отправьте ссылку ученику или родителю. Они оплатят картой онлайн, и статус здесь обновится сам.",
    paymentTotal: "Сумма по ссылке",
    create: "Создать ссылку на оплату",
    copy: "Копировать",
    copied: "Скопировано",
    allPaid: "Всё для этого ученика оплачено.",
    failed: "Что-то пошло не так. Попробуйте ещё раз.",
  },
};

export type ParentRow = { id: number; paid: boolean } & Pick<
  PersonValues,
  "firstName" | "lastName" | "dateOfBirth" | "gender" | "phone" | "email"
>;

const card = "rounded-[1.75rem] border border-line bg-white p-6 md:p-8";

export function ParentsPanel({ studentId, parents }: { studentId: number; parents: ParentRow[] }) {
  const t = T[useLocale()];
  const router = useRouter();
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [pending, start] = useTransition();

  const saved = () => {
    setEditing(null);
    toast.success(t.saved);
    router.refresh();
  };
  const remove = (id: number) => {
    if (!window.confirm(t.confirm)) return;
    start(async () => {
      const res = await repRemoveParent(id);
      if (res.ok) toast.success(t.removed);
      else toast.error(t.removeFailed);
      router.refresh();
    });
  };

  return (
    <section className={card}>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-serif text-2xl font-medium text-ink">{t.parents}</h2>
          <p className="text-[13px] text-ink-3">{t.parentsLead(money(REP_PRICE_CENTS.parent))}</p>
        </div>
        {editing !== "new" && (
          <button type="button" onClick={() => setEditing("new")} className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[13px] font-semibold text-ivory hover:bg-gate-700">
            <Plus className="h-4 w-4" /> {t.add}
          </button>
        )}
      </div>

      {editing === "new" && (
        <div className="mb-5 rounded-[1.5rem] bg-ivory p-5">
          <PersonForm kind="parent" submit={repSaveParent.bind(null, studentId, null)} submitLabel={t.add} onSaved={saved} onCancel={() => setEditing(null)} />
        </div>
      )}

      {parents.length === 0 && editing !== "new" && <p className="text-[14px] text-ink-3">{t.none}</p>}
      <ul className="divide-y divide-line">
        {parents.map((p) => (
          <li key={p.id} className="py-4">
            {editing === p.id ? (
              <div className="rounded-[1.5rem] bg-ivory p-5">
                <PersonForm kind="parent" initial={p} submit={repSaveParent.bind(null, studentId, p.id)} submitLabel={t.save} onSaved={saved} onCancel={() => setEditing(null)} />
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                  <p className="text-[14px] font-semibold text-ink">{p.firstName} {p.lastName}</p>
                  <p className="text-[12px] text-ink-3">{p.phone}</p>
                </div>
                <span className="text-[13px] font-semibold tabular-nums text-ink">{money(REP_PRICE_CENTS.parent)}</span>
                <StatusPill state={p.paid ? "paid" : "unpaid"} />
                <button type="button" aria-label={`${t.edit}: ${p.firstName}`} onClick={() => setEditing(p.id)} className="rounded-xl p-2.5 text-ink-3 hover:bg-ivory hover:text-ink">
                  <Pencil className="h-4 w-4" />
                </button>
                {!p.paid && (
                  <button type="button" aria-label={`${t.remove}: ${p.firstName}`} disabled={pending} onClick={() => remove(p.id)} className="rounded-xl p-2.5 text-[#b03030] hover:bg-[#b03030]/10">
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PaymentLinkCard({ studentId, initialUrl, dueCents }: { studentId: number; initialUrl: string | null; dueCents: number }) {
  const t = T[useLocale()];
  const [url, setUrl] = useState(initialUrl);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard blocked by the browser: the link is on screen to copy by hand.
    }
  };
  const create = () =>
    start(async () => {
      const res = await repPaymentLink(studentId);
      if (!res) return void toast.error(t.failed);
      setUrl(res.url);
    });

  return (
    <section className={card}>
      <h2 className="font-serif text-2xl font-medium text-ink">{t.payment}</h2>
      {dueCents === 0 ? (
        <p className="mt-2 text-[14px] text-ink-2">{t.allPaid}</p>
      ) : (
        <>
          <p className="mt-1 max-w-xl text-[13px] text-ink-3">{t.paymentLead}</p>
          <p className="mt-4 text-[13px] text-ink-2">
            {t.paymentTotal} <strong className="text-ink">{money(dueCents)}</strong>
          </p>
          {url ? (
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-ivory p-2 pl-4">
              <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-ink-2">{url}</span>
              <button type="button" onClick={() => copy(url)} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-ink px-3 text-[12px] font-semibold text-ivory">
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? t.copied : t.copy}
              </button>
            </div>
          ) : (
            <button type="button" onClick={create} disabled={pending} className="mt-3 inline-flex h-11 items-center gap-2 rounded-full border border-ink/15 px-5 text-[13px] font-semibold text-ink hover:border-gate-gold disabled:opacity-60">
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />} {t.create}
            </button>
          )}
        </>
      )}
    </section>
  );
}
