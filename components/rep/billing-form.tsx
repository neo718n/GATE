"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Field, LatinInput } from "@/components/apply/fields";
import { FormError } from "@/components/rep/auth-card";
import { repSaveBilling } from "@/lib/actions/rep-payments";
import { useLocale } from "@/lib/i18n/client";
import { billingSchema, fieldErrors, type BillingInput } from "@/lib/reps/validation";

const T = {
  en: {
    title: "Invoice details",
    lead: "Your invoices come from EdSquare Limited, the company that operates G.A.T.E. They are made out to this name and address.",
    name: "Organization or full name",
    address: "Address",
    addressHint: "Street, postal code, city, country",
    reg: "Company or tax number (optional)",
    save: "Save",
    saved: "Invoice details saved",
    edit: "Edit",
    cancel: "Cancel",
  },
  ru: {
    title: "Данные для счёта",
    lead: "Счета выставляет EdSquare Limited — компания, которая проводит G.A.T.E. В них будут указаны это имя и адрес.",
    name: "Организация или имя и фамилия",
    address: "Адрес",
    addressHint: "Улица, индекс, город, страна — латиницей",
    reg: "Регистрационный или налоговый номер (необязательно)",
    save: "Сохранить",
    saved: "Данные для счёта сохранены",
    edit: "Изменить",
    cancel: "Отмена",
  },
};

/** Asked for once, before the first payment. */
export function BillingForm({ initial, suggestedName }: { initial: BillingInput; suggestedName: string }) {
  const locale = useLocale();
  const t = T[locale];
  const complete = !!initial.billingName && !!initial.billingAddress;
  const saved = { ...initial, billingName: initial.billingName || suggestedName };
  const [editing, setEditing] = useState(!complete);
  const [values, setValues] = useState<BillingInput>(saved);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  const set = (key: keyof BillingInput) => (v: string) => {
    setValues((prev) => ({ ...prev, [key]: v }));
    setErrors((e) => ({ ...e, [key]: "" }));
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = billingSchema(locale).safeParse(values);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    start(async () => {
      const res = await repSaveBilling(values);
      if (!res.ok) return setErrors(res.errors);
      toast.success(t.saved);
      setEditing(false);
    });
  };

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-[1.5rem] border border-line bg-white px-5 py-4 text-[13px]">
        <div className="flex min-w-0 flex-col">
          <span className="text-ink-3">{t.title}</span>
          <span className="font-semibold text-ink">{values.billingName}</span>
          <span className="text-ink-2">{[values.billingAddress, values.billingRegNo].filter(Boolean).join(" · ")}</span>
        </div>
        <button type="button" onClick={() => setEditing(true)} className="font-semibold text-ink underline underline-offset-4 hover:text-gate-gold">
          {t.edit}
        </button>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5 rounded-[1.5rem] border border-line bg-white p-5 md:p-7">
      <div className="flex flex-col gap-1">
        <h2 className="font-serif text-2xl font-medium text-ink">{t.title}</h2>
        <p className="max-w-2xl text-[13px] text-ink-2">{t.lead}</p>
      </div>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <Field label={t.name} error={errors.billingName} htmlFor="billing-name">
          <LatinInput id="billing-name" value={values.billingName} onChange={set("billingName")} invalid={!!errors.billingName} placeholder="e.g. Vienna Science School" />
        </Field>
        <Field label={t.reg} error={errors.billingRegNo} htmlFor="billing-reg">
          <LatinInput id="billing-reg" value={values.billingRegNo} onChange={set("billingRegNo")} invalid={!!errors.billingRegNo} placeholder="e.g. ATU12345678" />
        </Field>
        <div className="md:col-span-2">
          <Field label={t.address} hint={t.addressHint} error={errors.billingAddress} htmlFor="billing-address">
            <LatinInput id="billing-address" value={values.billingAddress} onChange={set("billingAddress")} invalid={!!errors.billingAddress} placeholder="e.g. Schulgasse 12, 1010 Vienna, Austria" />
          </Field>
        </div>
      </div>
      <FormError>{errors.form}</FormError>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-6 text-[13px] font-semibold text-ivory hover:bg-gate-700 disabled:opacity-60">
          {pending && <Loader2 className="h-4 w-4 animate-spin" />} {t.save}
        </button>
        {complete && (
          <button
            type="button"
            onClick={() => {
              setValues(saved);
              setErrors({});
              setEditing(false);
            }}
            className="inline-flex h-11 items-center rounded-full border border-ink/15 px-5 text-[13px] font-semibold text-ink hover:border-gate-gold"
          >
            {t.cancel}
          </button>
        )}
      </div>
    </form>
  );
}
