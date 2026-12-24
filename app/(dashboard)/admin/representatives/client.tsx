"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  adminAddRepresentative,
  adminConfirmTransfer,
  adminReviewRepresentative,
  adminSetRepresentativeActive,
  adminSetRepresentativePrices,
} from "@/lib/actions/rep-admin";

const field =
  "h-11 min-w-0 rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-gate-gold";

export function AddRepresentativeForm() {
  const ref = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      ref={ref}
      action={(fd) =>
        start(async () => {
          const res = await adminAddRepresentative(fd);
          if (!res.ok) return setError(res.error);
          setError(null);
          ref.current?.reset();
          toast.success("Representative added. They set a password on the sign-in page, then sign in.");
        })
      }
      className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-card p-5 md:grid-cols-2 xl:grid-cols-[repeat(4,minmax(0,1fr))_auto]"
    >
      <input name="name" placeholder="Full name" required className={field} />
      <input name="email" type="email" placeholder="Email" required className={field} />
      <input name="organization" placeholder="Organization (optional)" className={field} />
      <input name="phone" placeholder="Phone (optional)" className={field} />
      <button
        type="submit"
        disabled={pending}
        className="h-11 whitespace-nowrap rounded-xl bg-gate-gold px-5 text-sm font-semibold text-gate-800 transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        Add representative
      </button>
      {error && <p className="text-sm text-destructive md:col-span-full">{error}</p>}
    </form>
  );
}

export function RepresentativeToggle({ id, active }: { id: number; active: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => adminSetRepresentativeActive(id, !active))}
      className={`rounded-full border px-3 py-1 text-xs font-semibold ${
        active ? "border-green-200 text-green-700" : "border-border text-foreground/50"
      }`}
    >
      {active ? "Active" : "Disabled"}
    </button>
  );
}

export function ReviewButtons({ id, name, rejected }: { id: number; name: string; rejected?: boolean }) {
  const [pending, start] = useTransition();
  const review = (accept: boolean) => {
    if (!accept && !window.confirm(`Reject the request from ${name}? They will be told by email.`)) return;
    start(async () => {
      const res = await adminReviewRepresentative(id, accept);
      if (!res.ok) return void toast.error("This request was already reviewed.");
      if (!res.emailed) return void toast.warning(`${accept ? "Accepted" : "Rejected"}, but the email to ${name} failed. Please tell them yourself.`);
      toast.success(accept ? `${name} can now sign in` : "Request rejected");
    });
  };
  return (
    <div className="flex gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => review(true)}
        className="h-9 rounded-xl bg-gate-gold px-4 text-xs font-semibold text-gate-800 hover:opacity-90 disabled:opacity-60"
      >
        Accept
      </button>
      {!rejected && (
        <button
          type="button"
          disabled={pending}
          onClick={() => review(false)}
          className="h-9 rounded-xl border border-border px-4 text-xs font-semibold text-foreground/70 hover:text-foreground disabled:opacity-60"
        >
          Reject
        </button>
      )}
    </div>
  );
}

type PriceField = { key: "student" | "parent" | "teacher"; label: string; standard: number; agreed: number | null };

/** Agreed prices for one representative. An empty field falls back to the standard price. */
export function RepresentativePricesForm({ id, fields }: { id: number; fields: PriceField[] }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      action={(fd) =>
        start(async () => {
          const res = await adminSetRepresentativePrices(id, fd);
          if (!res.ok) return setError(res.error);
          setError(null);
          toast.success("Prices saved. New payments and invoices use them; paid places keep their amount.");
        })
      }
      className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {fields.map((f) => (
          <label key={f.key} className="flex flex-col gap-1.5 text-xs font-semibold text-foreground/70">
            {f.label}
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-foreground/50">$</span>
              <input
                name={f.key}
                inputMode="numeric"
                pattern="\d*"
                defaultValue={f.agreed != null ? String(f.agreed / 100) : ""}
                placeholder={`${f.standard / 100} (standard)`}
                className={`${field} w-full pl-7`}
              />
            </div>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="h-11 rounded-xl bg-gate-gold px-5 text-sm font-semibold text-gate-800 hover:opacity-90 disabled:opacity-60">
          Save prices
        </button>
        <p className="text-xs text-foreground/60">Leave a field empty for the standard price. The free teacher place (1 per 10 paid students) always applies.</p>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </form>
  );
}

export function ConfirmTransferForm({ id, amount, today }: { id: string; amount: string; today: string }) {
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        if (!window.confirm(`Has ${amount} arrived in full in the EdSquare account? The people on this invoice will be marked as paid.`)) return;
        start(async () => {
          const res = await adminConfirmTransfer(id, fd);
          if (!res.ok) return void toast.error(res.error);
          toast.success("Transfer confirmed. The paid invoice goes to the representative by email.");
        });
      }}
      className="flex flex-wrap gap-2"
    >
      <input name="date" type="date" aria-label="Date the money arrived" defaultValue={today} max={today} required className={field} />
      <input name="reference" aria-label="Bank reference" placeholder="Bank reference" required maxLength={60} className={field} />
      <button type="submit" disabled={pending} className="h-11 rounded-xl bg-gate-gold px-4 text-xs font-semibold text-gate-800 hover:opacity-90 disabled:opacity-60">
        Money received
      </button>
    </form>
  );
}
