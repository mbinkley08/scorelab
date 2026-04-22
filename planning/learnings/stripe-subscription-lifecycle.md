---
issue: #14, #15, #18
topic: Stripe subscription lifecycle — upgrade, downgrade, session count changes, renewal, free tier downgrade
---

## ELI5

When a subscriber wants a better plan, charge them now. When they want a cheaper plan, wait until the end of the month so they get what they paid for. Keep track of "what should change next month" in the database so the webhook can apply it at renewal time.

## Core Concepts

### proration_behavior

When calling `stripe.subscriptions.update()`, this controls whether Stripe charges the customer immediately for the change.

```text
proration_behavior: "always_invoice"  // charge now for the upgrade (prorated for remaining days)
proration_behavior: "none"            // no charge now; new price starts at next renewal
```

Rules used in ScoreLab:
- **Upgrade** (higher tier): `always_invoice` — customer gets the better plan immediately
- **Downgrade** (lower tier): `none` — customer keeps the current plan through the paid period
- **Session count increase**: `always_invoice` — treated as an upgrade
- **Session count decrease**: `none` — treated as a downgrade

### pendingTier / pendingSessionsPerMonth pattern

A downgrade is queued, not applied immediately. The database stores the pending state:

```text
Subscription
  tier                    = "AI"         // still active
  pendingTier             = "CORE"       // will activate at next renewal
  pendingSessionsPerMonth = null         // tier doesn't use sessions
```

At renewal (detected by `newPeriodEnd > existing.currentPeriodEnd`), the webhook applies the pending values:

```text
activeTier = existing.pendingTier ?? newTier
activeSessionsPerMonth = existing.pendingSessionsPerMonth ?? newSessionsPerMonth
```

Then clears `pendingTier` and `pendingSessionsPerMonth` to null.

### Webhook as eventual consistency

Server actions update the database optimistically after a successful Stripe API call — they do not wait for the webhook to confirm. The webhook arrives later and confirms/corrects idempotently.

**Why:** In local development without Stripe CLI forwarding webhooks, the DB would never update if actions waited for the webhook. In production, there's always a window of latency between the API call and webhook delivery.

**The actions do the real work. The webhook is the safety net.**

### Session rollover (flat cap of 2)

```text
rolloverSessions(current: number, perMonth: number): number {
  return Math.min(current, 2) + perMonth;
}
```

At renewal: the student carries forward at most 2 unused sessions, regardless of how many they had or what tier they're on. Then the new month's allocation is added.

Example: 7 remaining → rollover cap = 2 → + 5 new = 7 total.

### Stripe API version gotcha (2026-03-25.dahlia)

In this API version, `current_period_end` is on `SubscriptionItem`, NOT on `Subscription`:

```text
// WRONG — does not exist on Subscription in this API version
subscription.current_period_end

// CORRECT
subscription.items.data[0].current_period_end
```

This affects both the webhook handler (reading period end) and test mocks (placing the field in the right location).

### buildSubscriptionItems pattern (for tier changes)

When changing a tier, delete all existing Stripe subscription items and add the new ones:

```text
// Delete all existing items
for (const item of existingItems) {
  items.push({ id: item.id, deleted: true });
}
// Add new items for target tier
items.push({ price: process.env.STRIPE_PRICE_ID_CORE!, quantity: 1 });
```

This is simpler than trying to identify which items to keep and which to replace — just replace everything.

### FREE tier downgrade via cancel_at_period_end

Downgrading to FREE is fundamentally different from downgrading between paid tiers. With paid-to-paid downgrades, the Stripe subscription stays active and just switches price at renewal. With paid-to-FREE, the Stripe subscription needs to be canceled entirely — FREE has no Stripe price.

The correct approach is `cancel_at_period_end: true`, not an immediate cancel. This lets the customer use what they already paid for through the end of the current period.

