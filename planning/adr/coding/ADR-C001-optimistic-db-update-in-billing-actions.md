# ADR-C001 — Optimistic DB Update in Billing Actions (Don't Wait for Webhook)
**Date:** 2026-04-21
**Status:** Accepted

## Decision

Billing server actions (`changeTier`, `updateSessionCount`) update the database immediately after a successful Stripe API call. They do not wait for the `customer.subscription.updated` webhook to arrive before updating the database. The webhook confirms and corrects idempotently — it is not the primary update mechanism.

## Context

The billing page (server component) re-renders on redirect after a form action. If the action only calls Stripe and then returns, the DB still has the old state when the page re-renders — the user sees no change despite a successful Stripe call.

Two options: (1) have the action update the DB, or (2) have the action wait for the webhook to arrive before redirecting.

## Alternatives Considered

**Wait for webhook confirmation before redirecting:** Would require polling the DB until the webhook arrives and updates it — fragile, adds latency, and fails entirely in local development without Stripe CLI forwarding. Not viable.

**Rely entirely on webhook for DB updates:** Page would re-render with stale data. User sees no change. Confusing UX. Also breaks completely in local dev.

## Reasoning

Actions are the source of truth for the DB state. The webhook is an idempotency layer — it can re-apply the same update if the action's DB write failed, or catch cases where the action succeeded but the DB write did not. The pattern is:

- Action: calls Stripe API → updates DB → redirects
- Webhook: receives event → updates DB (same fields, same values) → no-ops if already up to date

This is the same pattern used by most Stripe integrations that don't have a persistent event queue.

## Tradeoffs

If the Stripe API call succeeds but the action's DB write fails, the DB is out of sync with Stripe until the webhook arrives and corrects it. This is acceptable — the window is short (webhook arrives in seconds), and the webhook handler is idempotent. The alternative (waiting for the webhook) is worse in every dimension.
