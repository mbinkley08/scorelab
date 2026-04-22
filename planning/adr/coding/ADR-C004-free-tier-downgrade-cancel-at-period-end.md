---
# ADR-C004 — FREE tier downgrade via cancel_at_period_end
**Date:** 2026-04-22
**Status:** Accepted

## Decision

When a parent downgrades a student to the FREE tier, the Stripe subscription is updated with `cancel_at_period_end: true` rather than canceled immediately. The DB stores `pendingTier: "FREE"`. When Stripe fires `customer.subscription.deleted` at period end, `handleSubscriptionDeleted` detects `pendingTier === "FREE"` and sets `tier: "FREE", status: "CANCELED"`, clearing session counts and pending state.

## Context

FREE has no Stripe price — there is no "FREE" price ID to switch to. Downgrading from any paid tier to FREE therefore requires canceling the Stripe subscription entirely, not just swapping the price. The question was: cancel immediately or at period end?

## Alternatives Considered

**Immediate cancellation:** Call `stripe.subscriptions.cancel(id)` right away. The student loses access to their paid features immediately, even though they already paid for the remainder of the period.

## Reasoning

The parent has already paid for the current period. Immediate cancellation would be confusing and feel punitive — they requested a downgrade, not a refund. `cancel_at_period_end: true` lets the student use what was paid for through the renewal date and then cleanly transitions to FREE. This matches the behavior of paid-to-paid downgrades (which also take effect at renewal) and is consistent with user expectations set by the billing page copy.

## Tradeoffs

The implementation is more complex: it requires a `pendingTier: "FREE"` marker in the DB, a check in `handleSubscriptionDeleted`, and a test case for the webhook handler. A simple immediate cancel would have been fewer lines of code. The complexity is justified by the user experience improvement and the consistency with how all other downgrades behave.

**Status after transition:** The subscription row ends up with `tier: "FREE", status: "CANCELED"`. Status is "CANCELED" (not "ACTIVE") because the Stripe subscription is gone. This is intentional — `isExistingPaidSub` requires `status === "ACTIVE"`, so the billing page correctly shows "Choose a plan" mode and `createCheckoutSession` does not block the parent from upgrading again later.
