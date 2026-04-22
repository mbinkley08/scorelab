---
issue: #14, #15
topic: Stripe subscription lifecycle — upgrade, downgrade, session count changes, renewal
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

## Common Gotchas

- Stripe does not fire `customer.subscription.updated` immediately when `proration_behavior: "none"` — the subscription is updated in Stripe, but the next webhook fires at the next renewal. The DB must be updated in the action, not only in the webhook handler.
- `pendingTier` and `pendingSessionsPerMonth` must both be cleared to `null` after renewal applies them — if only one is cleared, stale pending state can corrupt the next renewal.
- If a user upgrades while a downgrade is pending (pendingTier is set), the upgrade must clear the pending state. `changeTier` with `isUpgrade = true` sets `pendingTier: null, pendingSessionsPerMonth: null` explicitly.
- Session count increases add to `sessionsRemaining` immediately. Session count decreases do not remove from `sessionsRemaining` until renewal.

## ScoreLab Usage

- `app/app/api/stripe/webhook/route.ts` — `handleSubscriptionUpdated`, `computeRenewalSessions`, `computeUpgradeSessions`
- `app/app/(dashboard)/billing/actions.ts` — `changeTier`, `updateSessionCount`, `buildSubscriptionItems`
- `app/lib/subscription.ts` — `rolloverSessions`, `TIER_RANK`
- `app/__tests__/webhook.test.ts` — full test coverage of all lifecycle scenarios
