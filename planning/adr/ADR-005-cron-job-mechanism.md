# ADR-005 — Cron Job Mechanism: Vercel Cron Jobs
**Date:** 2026-04-21
**Status:** Accepted

## Decision

Scheduled background jobs in ScoreLab run as Vercel Cron Jobs, invoking internal Next.js API routes on a defined schedule.

## Context

The low-session balance notification (alert parents when >2 sessions remain with 10 days left in the billing cycle) is the first scheduled task in the system. The choice made here sets the pattern for all future scheduled work. Three options were on the table.

## Alternatives Considered

**AWS EventBridge Scheduler → Lambda:** Industry-standard for scheduled tasks in an AWS environment. Reliable and decoupled from the application layer. But it introduces a new Lambda function, a new IAM role, and a new EventBridge rule for each scheduled job — all provisioned and maintained via Terraform. For a small platform at early scale, the operational overhead is disproportionate to the task.

**GitHub Actions scheduled workflows:** Free and requires no new infrastructure. But GitHub Actions is a CI/CD tool, not a job runner — scheduled workflows are deprioritized under heavy load, have no retry guarantees, and are difficult to monitor in production. Not appropriate for customer-facing tasks.

**Vercel Cron Jobs:** Invoke a Next.js API route on a cron schedule. Configured in `vercel.json`. Included in the Vercel Pro plan already in use. No new infrastructure, no new AWS services, no new IAM policies. The cron job calls an existing API route with the same auth, logging, and error handling patterns already in place.

## Reasoning

The cron job is lightweight: run a database query, send emails for matching users. That logic lives naturally in a Next.js API route alongside the rest of the billing logic. Vercel Cron Jobs invoke that route on schedule with no additional infrastructure to provision or maintain. Since we are already on Vercel Pro, there is no additional cost.

The query targets all users where `sessionsRemaining > 2` and the billing period end is within 10 days — regardless of subscription tier, since any tier can hold purchased one-off sessions.

## Tradeoffs

- **Coupled to Vercel:** If we ever move the Next.js app off Vercel, cron jobs move too. Acceptable given the Vercel commitment already made in ADR-002.
- **No retry on failure:** Vercel Cron Jobs do not retry on non-2xx responses. The API route must be idempotent and should log failures to CloudWatch via structured logging. A missed notification is not catastrophic — it fires again the next day.
- **Vercel execution time limit:** Cron job invocations are subject to Vercel's function timeout (60s on Pro). The session check query must be efficient. Paginate if user volume grows large enough to risk a timeout.
- **Security:** The cron endpoint must be protected. Vercel sets a `Authorization: Bearer <CRON_SECRET>` header on every cron invocation. The API route must validate this header and reject all other callers.
