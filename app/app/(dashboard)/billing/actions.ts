"use server";

import { redirect } from "next/navigation";
import { stripe } from "@/lib/stripe";
import { requireAuthenticatedUser } from "@/lib/dal";
import { db } from "@/lib/db";
import {
  MIN_SESSIONS,
  MAX_SESSIONS,
  DEFAULT_SESSIONS,
} from "@/lib/subscription";

export async function createCheckoutSession(formData: FormData) {
  const user = await requireAuthenticatedUser();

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
      lineItems.push({
        price: process.env.STRIPE_PRICE_ID_SESSION!,
        quantity: sessions,
      });
      break;
    case "PREMIUM":
      lineItems.push({ price: process.env.STRIPE_PRICE_ID_PREMIUM_AI!, quantity: 1 });
      lineItems.push({
        price: process.env.STRIPE_PRICE_ID_SESSION!,
        quantity: sessions,
      });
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