```text
// When parent clicks "Switch to Free"
await stripe.subscriptions.update(stripeSubscriptionId, {
  cancel_at_period_end: true,
});
await db.subscription.update({
  where: { id: existing.id },
  data: { pendingTier: "FREE" },
});
```

Two events Stripe fires as a result:
1. **Immediately:** `customer.subscription.updated` — status still "active", items unchanged. The `handleSubscriptionUpdated` "same tier" branch fires. It updates `status` only and does NOT touch `pendingTier`. The `pendingTier: "FREE"` survives.
2. **At period end:** `customer.subscription.deleted` — the subscription is gone from Stripe.

`handleSubscriptionDeleted` detects the pending FREE state and applies it:

```text
if (existing.pendingTier === "FREE") {
  // set tier: "FREE", status: "CANCELED", clear sessions and pendingTier
} else {
  // normal cancellation — status: "CANCELED" only
}
```

**Why status: "CANCELED" not status: "ACTIVE" after switching to free:**
After the Stripe subscription is deleted, there is no active billing relationship. Setting `status: "CANCELED"` with `tier: "FREE"` means:
- `isExistingPaidSub` evaluates to `false` (requires ACTIVE or PAST_DUE status) → billing page shows "Choose a plan" mode
- `createCheckoutSession` does NOT redirect (it only blocks on `status === "ACTIVE"`) → the parent can upgrade again
- The student still functions on the free tier since `tier: "FREE"` is set

### Parent-level Stripe customer shared across students

A parent may have multiple students, each on their own Stripe subscription. All of those subscriptions are attached to a single Stripe customer (the parent). This avoids duplicate payment methods and keeps billing centralized under one account.

Implementation: when creating a new checkout session for a student, `findParentStripeCustomer` queries for any existing subscription row belonging to the parent and returns its `stripeCustomerId`:

```text
const existing = await db.subscription.findFirst({
  where: { studentProfile: { parentUserId: userId } },
  select: { stripeCustomerId: true },
  orderBy: { createdAt: "asc" },
});
```

If found, the existing customer ID is passed to `stripe.checkout.sessions.create({ customer: stripeCustomerId })`. If not, `customer_email` is passed and Stripe creates a new customer on checkout completion. The webhook stores the resulting customer ID on the new subscription row.

## Common Gotchas

- Stripe does not fire `customer.subscription.updated` immediately when `proration_behavior: "none"` — the subscription is updated in Stripe, but the next webhook fires at the next renewal. The DB must be updated in the action, not only in the webhook handler.
- `pendingTier` and `pendingSessionsPerMonth` must both be cleared to `null` after renewal applies them — if only one is cleared, stale pending state can corrupt the next renewal.
- If a user upgrades while a downgrade is pending (pendingTier is set), the upgrade must clear the pending state. `changeTier` with `isUpgrade = true` sets `pendingTier: null, pendingSessionsPerMonth: null` explicitly.
- Session count increases add to `sessionsRemaining` immediately. Session count decreases do not remove from `sessionsRemaining` until renewal.
- **`redirect()` returns `never` in Next.js.** This matters for TypeScript narrowing in server actions. After a guard like `if (!existing?.stripeSubscriptionId) redirect(...)`, TypeScript knows that code below the guard cannot be reached with a null `existing`. No non-null assertions needed — the `redirect()` return type does the narrowing.

## ScoreLab Usage

- `app/app/api/stripe/webhook/route.ts` — `handleSubscriptionUpdated`, `handleSubscriptionDeleted`, `computeRenewalSessions`, `computeUpgradeSessions`
- `app/app/(dashboard)/billing/actions.ts` — `changeTier`, `updateSessionCount`, `buildSubscriptionItems`, `findParentStripeCustomer`
- `app/lib/subscription.ts` — `rolloverSessions`, `TIER_RANK`
- `app/__tests__/webhook.test.ts` — full test coverage of all lifecycle scenarios including FREE downgrade
