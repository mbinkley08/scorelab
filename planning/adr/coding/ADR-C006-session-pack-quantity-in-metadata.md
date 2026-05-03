# ADR-C006 — Store session pack quantity in Stripe Checkout metadata
**Date:** 2026-05-02
**Status:** Accepted

## Decision
Store the session pack `quantity` as a string in the Stripe Checkout session's `metadata` field at checkout creation time. The webhook handler reads it directly from `session.metadata.quantity` rather than retrieving it from the Stripe API.

## Context
When a `checkout.session.completed` webhook fires for a `mode: "payment"` session, the payload does not include line item details by default. To know how many sessions were purchased, there are two options: store the quantity in metadata at creation time, or call `stripe.checkout.sessions.retrieve(session.id, { expand: ['line_items'] })` inside the webhook handler.

## Alternatives Considered
**Expand line_items in webhook handler:** Call `stripe.checkout.sessions.retrieve` with `expand: ['line_items']` to get the quantity directly from Stripe. Authoritative, but adds a network round-trip and latency to every session pack webhook, and requires handling API errors inside a webhook that must respond quickly.

## Reasoning
Metadata is the established Stripe pattern for passing context through the checkout flow — it is already used to carry `studentProfileId`. Extending it to include `quantity` is consistent with that pattern. The quantity was validated and clamped to 1–5 before the checkout was created, so the metadata value is trustworthy. No additional API call is needed.

## Tradeoffs
If a webhook is replayed for a session where metadata was somehow missing or corrupted, the handler silently no-ops rather than re-fetching the ground truth from Stripe. This is acceptable because the failure mode is a missed increment (recoverable by customer support) rather than a double-increment (harder to undo).
