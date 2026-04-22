---
# ADR-C003 — Parent-level Stripe customer shared across student subscriptions
**Date:** 2026-04-22
**Status:** Accepted

## Decision

All Stripe subscriptions for students under the same parent are attached to a single Stripe customer record representing the parent. When a parent's first student subscribes, Stripe creates a customer. Every subsequent student subscription for that parent reuses the same Stripe customer ID.

## Context

ScoreLab supports parents with multiple students. Each student has their own `Subscription` row and their own Stripe subscription (separate billing line items, separate renewal dates, separate tier management). But the payment method and billing contact belong to the parent — not to any individual student. Stripe models this as a `Customer` object.

The question was: one Stripe customer per parent, or one per student?

## Alternatives Considered

**One Stripe customer per student:** Each student would have an entirely independent Stripe customer with their own saved payment method. The parent would have to enter a credit card once per student. Subscription management would be completely isolated.

## Reasoning

One customer per parent is simpler for the parent (enter payment info once), cleaner in the Stripe dashboard (one customer = one family), and matches the real-world model (the parent is the paying entity, not the student). Multiple subscriptions under one customer is a standard Stripe pattern.

## Tradeoffs

Sharing a customer ID means the `stripeCustomerId` is stored redundantly — every student's `Subscription` row stores the same parent customer ID. This is intentional: the denormalization avoids a join and keeps each subscription row self-contained for webhook processing. The `findParentStripeCustomer` function handles the "find the existing customer if any" lookup when creating new student subscriptions.
