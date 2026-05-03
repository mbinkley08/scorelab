import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { db } from "@/lib/db";
import {
  stripeStatusToSubscriptionStatus,
  tierFromPriceIds,
  rolloverSessions,
  TIER_RANK,
} from "@/lib/subscription";
import type { SubscriptionTier } from "@/lib/generated/prisma/enums";

export async function POST(req: NextRequest) {
  const body = await req.text();
  const sig = req.headers.get("stripe-signature");

  if (!sig) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
        await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
        break;
      case "customer.subscription.updated":
        await handleSubscriptionUpdated(event.data.object as Stripe.Subscription);
        break;
      case "customer.subscription.deleted":
        await handleSubscriptionDeleted(event.data.object as Stripe.Subscription);
        break;
      case "invoice.payment_failed":
        await handlePaymentFailed(event.data.object as Stripe.Invoice);
        break;
    }
  } catch (err) {
    console.error(`Webhook handler failed for ${event.type}:`, err);
    return NextResponse.json({ error: "Handler error" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}

// Routes to subscription or one-time session pack handler based on checkout mode.
async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  if (session.mode === "payment") {
    await handleOneTimeSessionPackCompleted(session);
    return;
  }
  if (session.mode !== "subscription") return;

  const studentProfileId = session.metadata?.studentProfileId;
  if (!studentProfileId || !session.subscription || !session.customer) return;

  const existingActive = await db.subscription.findFirst({
    where: { studentProfileId, status: "ACTIVE" },
  });
  if (existingActive) {
    console.warn(
      `Checkout completed for student ${studentProfileId} who already has active sub ${existingActive.id} — skipping`,
    );
    return;
  }

  const stripeSubscription = await stripe.subscriptions.retrieve(
    session.subscription as string,
    { expand: ["items.data.price"] },
  );

  const priceIds = stripeSubscription.items.data.map((i) => i.price.id);
  const tier = tierFromPriceIds(priceIds);
  const status = stripeStatusToSubscriptionStatus(stripeSubscription.status);

  const sessionItem = stripeSubscription.items.data.find(
    (i) => i.price.id === process.env.STRIPE_PRICE_ID_SESSION,
  );
  const sessionsPerMonth = sessionItem?.quantity ?? null;
  const periodEnd = new Date(stripeSubscription.items.data[0].current_period_end * 1000);

  await db.subscription.upsert({
    where: { stripeSubscriptionId: stripeSubscription.id },
    update: {
      tier,
      status,
      stripeCustomerId: session.customer as string,
      currentPeriodEnd: periodEnd,
      sessionsPerMonth,
      sessionsRemaining: sessionsPerMonth,
    },
    create: {
      studentProfileId,
      tier,
      status,
      stripeSubscriptionId: stripeSubscription.id,
      stripeCustomerId: session.customer as string,
      currentPeriodEnd: periodEnd,
      sessionsPerMonth,
      sessionsRemaining: sessionsPerMonth,
    },
  });
}

async function handleOneTimeSessionPackCompleted(session: Stripe.Checkout.Session) {
  const studentProfileId = session.metadata?.studentProfileId;
  const rawQty = session.metadata?.quantity;
  if (!studentProfileId || !rawQty) return;

  const quantity = parseInt(rawQty, 10);
  if (isNaN(quantity) || quantity < 1) return;

  const existing = await db.subscription.findUnique({ where: { studentProfileId } });
  if (!existing) {
    console.warn(`One-time session pack: no subscription record for student ${studentProfileId}`);
    return;
  }

  await db.subscription.update({
    where: { id: existing.id },
    data: { sessionsRemaining: (existing.sessionsRemaining ?? 0) + quantity },
  });
}

async function handleSubscriptionUpdated(subscription: Stripe.Subscription) {
  const existing = await db.subscription.findUnique({
    where: { stripeSubscriptionId: subscription.id },
  });
  if (!existing) return;

  const priceIds = subscription.items.data.map((i) => i.price.id);
  const newTier = tierFromPriceIds(priceIds);
  const newStatus = stripeStatusToSubscriptionStatus(subscription.status);

  const sessionItem = subscription.items.data.find(
    (i) => i.price.id === process.env.STRIPE_PRICE_ID_SESSION,
  );
  const newSessionsPerMonth = sessionItem?.quantity ?? null;

  const newPeriodEnd = new Date(subscription.items.data[0].current_period_end * 1000);
  const isNewPeriod = newPeriodEnd.getTime() > (existing.currentPeriodEnd?.getTime() ?? 0);

  if (isNewPeriod) {
    const activeTier = existing.pendingTier ?? newTier;
    const activeSessionsPerMonth = existing.pendingSessionsPerMonth ?? newSessionsPerMonth;
    const newRemaining = computeRenewalSessions(
      existing.sessionsRemaining,
      activeSessionsPerMonth,
    );

    await db.subscription.update({
      where: { stripeSubscriptionId: subscription.id },
      data: {
        tier: activeTier,
        status: newStatus,
        currentPeriodEnd: newPeriodEnd,
        sessionsPerMonth: activeSessionsPerMonth,
        sessionsRemaining: newRemaining,
        pendingTier: null,
        pendingSessionsPerMonth: null,
      },
    });
    return;
  }

  const isUpgrade = TIER_RANK[newTier] > TIER_RANK[existing.tier as SubscriptionTier];
  const isDowngrade = TIER_RANK[newTier] < TIER_RANK[existing.tier as SubscriptionTier];

  if (isUpgrade) {
    await db.subscription.update({
      where: { stripeSubscriptionId: subscription.id },
      data: {
        tier: newTier,
        status: newStatus,
        currentPeriodEnd: newPeriodEnd,
        sessionsPerMonth: newSessionsPerMonth,
        sessionsRemaining: computeUpgradeSessions(
          existing.sessionsRemaining,
          newSessionsPerMonth,
        ),
        pendingTier: null,
        pendingSessionsPerMonth: null,
      },
    });
  } else if (isDowngrade) {
    await db.subscription.update({
      where: { stripeSubscriptionId: subscription.id },
      data: {
        pendingTier: newTier,
        pendingSessionsPerMonth: newSessionsPerMonth,
        status: newStatus,
      },
    });
  } else {
    // Same tier — session count change or status-only change
    const isSessionChange = newSessionsPerMonth !== existing.sessionsPerMonth;
    await db.subscription.update({
      where: { stripeSubscriptionId: subscription.id },
      data: {
        status: newStatus,
        ...(isSessionChange ? { pendingSessionsPerMonth: newSessionsPerMonth } : {}),
      },
    });
  }
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
  const existing = await db.subscription.findUnique({
    where: { stripeSubscriptionId: subscription.id },
  });
  if (!existing) return;

  await db.subscription.update({
    where: { id: existing.id },
    data: {
      status: "CANCELED",
      currentPeriodEnd: new Date(),
      ...(existing.pendingTier === "FREE"
        ? { tier: "FREE", pendingTier: null, sessionsPerMonth: null, sessionsRemaining: null }
        : {}),
    },
  });
}

async function handlePaymentFailed(invoice: Stripe.Invoice) {
  const subscriptionId = invoice.parent?.subscription_details?.subscription;
  if (!subscriptionId) return;
  await db.subscription.updateMany({
    where: { stripeSubscriptionId: subscriptionId as string },
    data: { status: "PAST_DUE" },
  });
}

function computeRenewalSessions(
  currentRemaining: number | null,
  newPerMonth: number | null,
): number | null {
  if (newPerMonth === null) return null;
  if (currentRemaining === null) return newPerMonth;
  return rolloverSessions(currentRemaining, newPerMonth);
}

function computeUpgradeSessions(
  currentRemaining: number | null,
  newPerMonth: number | null,
): number | null {
  if (newPerMonth === null) return null;
  if (currentRemaining === null) return newPerMonth;
  return currentRemaining;
}
