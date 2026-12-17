"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { repCancelTransfer } from "@/lib/actions/rep-payments";
import { useLocale } from "@/lib/i18n/client";

const T = {
  en: {
    cancel: "Cancel invoice",
    confirm: "Cancel this invoice? Don't cancel it if you have already sent the money.",
    done: "Invoice cancelled",
    failed: "Couldn't cancel: the payment may already be recorded.",
  },
  ru: {
    cancel: "Отменить счёт",
    confirm: "Отменить этот счёт? Не отменяйте, если вы уже отправили деньги.",
    done: "Счёт отменён",
    failed: "Не удалось отменить: возможно, оплата уже отмечена.",
  },
};

export function CancelInvoiceButton({ id }: { id: string }) {
  const t = T[useLocale()];
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(t.confirm)) return;
        start(async () => {
          if ((await repCancelTransfer(id)).ok) toast.success(t.done);
          else toast.error(t.failed);
        });
      }}
      className="font-semibold text-[#b03030] underline-offset-4 hover:underline disabled:opacity-60"
    >
      {t.cancel}
    </button>
  );
}
