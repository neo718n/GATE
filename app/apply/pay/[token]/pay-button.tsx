"use client";

import { useState, useTransition } from "react";
import { CreditCard, Loader2 } from "lucide-react";
import { familyPay } from "@/lib/actions/rep-payments";
import { useLocale } from "@/lib/i18n/client";

const T = {
  en: {
    pay: (a: string) => `Pay ${a}`,
    nothing_to_pay: "This has already been paid. Refresh the page to see the confirmation.",
    processing: "Your payment is still being processed. Please check again in a few minutes.",
    invoiced: "Your representative is already paying for this place by bank transfer. Please contact them before paying.",
    closed: "This payment link is no longer active. Please contact your representative.",
    failed: "We couldn't open the payment page. Please try again.",
  },
  ru: {
    pay: (a: string) => `Оплатить ${a}`,
    nothing_to_pay: "Это уже оплачено. Обновите страницу, чтобы увидеть подтверждение.",
    processing: "Ваш платёж ещё обрабатывается. Проверьте через несколько минут.",
    invoiced: "Ваш представитель уже оплачивает это место банковским переводом. Свяжитесь с ним, прежде чем платить.",
    closed: "Эта ссылка на оплату больше не действует. Свяжитесь с вашим представителем.",
    failed: "Не удалось открыть страницу оплаты. Попробуйте ещё раз.",
  },
};

export function PayButton({ token, amount }: { token: string; amount: string }) {
  const t = T[useLocale()];
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setError(null);
          start(async () => {
            const res = await familyPay(token);
            if (!res.ok) return setError(t[res.reason === "billing" ? "failed" : res.reason]);
            window.location.href = res.url;
          });
        }}
        className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-ink text-[15px] font-semibold text-ivory hover:bg-gate-700 disabled:opacity-60"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} {t.pay(amount)}
      </button>
      {error && <p role="alert" className="text-center text-[13px] font-medium text-[#b03030]">{error}</p>}
    </div>
  );
}
