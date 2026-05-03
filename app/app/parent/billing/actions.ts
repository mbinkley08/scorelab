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
  MIN_SESSION_PACK,
  MAX_SESSION_PACK,
} from "@/lib/subscription";
import type { SubscriptionTier } from "@/lib/generated/prisma/enums";

// Returns the student profile if it belongs to the authenticated parent, else redirects.
async function requireOwnedStudent(userId: string, studentProfileId: string) {
  const student = await db.studentProfile.findUnique({
    where: { id: studentProfileId, parentUserId: userId },
    include: { subscription: true },
  });
  if (!student) redirect("/parent/billing");
  return student;
}

// Finds the Stripe customer ID shared across all students under this parent.
async function findParentStripeCustomer(userId: string) {
  const existing = await db.subscription.findFirst({
    where: { studentProfile: { parentUserId: userId } },
    select: { stripeCustomerId: true },
    orderBy: { createdAt: "asc" },
  });
  return existing?.stripeCustomerId ?? null;
}

export async function createCheckoutSession(formData: FormData) {
  const user = await requireAuthenticatedUser();

  const studentProfileId = formData.get("studentProfileId") as string;
  if (!studentProfileId) redirect("/parent/billing");

  const student = await requireOwnedStudent(user.id, studentProfileId);

  if (student.subscription?.status === "ACTIVE") {
    redirect(`/parent/billing?student=${studentProfileId}`);
  }

  const tier = formData.get("tier") as string;
  const rawSessions = formData.get("sessions");
  const sessions = rawSessions
    ? Math.min(MAX_SESSIONS, Math.max(MIN_SESSIONS, parseInt(rawSessions as string, 10)))
    : DEFAULT_SESSIONS;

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
      redirect("/parent/billing");
  }

  const stripeCustomerId = await findParentStripeCustomer(user.id);

  const sessionParams: Parameters<typeof stripe.checkout.sessions.create>[0] = {
    mode: "subscription",
    line_items: lineItems,
    success_url: `${process.env.NEXTAUTH_URL}/parent/billing/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.NEXTAUTH_URL}/parent/billing?student=${studentProfileId}`,
    metadata: { studentProfileId },
  };

  if (stripeCustomerId) {
    sessionParams.customer = stripeCustomerId;
  } else {
    sessionParams.customer_email = user.email;
  }

  const session = await stripe.checkout.sessions.create(sessionParams);
  redirect(session.url!);
}

export async function changeTier(formData: FormData) {
  const user = await requireAuthenticatedUser();

  const studentProfileId = formData.get("studentProfileId") as string;
  if (!studentProfileId) redirect("/parent/billing");

  await requireOwnedStudent(user.id, studentProfileId);

  const newTier = formData.get("tier") as SubscriptionTier;
  const rawSessions = formData.get("sessions");
  const sessions = rawSessions
    ? Math.min(MAX_SESSIONS, Math.max(MIN_SESSIONS, parseInt(rawSessions as string, 10)))
    : DEFAULT_SESSIONS;

  const existing = await db.subscription.findUnique({
    where: { studentProfileId },
  });
  if (!existing?.stripeSubscriptionId ||
      !["ACTIVE", "PAST_DUE"].includes(existing.status)) {
    redirect(`/parent/billing?student=${studentProfileId}`);
  }

  if (newTier === "FREE") {
    await stripe.subscriptions.update(existing.stripeSubscriptionId, {
      cancel_at_period_end: true,
    });
    await db.subscription.update({
      where: { id: existing.id },
      data: { pendingTier: "FREE" },
    });
    redirect(`/parent/billing?student=${studentProfileId}`);
  }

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

  redirect(`/parent/billing?student=${studentProfileId}`);
}

export async function updateSessionCount(formData: FormData) {
  const user = await requireAuthenticatedUser();

  const studentProfileId = formData.get("studentProfileId") as string;
  if (!studentProfileId) redirect("/parent/billing");

  await requireOwnedStudent(user.id, studentProfileId);

  const rawSessions = formData.get("sessions");
  const sessions = rawSessions
    ? Math.min(MAX_SESSIONS, Math.max(MIN_SESSIONS, parseInt(rawSessions as string, 10)))
    : null;
  if (!sessions) redirect(`/parent/billing?student=${studentProfileId}`);

  const existing = await db.subscription.findUnique({
    where: { studentProfileId },
  });
  if (!existing?.stripeSubscriptionId || !hasSessionsAccess(existing.tier)) {
    redirect(`/parent/billing?student=${studentProfileId}`);
  }

  const stripeSub = await stripe.subscriptions.retrieve(existing.stripeSubscriptionId, {
    expand: ["items.data.price"],
  });

  const sessionItem = stripeSub.items.data.find(
    (i) => i.price.id === process.env.STRIPE_PRICE_ID_SESSION,
  );
  if (!sessionItem) redirect(`/parent/billing?student=${studentProfileId}`);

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

  redirect(`/parent/billing?student=${studentProfileId}`);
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

export async function createOneTimeSessionCheckout(formData: FormData) {
  const user = await requireAuthenticatedUser();

  const studentProfileId = formData.get("studentProfileId") as string;
  if (!studentProfileId) redirect("/parent/billing");

  const student = await requireOwnedStudent(user.id, studentProfileId);

  if (!student.subscription || student.subscription.status !== "ACTIVE") {
    redirect(`/parent/billing?student=${studentProfileId}`);
  }

  const rawQty = formData.get("quantity");
  const quantity = rawQty
    ? Math.min(MAX_SESSION_PACK, Math.max(MIN_SESSION_PACK, parseInt(rawQty as string, 10)))
    : MIN_SESSION_PACK;

  const stripeCustomerId = await findParentStripeCustomer(user.id);

  const sessionParams: Parameters<typeof stripe.checkout.sessions.create>[0] = {
    mode: "payment",
    line_items: [{ price: process.env.STRIPE_PRICE_ID_SESSION_ONETIME!, quantity }],
    success_url: `${process.env.NEXTAUTH_URL}/parent/billing/success?type=session_pack`,
    cancel_url: `${process.env.NEXTAUTH_URL}/parent/billing?student=${studentProfileId}`,
    metadata: { studentProfileId, quantity: String(quantity) },
  };

  if (stripeCustomerId) {
    sessionParams.customer = stripeCustomerId;
  } else {
    sessionParams.customer_email = user.email;
  }

  const session = await stripe.checkout.sessions.create(sessionParams);
  redirect(session.url!);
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
