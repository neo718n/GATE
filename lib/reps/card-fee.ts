import type Stripe from "stripe";

// What Stripe keeps from a card payment. The payer covers it, so G.A.T.E.
// receives its full price. The rate is read from the latest real charge, so it
// follows Stripe's pricing and our settlement currency without a code change.

export type CardRate = { percent: number; fixedCents: number };

/** Hong Kong account, foreign card, paid out in HKD: 3.9% + 2% conversion + HK$2.35 (December 2026). */
export const DEFAULT_CARD_RATE: CardRate = { percent: 0.059, fixedCents: 30 };

/** Stripe's fixed fee per charge, in the currency the charge settles in. */
const FIXED_FEE: Record<string, number> = { hkd: 235, usd: 30 };

/** The smallest total that leaves `netCents` after Stripe's fee. */
export function addCardFee(netCents: number, rate: CardRate): { feeCents: number; totalCents: number } {
  if (netCents <= 0) return { feeCents: 0, totalCents: 0 };
  const totalCents = Math.ceil((netCents + rate.fixedCents) / (1 - rate.percent));
  return { feeCents: totalCents - netCents, totalCents };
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
    const percent = Math.round(((t.fee - fixed) / t.amount) * 10_000) / 10_000;
    // Anything else would be a mistake on our side, not a Stripe price.
    if (percent >= 0.02 && percent <= 0.08) return { percent, fixedCents: 30 };
  }
  return null;
}
