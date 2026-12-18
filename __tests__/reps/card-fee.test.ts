import { describe, expect, it } from "vitest";
import type Stripe from "stripe";
import { DEFAULT_CARD_RATE, addCardFee, rateFromCharges } from "@/lib/reps/card-fee";
import { money } from "@/lib/reps/pricing";

const tx = (o: { country?: string; usd?: number; currency?: string; amount: number; fee: number; conversion?: number }) =>
  ({
    currency: o.currency ?? "hkd",
    amount: o.amount,
    fee: o.fee,
    fee_details: o.conversion ? [{ type: "stripe_fee", amount: o.conversion, description: "Stripe currency conversion fee" }] : [],
    source: { object: "charge", currency: "usd", amount: o.usd ?? 130_000, payment_method_details: { card: { country: o.country ?? "US" } } },
  }) as unknown as Stripe.BalanceTransaction;
// A $1,300 test-mode charge from 2 November 2026: conversion listed as a fee line.
const real = tx({ amount: 1_019_979, fee: 60_414, conversion: 20_400 });

describe("card fee", () => {
  it("leaves our full price after Stripe's fee", () => {
    for (const net of [85_000, 90_000, 175_000, 810_000]) {
      const { feeCents, totalCents } = addCardFee(net, DEFAULT_CARD_RATE);
      const kept = totalCents - (totalCents * 0.039 + 30);
      expect(kept).toBeGreaterThanOrEqual(net - 0.001);
      expect(kept).toBeLessThan(net + 1);
      expect(totalCents - feeCents).toBe(net);
    }
    expect(addCardFee(90_000, DEFAULT_CARD_RATE).totalCents).toBe(93_684);
    expect(addCardFee(130_000, DEFAULT_CARD_RATE).totalCents).toBe(135_307);
    expect(addCardFee(0, DEFAULT_CARD_RATE).totalCents).toBe(0);
  });

  it("reads the rate from the newest suitable charge", () => {
    // The conversion line is left out: we carry it.
    expect(rateFromCharges([real])).toEqual({ percent: 0.039, fixedCents: 30 });
    const hk = tx({ country: "HK", amount: 1_019_979, fee: 55_314 });
    const small = tx({ usd: 2_606, amount: 20_423, fee: 1_439 });
    expect(rateFromCharges([hk, small, real])?.percent).toBe(0.039);
    // Paid out in dollars: no conversion.
    expect(rateFromCharges([tx({ currency: "usd", amount: 95_675, fee: 3_761 }), real])?.percent).toBe(0.039);
    expect(rateFromCharges([tx({ amount: 1_019_979, fee: 40_014 })])?.percent).toBe(0.039);
    expect(rateFromCharges([tx({ amount: 1_000_000, fee: 300_000 })])).toBeNull();
    expect(rateFromCharges([])).toBeNull();
  });

  it("shows cents only when there are any", () => {
    expect([money(90_000), money(95_675), money(93_750)]).toEqual(["$900", "$956.75", "$937.50"]);
  });
});

import { cardFeeLabel } from "@/lib/reps/card-fee";
describe("cardFeeLabel", () => {
  it("spells out today's rate from the amounts", () => {
    for (const net of [90_000, 85_000, 130_000, 270_000]) {
      const { feeCents, totalCents } = addCardFee(net, DEFAULT_CARD_RATE);
      expect(cardFeeLabel(feeCents, totalCents, "en")).toBe("Card fee: Stripe 3.9% + HK$2.35");
    }
  });
  it("shows another rate as Stripe reports it", () => {
    const { feeCents, totalCents } = addCardFee(90_000, { percent: 0.061, fixedCents: 30 });
    expect(cardFeeLabel(feeCents, totalCents, "ru")).toBe("Комиссия за карту: Stripe 6.1% + HK$2.35");
  });
});
