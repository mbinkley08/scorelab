# ADR-004 — Stripe Subscription Pricing Model
**Date:** 2026-04-21
**Status:** Accepted

## Decision

Five subscription tiers: FREE, CORE, AI, COACH, and PREMIUM. COACH and PREMIUM use a quantity-based Stripe session price ($30/session) so parents select a session count (1–16) at checkout. PREMIUM stacks the session price with a flat AI addon price ($25/mo). Any tier can also purchase a one-time session pack (1–5 sessions at $35/session — a $5/session premium over the subscription rate to incentivize COACH/PREMIUM signup). All sessions — subscription and purchased — share a single `sessionsRemaining` bank. At billing renewal, any unused sessions above 2 are dropped before the new month's allocation is added (flat cap of 2, regardless of tier or sessionsPerMonth).

## Context

ScoreLab needs a pricing model that covers four distinct value propositions: basic access (videos + messaging), AI tutoring, live sessions with a human tutor, and a combined AI + live sessions tier. The original plan had four tiers (FREE/CORE/AI/PREMIUM), but PREMIUM was defined as "AI + live sessions" without a way to buy live sessions without AI. Parents shopping for human tutoring only would be forced to pay for AI they didn't want.

## Alternatives Considered

**Four flat tiers (FREE/CORE/AI/PREMIUM):** Simple. One Stripe price per tier. But PREMIUM bundled AI + sessions — no way to buy sessions without AI. A parent who only wants live tutoring pays the full AI price unnecessarily.

**Per-session add-on on top of existing tiers:** Sessions purchased as an add-on to any tier. More flexible but adds complexity to access control logic (tier + add-on state) and complicates the Stripe webhook handler.

**Metered billing for sessions:** Sessions billed after the fact based on actual usage. Accurate but parents can't predict their monthly bill. Unacceptable for a consumer product where the buyer is a parent managing a household budget.

## Reasoning

Adding COACH as a standalone live-session tier separates the two premium value propositions cleanly. A parent who wants human tutoring only buys COACH. A parent who wants everything buys PREMIUM (COACH + AI addon). The quantity-based session price lets parents right-size their plan without ScoreLab having to maintain a separate Stripe price for every session count (which would be unmanageable). The flat rollover cap (max 2 sessions carried forward, regardless of tier or sessionsPerMonth) gives parents flexibility without creating unbounded liability for ScoreLab.

## Tradeoffs

- **Five tiers instead of four** adds one more card to the pricing page and one more branch in `tierFromPriceIds`. Acceptable complexity.
- **PREMIUM uses two Stripe line items** (session quantity + AI addon flat). The webhook handler must derive the tier from the combination of price IDs present, not a single price ID. Implemented in `tierFromPriceIds()`.
- **Rollover cap requires tracking** `sessionsRemaining` in the database across billing cycles. The webhook `subscription.updated` handler recalculates this on every renewal: `sessionsRemaining = min(sessionsRemaining, 2) + newMonthSessions`. Session vintage (subscription vs. purchased, which month they came from) is intentionally not tracked — the bank is a flat integer.
- **One-time session purchases** use a separate Stripe one-time price (`STRIPE_PRICE_ID_SESSION_ONETIME`). Sessions are added to the same `sessionsRemaining` bank immediately on payment confirmation.
- **Mid-month session count changes** are deferred to a backlog issue (#14). V1 only allows the session count to be set at checkout or changed at the next billing cycle.

## Pricing Summary

| Tier | Price | Stripe price IDs used |
|---|---|---|
| FREE | Free | none |
| CORE | $20/mo flat | STRIPE_PRICE_ID_CORE |
| AI | $35/mo flat | STRIPE_PRICE_ID_AI |
| COACH | $30 × sessions/mo | STRIPE_PRICE_ID_SESSION (quantity) |
| PREMIUM | ($30 × sessions) + $25/mo | STRIPE_PRICE_ID_SESSION + STRIPE_PRICE_ID_PREMIUM_AI |
