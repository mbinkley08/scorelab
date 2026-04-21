# Vercel Cron Jobs

**Related issues:** #17 (low-session balance notification)
**ADR:** ADR-005

---

## ELI5

A Vercel Cron Job is a timer that tells Vercel: "at this time every day, call this URL in my app." That's it. You write a normal API route, and Vercel hits it on a schedule.

---

## Core Concepts

**Configuration** — defined in `vercel.json` at the repo root:

```text
{
  "crons": [
    {
      "path": "/api/cron/session-balance-alert",
      "schedule": "0 14 * * *"
    }
  ]
}
```

The `schedule` field is a standard cron expression. `0 14 * * *` = every day at 14:00 UTC (9:00 AM ET). Vercel executes in UTC — always convert your target time zone.

**The route is a normal API route** — there is nothing special about it. Vercel just hits it via HTTP POST on the schedule. The route handles the request and returns a response.

**Availability** — Vercel Cron Jobs require the Pro plan or higher. ScoreLab is on Vercel Pro (ADR-002).

---

## Security — CRON_SECRET

Anyone who knows the cron route URL can call it. Vercel protects this by injecting an `Authorization` header on every cron invocation:

```text
Authorization: Bearer <CRON_SECRET>
```

`CRON_SECRET` is set as a Vercel environment variable. The cron route must validate this header before executing any logic:

```text
export async function POST(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response('Unauthorized', { status: 401 })
  }
  // ... safe to proceed
}
```

If the header is missing or wrong, return 401 and do nothing. No exceptions.

Add `CRON_SECRET` to `.env.example` with a generation instruction (`openssl rand -base64 32`).

---

## Idempotency Requirement

Vercel Cron Jobs **do not retry on failure**. But the same route could be called twice in edge cases (deployment overlap, manual trigger during testing). Every cron route must be safe to run more than once for the same logical period.

For the session balance alert:

- Option A: Store a `lastNotifiedAt` timestamp on the subscription row; skip users notified in the last 23 hours
- Option B: Check at query time that the user hasn't been notified today (simpler if using a dedicated `notificationLog` table)
- Option C (simplest for V1): The email itself is idempotent enough — a parent getting the same low-session warning twice in a day is annoying but not harmful. Log instead of block.

Decision is deferred to implementation. Start with Option C and upgrade if users complain.

---

## Limitations

| Limitation | Details |
|---|---|
| No retry | Non-2xx response is logged; Vercel does not retry. Log failures to CloudWatch. |
| Execution timeout | 60 seconds on Vercel Pro. Keep the DB query efficient; paginate if user count grows large. |
| UTC only | Schedules are in UTC. Convert your target local time before setting the cron expression. |
| Vercel-coupled | Cron jobs are part of the Vercel deployment. If the app ever moves off Vercel, cron jobs move too (see ADR-005 tradeoffs). |

---

## Project Bourne Usage

Used for the low-session balance notification (#17): a daily cron job queries for users where `sessionsRemaining > 2` and `currentPeriodEnd` is within 10 days, then sends an email to the parent. Configured in `vercel.json`; protected by `CRON_SECRET`. Applies to all subscription tiers since one-off session purchases go into the same `sessionsRemaining` bank.
