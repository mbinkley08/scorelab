import { describe, it, expect } from "vitest";
import {
  stripeStatusToSubscriptionStatus,
  tierFromPriceIds,
  rolloverSessions,
  hasAiAccess,
  hasSessionsAccess,
  hasVideoAccess,
} from "@/lib/subscription";

describe("stripeStatusToSubscriptionStatus", () => {
  it("maps active to ACTIVE", () => {
    expect(stripeStatusToSubscriptionStatus("active")).toBe("ACTIVE");
  });

  it("maps trialing to ACTIVE", () => {
    expect(stripeStatusToSubscriptionStatus("trialing")).toBe("ACTIVE");
  });

  it("maps canceled to CANCELED", () => {
    expect(stripeStatusToSubscriptionStatus("canceled")).toBe("CANCELED");
  });

  it("maps past_due to PAST_DUE", () => {
    expect(stripeStatusToSubscriptionStatus("past_due")).toBe("PAST_DUE");
  });

  it("maps unknown status to INCOMPLETE", () => {
    expect(stripeStatusToSubscriptionStatus("incomplete")).toBe("INCOMPLETE");
  });
});

describe("tierFromPriceIds", () => {
  const env = {
    STRIPE_PRICE_ID_CORE: "price_core",
    STRIPE_PRICE_ID_AI: "price_ai",
    STRIPE_PRICE_ID_SESSION: "price_session",
    STRIPE_PRICE_ID_PREMIUM_AI: "price_premium_ai",
  };

  beforeEach(() => {
    Object.assign(process.env, env);
  });

  it("returns CORE for core price ID", () => {
    expect(tierFromPriceIds(["price_core"])).toBe("CORE");
  });

  it("returns AI for AI price ID", () => {
    expect(tierFromPriceIds(["price_ai"])).toBe("AI");
  });

  it("returns COACH for session price only", () => {
    expect(tierFromPriceIds(["price_session"])).toBe("COACH");
  });

  it("returns PREMIUM for session + premium AI price IDs", () => {
    expect(tierFromPriceIds(["price_session", "price_premium_ai"])).toBe("PREMIUM");
  });

  it("returns FREE for empty price list", () => {
    expect(tierFromPriceIds([])).toBe("FREE");
  });
});

describe("rolloverSessions", () => {
  it("adds perMonth to current remaining", () => {
    expect(rolloverSessions(3, 5)).toBe(8);
  });

  it("caps at 2x perMonth", () => {
    expect(rolloverSessions(5, 5)).toBe(10);
  });

  it("does not exceed cap when current is at max", () => {
    expect(rolloverSessions(10, 5)).toBe(10);
  });

  it("handles zero remaining", () => {
    expect(rolloverSessions(0, 5)).toBe(5);
  });

  it("caps correctly with 16 sessions", () => {
    expect(rolloverSessions(20, 16)).toBe(32);
  });
});

describe("access helpers", () => {
  it("FREE has no video access", () => {
    expect(hasVideoAccess("FREE")).toBe(false);
  });

  it("CORE has video access", () => {
    expect(hasVideoAccess("CORE")).toBe(true);
  });

  it("AI tier has AI access", () => {
    expect(hasAiAccess("AI")).toBe(true);
  });

  it("PREMIUM has AI access", () => {
    expect(hasAiAccess("PREMIUM")).toBe(true);
  });

  it("CORE has no AI access", () => {
    expect(hasAiAccess("CORE")).toBe(false);
  });

  it("COACH has sessions access", () => {
    expect(hasSessionsAccess("COACH")).toBe(true);
  });

  it("PREMIUM has sessions access", () => {
    expect(hasSessionsAccess("PREMIUM")).toBe(true);
  });

  it("AI has no sessions access", () => {
    expect(hasSessionsAccess("AI")).toBe(false);
  });
});
