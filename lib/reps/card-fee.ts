import type Stripe from "stripe";

// What Stripe keeps from a card payment. The payer covers it, so G.A.T.E.
// receives its full price. The rate is read from the latest real charge, so it
// follows Stripe's pricing without a code change. Currency conversion is not
// passed on (owner's decision, 18 December 2026), and neither is Stripe's
// fixed HK$2.35 per charge: the payer covers the percentage only (24 Dec 2026).

export type CardRate = { percent: number; fixedCents: number };

/** Hong Kong account, foreign card: 3.9% + HK$2.35 (December 2026). */
export const DEFAULT_CARD_RATE: CardRate = { percent: 0.039, fixedCents: 30 };

/** Stripe's fixed fee per charge, in the currency the charge settles in. */
const FIXED_FEE: Record<string, number> = { hkd: 235, usd: 30 };

/** The smallest total whose Stripe percentage, taken off, leaves `netCents`. G.A.T.E. carries the fixed part. */
export function addCardFee(netCents: number, rate: CardRate): { feeCents: number; totalCents: number } {
  if (netCents <= 0) return { feeCents: 0, totalCents: 0 };
  const totalCents = Math.ceil(netCents / (1 - rate.percent));
  return { feeCents: totalCents - netCents, totalCents };
}

/**
 * The name of the fee line, with Stripe's rate spelled out. The rate is worked
 * back from the amounts, so the words always match the money, also on invoices
 * issued later.
 */
export function cardFeeLabel(feeCents: number, totalCents: number, locale: "en" | "ru"): string {
  const percent = totalCents > 0 ? Math.round((feeCents / totalCents) * 1000) / 10 : 0;
  return locale === "ru" ? `Комиссия Stripe за обработку платежа ${percent}%` : `Stripe processing fee ${percent}%`;
}

/**
 * The rate of the newest US dollar charge on a card from outside Hong Kong.
 * Stripe charges the same for every other country; Hong Kong cards cost less,
 * so they would make the next price too low. Small charges are skipped because
 * rounding distorts them.
 */
export function rateFromCharges(transactions: Stripe.BalanceTransaction[]): CardRate | null {
  for (const t of transactions) {
    const charge = typeof t.source === "object" && t.source?.object === "charge" ? t.source : null;
    const country = charge?.payment_method_details?.card?.country;
    const fixed = FIXED_FEE[t.currency];
    if (!charge || charge.currency !== "usd" || charge.amount < 20_000 || !country || country === "HK" || fixed === undefined) continue;
    // A conversion fee line, where Stripe lists one, is ours to carry.
    const conversion = t.fee_details.filter((f) => /conversion/i.test(f.description ?? "")).reduce((n, f) => n + f.amount, 0);
    const percent = Math.round(((t.fee - conversion - fixed) / t.amount) * 10_000) / 10_000;
    // Anything else would be a mistake on our side, not a Stripe price.
    if (percent >= 0.02 && percent <= 0.08) return { percent, fixedCents: 30 };
  }
  return null;
}
