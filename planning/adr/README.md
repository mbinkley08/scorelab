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

### Coding ADRs

| # | Title | Status | Date |
|---|---|---|---|
| — | *(none yet)* | | |

---

## Pending Decisions (not yet written as ADRs)

| Decision | Target phase | Notes |
|---|---|---|
| Recharts vs. alternative charting library | Phase 3 | Evaluate at analytics implementation |
| OpenAI TTS vs. AWS Polly for voice | Phase 4 | Confirmed direction is OpenAI TTS; write ADR before implementation |
| Stripe pricing tier names and amounts | Phase 0 | Business decision; write ADR when finalized |
