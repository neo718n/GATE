import "server-only";
import { stripe } from "@/lib/stripe";
import { DEFAULT_CARD_RATE, rateFromCharges, type CardRate } from "./card-fee";

const HOUR = 3_600_000;
let cached: { rate: CardRate; until: number } | undefined;

/** Today's card rate, from Stripe. Never throws: without an answer the usual rate applies. */
export async function cardRate(): Promise<CardRate> {
  if (cached && cached.until > Date.now()) return cached.rate;
  let rate = cached?.rate ?? DEFAULT_CARD_RATE;
  try {
    const { data } = await stripe.balanceTransactions.list(
      { type: "charge", limit: 50, expand: ["data.source"] },
      { timeout: 5000, maxNetworkRetries: 1 },
    );
    rate = rateFromCharges(data) ?? DEFAULT_CARD_RATE;
  } catch (e) {
    console.error("Couldn't read the card rate from Stripe:", e);
  }
  cached = { rate, until: Date.now() + HOUR };
  return rate;
}
