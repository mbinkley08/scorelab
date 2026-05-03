import type { SubscriptionStatus, SubscriptionTier } from "./generated/prisma/enums";

export const TIER_RANK: Record<SubscriptionTier, number> = {
  FREE: 0,
  CORE: 1,
  AI: 2,
  COACH: 3,
  PREMIUM: 4,
};

export const TIER_LABELS: Record<SubscriptionTier, string> = {
  FREE: "Free",
  CORE: "Core",
  AI: "AI",
  COACH: "Coach",
  PREMIUM: "Premium",
};

export const SESSION_TIERS: SubscriptionTier[] = ["COACH", "PREMIUM"];

export const DEFAULT_SESSIONS = 5;
export const MIN_SESSIONS = 1;
export const MAX_SESSIONS = 16;
export const SESSION_PRICE_DOLLARS = 30;
export const PREMIUM_AI_ADDON_DOLLARS = 25;
export const SESSION_PACK_PRICE_DOLLARS = 35;
export const MIN_SESSION_PACK = 1;
export const MAX_SESSION_PACK = 5;

export function hasSessionsAccess(tier: SubscriptionTier): boolean {
  return SESSION_TIERS.includes(tier);
}

export function hasAiAccess(tier: SubscriptionTier): boolean {
  return tier === "AI" || tier === "PREMIUM";
}

export function hasVideoAccess(tier: SubscriptionTier): boolean {
  return tier !== "FREE";
}

export function stripeStatusToSubscriptionStatus(
  stripeStatus: string,
): SubscriptionStatus {
  switch (stripeStatus) {
    case "active":
    case "trialing":
      return "ACTIVE";
    case "canceled":
      return "CANCELED";
    case "past_due":
      return "PAST_DUE";
    default:
      return "INCOMPLETE";
  }
}

export function priceTierMap(): Record<string, SubscriptionTier> {
  return {
    [process.env.STRIPE_PRICE_ID_CORE!]: "CORE",
    [process.env.STRIPE_PRICE_ID_AI!]: "AI",
    [process.env.STRIPE_PRICE_ID_SESSION!]: "COACH",
    [process.env.STRIPE_PRICE_ID_PREMIUM_AI!]: "PREMIUM",
  };
}

export function tierFromPriceIds(priceIds: string[]): SubscriptionTier {
  const hasSession = priceIds.includes(process.env.STRIPE_PRICE_ID_SESSION!);
  const hasPremiumAi = priceIds.includes(
    process.env.STRIPE_PRICE_ID_PREMIUM_AI!,
  );
  const hasAi = priceIds.includes(process.env.STRIPE_PRICE_ID_AI!);
  const hasCore = priceIds.includes(process.env.STRIPE_PRICE_ID_CORE!);

  if (hasSession && hasPremiumAi) return "PREMIUM";
  if (hasSession) return "COACH";
  if (hasAi) return "AI";
  if (hasCore) return "CORE";
  return "FREE";
}

export function rolloverSessions(current: number, perMonth: number): number {
  return Math.min(current, 2) + perMonth;
}
