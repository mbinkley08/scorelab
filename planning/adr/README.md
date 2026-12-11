# Architecture Decision Records — ScoreLab

All significant architectural and design decisions are recorded here. One file per decision.

Two levels:
- **Top-level ADRs** (this folder) — system-level decisions: technology choices, service design, infrastructure
- **Coding ADRs** (`coding/` subfolder) — implementation-level decisions: algorithm choices, library selection, data model patterns

---

## Index

### Top-Level ADRs

| # | Title | Status | Date |
|---|---|---|---|
| [ADR-001](ADR-001-video-hosting.md) | Video Hosting: Cloudflare Stream vs. S3 + CloudFront | Accepted | 2026-04-19 |
| [ADR-002](ADR-002-frontend-hosting.md) | Frontend Hosting: Vercel vs. AWS ECS Fargate | Accepted | 2026-04-19 |
| [ADR-003](ADR-003-teams-scheduling.md) | Live Session Scheduling: Microsoft Graph API vs. Manual Teams Links | Accepted | 2026-04-19 |
| [ADR-004](ADR-004-stripe-pricing-model.md) | Stripe Subscription Pricing Model: COACH tier, quantity-based sessions, rollover cap | Accepted | 2026-04-21 |
| [ADR-005](ADR-005-cron-job-mechanism.md) | Cron Job Mechanism: Vercel Cron Jobs | Accepted | 2026-04-21 |
| [ADR-006](ADR-006-student-auth-model.md) | Student Authentication Model: Google OAuth only, parent-initiated account linking | Accepted | 2026-04-21 |
| [ADR-007](ADR-007-rds-public-access.md) | Public RDS in Phase 0 — Vercel connectivity tradeoff, replace with PgBouncer before launch | Accepted | 2026-05-03 |
| [ADR-008](ADR-008-shared-content-service.md) | Extract skills/question bank into a shared Content Service (Atlas) | Accepted | 2026-07-25 |

### Coding ADRs

| # | Title | Status | Date |
|---|---|---|---|
| [ADR-C001](coding/ADR-C001-optimistic-db-update-in-billing-actions.md) | Optimistic DB update in billing actions — don't wait for webhook | Accepted | 2026-04-21 |
| [ADR-C002](coding/ADR-C002-build-subscription-items-delete-all-add-new.md) | buildSubscriptionItems: delete all existing items, add new ones | Accepted | 2026-04-21 |
| [ADR-C003](coding/ADR-C003-parent-level-stripe-customer.md) | Parent-level Stripe customer shared across student subscriptions | Accepted | 2026-04-22 |
| [ADR-C004](coding/ADR-C004-free-tier-downgrade-cancel-at-period-end.md) | FREE tier downgrade via cancel_at_period_end | Accepted | 2026-04-22 |
| [ADR-C005](coding/ADR-C005-lazy-gmail-to-googleid-backfill.md) | Lazy gmail → googleId backfill on first student sign-in | Accepted | 2026-05-02 |
| [ADR-C006](coding/ADR-C006-session-pack-quantity-in-metadata.md) | Store session pack quantity in Stripe Checkout metadata | Accepted | 2026-05-02 |
| [ADR-C007](coding/ADR-C007-immutability-triggers-with-coppa-purge-opt-in.md) | Immutability triggers with a transaction-scoped COPPA purge opt-in | Accepted | 2026-11-28 |
| [ADR-C008](coding/ADR-C008-node-redis-fail-open-atlas-cache.md) | node-redis client with a fail-open Atlas cache | Accepted | 2026-11-29 |
| [ADR-C009](coding/ADR-C009-ci-dependency-audit-gate.md) | CI dependency audit gate: production-only, fail on high | Accepted | 2026-12-10 |
| [ADR-C010](coding/ADR-C010-scoped-override-for-pinned-transitive-vulnerability.md) | Scoped npm override for a pinned vulnerable transitive dependency | Accepted | 2026-12-10 |

---

## Pending Decisions (not yet written as ADRs)

| Decision | Target phase | Notes |
|---|---|---|
| Recharts vs. alternative charting library | Phase 3 | Evaluate at analytics implementation |
| OpenAI TTS vs. AWS Polly for voice | Phase 4 | Confirmed direction is OpenAI TTS; write ADR before implementation |
