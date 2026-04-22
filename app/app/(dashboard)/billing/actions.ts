"use server";

import { redirect } from "next/navigation";
import { stripe } from "@/lib/stripe";
import { requireAuthenticatedUser } from "@/lib/dal";
import { db } from "@/lib/db";
import {
  MIN_SESSIONS,
  MAX_SESSIONS,
  DEFAULT_SESSIONS,
  TIER_RANK,
  hasSessionsAccess,
} from "@/lib/subscription";
import type { SubscriptionTier } from "@/lib/generated/prisma/enums";

export async function createCheckoutSession(formData: FormData) {
  const user = await requireAuthenticatedUser();

  const existingActive = await db.subscription.findFirst({
    where: { userId: user.id, status: "ACTIVE" },
  });
  if (existingActive) redirect("/billing");

  const tier = formData.get("tier") as string;
  const rawSessions = formData.get("sessions");
  const sessions = rawSessions
    ? Math.min(MAX_SESSIONS, Math.max(MIN_SESSIONS, parseInt(rawSessions as string, 10)))
    : DEFAULT_SESSIONS;

  const existing = await db.subscription.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });

  const lineItems: { price: string; quantity?: number }[] = [];

  switch (tier) {
    case "CORE":
      lineItems.push({ price: process.env.STRIPE_PRICE_ID_CORE!, quantity: 1 });
      break;
    case "AI":
      lineItems.push({ price: process.env.STRIPE_PRICE_ID_AI!, quantity: 1 });
      break;
    case "COACH":
      lineItems.push({ price: process.env.STRIPE_PRICE_ID_SESSION!, quantity: sessions });
      break;
    case "PREMIUM":
      lineItems.push({ price: process.env.STRIPE_PRICE_ID_PREMIUM_AI!, quantity: 1 });
      lineItems.push({ price: process.env.STRIPE_PRICE_ID_SESSION!, quantity: sessions });
      break;
    default:
      redirect("/billing");
  }

  const sessionParams: Parameters<typeof stripe.checkout.sessions.create>[0] = {
    mode: "subscription",
    line_items: lineItems,
    success_url: `${process.env.NEXTAUTH_URL}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.NEXTAUTH_URL}/billing`,
    metadata: { userId: user.id },
  };

  if (existing?.stripeCustomerId) {
    sessionParams.customer = existing.stripeCustomerId;
  } else {
    sessionParams.customer_email = user.email;
  }

  const session = await stripe.checkout.sessions.create(sessionParams);
  redirect(session.url!);
}

export async function changeTier(formData: FormData) {
  const user = await requireAuthenticatedUser();

  const newTier = formData.get("tier") as SubscriptionTier;
  const rawSessions = formData.get("sessions");
  const sessions = rawSessions
    ? Math.min(MAX_SESSIONS, Math.max(MIN_SESSIONS, parseInt(rawSessions as string, 10)))
    : DEFAULT_SESSIONS;

  const existing = await db.subscription.findFirst({
    where: { userId: user.id, status: { in: ["ACTIVE", "PAST_DUE"] } },
  });
  if (!existing?.stripeSubscriptionId) redirect("/billing");

  const stripeSub = await stripe.subscriptions.retrieve(existing.stripeSubscriptionId, {
    expand: ["items.data.price"],
  });

  const isUpgrade = TIER_RANK[newTier] > TIER_RANK[existing.tier as SubscriptionTier];
  const newSessionsPerMonth = hasSessionsAccess(newTier) ? sessions : null;
  const items = buildSubscriptionItems(stripeSub.items.data, newTier, sessions);

  await stripe.subscriptions.update(existing.stripeSubscriptionId, {
    items,
    proration_behavior: isUpgrade ? "always_invoice" : "none",
  });

  if (isUpgrade) {
    await db.subscription.update({
      where: { id: existing.id },
      data: {
        tier: newTier,
        sessionsPerMonth: newSessionsPerMonth,
        sessionsRemaining: computeUpgradeSessions(
          existing.sessionsRemaining,
          existing.sessionsPerMonth,
          newSessionsPerMonth,
        ),
        pendingTier: null,
        pendingSessionsPerMonth: null,
      },
    });
  } else {
    await db.subscription.update({
      where: { id: existing.id },
      data: {
        pendingTier: newTier,
        pendingSessionsPerMonth: newSessionsPerMonth,
      },
    });
  }

  redirect("/billing");
}

export async function updateSessionCount(formData: FormData) {
  const user = await requireAuthenticatedUser();

  const rawSessions = formData.get("sessions");
  const sessions = rawSessions
    ? Math.min(MAX_SESSIONS, Math.max(MIN_SESSIONS, parseInt(rawSessions as string, 10)))
    : null;
  if (!sessions) redirect("/billing");

  const existing = await db.subscription.findFirst({
    where: { userId: user.id, status: { in: ["ACTIVE", "PAST_DUE"] } },
  });
  if (!existing?.stripeSubscriptionId || !hasSessionsAccess(existing.tier)) {
    redirect("/billing");
  }

  const stripeSub = await stripe.subscriptions.retrieve(existing.stripeSubscriptionId, {
    expand: ["items.data.price"],
  });

  const sessionItem = stripeSub.items.data.find(
    (i) => i.price.id === process.env.STRIPE_PRICE_ID_SESSION,
  );
  if (!sessionItem) redirect("/billing");

  const currentPerMonth = existing.sessionsPerMonth ?? 0;
  const isIncrease = sessions > currentPerMonth;

  await stripe.subscriptions.update(existing.stripeSubscriptionId, {
    items: [{ id: sessionItem.id, quantity: sessions }],
    proration_behavior: isIncrease ? "always_invoice" : "none",
  });

  if (isIncrease) {
    await db.subscription.update({
      where: { id: existing.id },
      data: {
        sessionsPerMonth: sessions,
        sessionsRemaining: (existing.sessionsRemaining ?? 0) + (sessions - currentPerMonth),
        pendingSessionsPerMonth: null,
      },
    });
  } else {
    await db.subscription.update({
      where: { id: existing.id },
      data: { pendingSessionsPerMonth: sessions },
    });
  }

  redirect("/billing");
}

function buildSubscriptionItems(
  existingItems: { id: string; price: { id: string } }[],
  newTier: SubscriptionTier,
  sessions: number,
): { id?: string; price?: string; quantity?: number; deleted?: boolean }[] {
  const items: { id?: string; price?: string; quantity?: number; deleted?: boolean }[] = [];

  for (const item of existingItems) {
    items.push({ id: item.id, deleted: true });
  }

  switch (newTier) {
    case "CORE":
      items.push({ price: process.env.STRIPE_PRICE_ID_CORE!, quantity: 1 });
      break;
    case "AI":
      items.push({ price: process.env.STRIPE_PRICE_ID_AI!, quantity: 1 });
      break;
    case "COACH":
      items.push({ price: process.env.STRIPE_PRICE_ID_SESSION!, quantity: sessions });
      break;
    case "PREMIUM":
      items.push({ price: process.env.STRIPE_PRICE_ID_PREMIUM_AI!, quantity: 1 });
      items.push({ price: process.env.STRIPE_PRICE_ID_SESSION!, quantity: sessions });
      break;
  }

  return items;
}

function computeUpgradeSessions(
  existingRemaining: number | null,
  existingPerMonth: number | null,
  newPerMonth: number | null,
): number | null {
  if (newPerMonth === null) return null;
  if (existingRemaining === null || existingPerMonth === null) return newPerMonth;
  const added = Math.max(0, newPerMonth - existingPerMonth);
  return existingRemaining + added;
}
