import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { db } from "@/lib/db";
import {
  stripeStatusToSubscriptionStatus,
  tierFromPriceIds,
  rolloverSessions,
} from "@/lib/subscription";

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

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  const userId = session.metadata?.userId;
  if (!userId || !session.subscription || !session.customer) return;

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
      userId,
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

async function handleSubscriptionUpdated(subscription: Stripe.Subscription) {
  const existing = await db.subscription.findUnique({
    where: { stripeSubscriptionId: subscription.id },
  });
  if (!existing) return;

  const priceIds = subscription.items.data.map((i) => i.price.id);
  const tier = tierFromPriceIds(priceIds);
  const status = stripeStatusToSubscriptionStatus(subscription.status);

  const sessionItem = subscription.items.data.find(
    (i) => i.price.id === process.env.STRIPE_PRICE_ID_SESSION,
  );
  const sessionsPerMonth = sessionItem?.quantity ?? null;

  const newPeriodEnd = new Date(subscription.items.data[0].current_period_end * 1000);

  let sessionsRemaining = existing.sessionsRemaining;
  if (sessionsPerMonth !== null && sessionsPerMonth !== existing.sessionsPerMonth) {
    sessionsRemaining = sessionsPerMonth;
  } else if (
    sessionsPerMonth !== null &&
    existing.sessionsRemaining !== null &&
    newPeriodEnd.getTime() > (existing.currentPeriodEnd?.getTime() ?? 0)
  ) {
    sessionsRemaining = rolloverSessions(existing.sessionsRemaining, sessionsPerMonth);
  }

  await db.subscription.update({
    where: { stripeSubscriptionId: subscription.id },
    data: {
      tier,
      status,
      currentPeriodEnd: newPeriodEnd,
      sessionsPerMonth,
      sessionsRemaining,
    },
  });
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
  await db.subscription.updateMany({
    where: { stripeSubscriptionId: subscription.id },
    data: { status: "CANCELED", currentPeriodEnd: new Date() },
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
