# ADR-C002 — buildSubscriptionItems: Delete All Existing Items, Add New Ones
**Date:** 2026-04-21
**Status:** Accepted

## Decision

When changing a Stripe subscription's tier, the `buildSubscriptionItems` function deletes all existing subscription items and adds the complete set for the new tier. It does not attempt to identify which items to keep and which to replace.

## Context

Stripe subscriptions have one or more line items (prices × quantities). Changing tiers requires swapping from one set of prices to another. For example: PREMIUM (AI add-on price + session price) → CORE (just the core price) requires removing two items and adding one new one.

## Alternatives Considered

**Diff the existing items against the target set:** For each existing item, check if its price exists in the target tier. Keep matching prices, delete non-matching ones, add new ones. More complex logic, harder to test, and prone to edge cases when a price appears in multiple tiers.

## Reasoning

The delete-all-add-new pattern is simpler, easier to reason about, and impossible to get wrong for a missed edge case. The result is always exactly the correct set of items for the target tier, regardless of what the current items are.

Stripe processes all item changes in a single subscription update call — the array of changes is atomic. There is no partial state where some old items are deleted but new ones haven't been added yet.

## Tradeoffs

If a price ID appears in both the old and new tier (hypothetically, if two tiers ever share a price), the item is deleted and re-added rather than kept in place. This causes Stripe to treat it as a new item, which may affect proration calculations. In ScoreLab's current tier structure, no price ID is shared across tiers, so this is not a practical concern.
