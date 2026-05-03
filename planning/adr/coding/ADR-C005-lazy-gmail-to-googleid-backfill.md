# ADR-C005 — Lazy gmail → googleId backfill on first student sign-in
**Date:** 2026-05-02
**Status:** Accepted

## Decision

Store the parent-entered Gmail address on `StudentProfile.gmail` during student setup. Resolve the student's actual Google account ID (`googleId`) lazily on their first sign-in by matching the authenticated email against the stored `gmail` value, then writing `googleId` back to the row.

## Context

Students authenticate via Google OAuth. Google identifies accounts by an opaque numeric ID (`providerAccountId` in NextAuth, stored as `googleId`). Parents know their student's Gmail address — they don't know (and have no practical way to find) the underlying Google account ID.

This creates a bootstrapping problem: the parent creates the student profile before the student has ever signed in. Without a `googleId`, the auth callback can't match the signing-in student to their profile.

## Alternatives Considered

**Google People API — resolve googleId from email at setup time:** Query Google's People API with the student's email address to get the `googleId` during parent sign-up. Rejected: requires an additional OAuth scope that broadens the app's permission request, adds a dependency on an external API that could fail or rate-limit at onboarding time, and is unnecessary complexity for a problem that solves itself on first sign-in.

**Require the student to complete their own setup:** Send the student a link to confirm their account and let that flow capture the `googleId`. Rejected: adds friction, requires email deliverability to the student (a minor who may not read email), and introduces a pending/confirmed account state that complicates the data model.

**Parent signs in as the student to capture googleId:** Have the parent use the student's Google credentials to initiate a one-time auth flow that captures the `googleId`. Rejected: terrible UX. Parents should not need their student's password.

## Reasoning

The `googleId` is only knowable after the student authenticates with Google. That authentication happens naturally on first sign-in. Storing the Gmail address and backfilling the `googleId` at that moment is a zero-friction solution — the parent sees no complexity, the student sees no extra step, and the backfill is a single `UPDATE` query that happens once per student lifetime.

All subsequent sign-ins use the `googleId` directly. After the first sign-in the `gmail` column becomes a human-readable backup reference rather than the auth lookup key.

## Tradeoffs

If the parent enters the wrong Gmail address, the student cannot sign in — the `googleId` lookup will miss, and the `gmail` fallback will also miss (different email). The fix is the parent updating the Gmail address from account settings. This is a real edge case but acceptable: the parent enters the email, they can correct it. The alternative (asking parents to look up a Google account ID) is not a real alternative.

The `gmail` field stays on the row permanently after `googleId` is populated. It serves no auth purpose after first sign-in but is useful as a human-readable identifier when displaying student info to the parent.
