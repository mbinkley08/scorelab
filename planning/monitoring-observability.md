# Monitoring & Observability — ScoreLab

---

## Philosophy

ScoreLab is a solo-operated platform. Monitoring needs to be practical and actionable — not a dashboard that looks impressive and gets ignored. Every alert must be worth waking up for. Every log must be searchable when something goes wrong.

Two questions drive every observability decision:
1. Will this tell me the platform is broken before a user does?
2. When something breaks, will this tell me where and why?

---

## Logging

### Strategy

All services emit structured JSON logs. Free-text log messages are not searchable at scale. Every log line is a JSON object with consistent fields so CloudWatch Insights queries work reliably.

**Standard fields on every log line:**

```json
{
  "timestamp": "2026-04-19T14:32:00.000Z",
  "level": "info | warn | error",
  "service": "nextjs | ai-service",
  "requestId": "uuid",
  "userId": "cuid (if authenticated)",
  "route": "/api/tests/attempt/submit",
  "message": "Human-readable description"
}
```

`userId` is included for audit trail purposes. Student profile IDs and parent user IDs are logged as opaque identifiers — no names, no email addresses, no DOBs in logs.

### What Is Logged

| Event | Level | Fields |
|---|---|---|
| Incoming API request | `info` | method, route, userId, duration |
| Outgoing response | `info` | status code, duration |
| Auth events (sign-in, sign-out, sign-up) | `info` | userId, event type |
| Subscription change | `info` | userId, old tier, new tier, Stripe event type |
| Test attempt submitted | `info` | userId, studentProfileId, testId, attemptType, score |
| AI session started | `info` | userId, studentProfileId, sessionId |
| AI session turn | `info` | sessionId, inputTokens, outputTokens, costCents, topicLockTriggered |
| AI session ended | `info` | sessionId, totalCostCents, turnCount |
| Rate limit hit | `warn` | userId, studentProfileId, limitType (daily/monthly) |
| Immutability violation attempt | `error` | userId, model, operation — this should never happen in production |
| Stripe webhook received | `info` | eventType, webhookId |
| Stripe webhook signature failure | `error` | — no payload logged |
| Unhandled exception | `error` | error message, stack trace |

### What Is Never Logged

- Message body content
- Student answer content
- Student or parent names, email addresses, dates of birth
- Payment card data of any kind
- JWT tokens, session cookies, API keys
- Anthropic or OpenAI API keys
- Full Stripe webhook payloads (contain customer PII)
- Claude prompt content or response content (contains student interaction data)

If a future debug need arises that seems to require logging sensitive content, the answer is to build a targeted, time-limited debug mode with explicit data masking — not to loosen the logging rules.

### Implementation

**Next.js:** Pino (fast, JSON-native, low overhead in serverless functions). Configured in a shared `lib/logger.ts` module imported by all API routes and server actions.

**Python/FastAPI:** `structlog` with JSON renderer. Configured at application startup; all log calls go through the structlog context.

**Destination:** CloudWatch Logs. Pino ships logs to stdout; ECS/Vercel captures stdout and forwards to CloudWatch. Log groups:
```
/scorelab/nextjs/production
/scorelab/nextjs/staging
/scorelab/ai-service/production
/scorelab/ai-service/staging
```

**Retention:** 30 days for production logs; 7 days for staging.

---

## Error Tracking — Sentry

Sentry captures unhandled exceptions and surfaced errors in both services. CloudWatch logs tell you something happened; Sentry tells you exactly what it was, where in the code, and how many times.

### Configuration

**Next.js:** `@sentry/nextjs` — configured in `sentry.client.config.ts` and `sentry.server.config.ts`. Source maps are uploaded during the build so stack traces show the original TypeScript source, not minified output.

**Python:** `sentry-sdk` with FastAPI integration — auto-captures unhandled exceptions.

### PII Scrubbing Rules

Sentry is configured to scrub the following fields from all events before transmission:

```
email, password, token, cookie, authorization, x-internal-api-key,
studentName, parentName, dateOfBirth, messageBody, answerContent
```

These are configured in the Sentry SDK's `denyUrls`, `beforeSend`, and `ignoreErrors` options. A Sentry event should never contain user-identifiable information beyond an opaque user ID.

### Alert Rules

| Condition | Alert |
|---|---|
| New error type seen for the first time | Email immediately |
| Error rate > 10 events in 1 hour | Email immediately |
| Any `error` level event from immutability violation | Email immediately — this indicates a code bug that must be fixed |
| Unhandled exception in Stripe webhook handler | Email immediately |

---

## Uptime Monitoring

External uptime monitoring checks the platform from outside the AWS network. A CloudWatch alarm that the ECS task is healthy does not catch a broken Vercel deployment or a DNS misconfiguration. An external check does.

**Tool:** Betterstack (free tier covers the need; provides email + SMS alerting).

**Checks:**

| Endpoint | Check interval | Alert if down |
|---|---|---|
| `https://scorelab.com` | 1 minute | > 2 consecutive failures (2 min) |
| `https://scorelab.com/api/health` | 1 minute | > 2 consecutive failures |
| `https://ai.scorelab.com/health` | 1 minute | > 2 consecutive failures |

**Health check endpoints:**

`GET /api/health` (Next.js) — returns 200 with:
```json
{
  "status": "ok",
  "db": "ok | error",
  "redis": "ok | error",
  "timestamp": "ISO timestamp"
}
```
Checks database connectivity (simple `SELECT 1` via Prisma) and Redis connectivity (`PING`). Returns 503 if either dependency is unreachable. Does not expose version information or internal details.

A Redis 503 here is still right, even though the Atlas cache fails open (ADR-C008). Fail-open only covers Atlas content reads. In-flight test answers are staged in Redis, so Redis being down is a real outage for test-taking and should page. The health check doesn't call Atlas, so a 1-minute uptime ping doesn't add load to a shared service. Atlas availability should be monitored on the Atlas side (its own health check and uptime monitor).

`GET /health` (Python service) — returns 200 with:
```json
{ "status": "ok" }
```
Simple liveness check only — the Python service has no persistent dependencies to check.

---

## CloudWatch Metrics & Alarms

### Infrastructure Alarms

| Metric | Threshold | Action |
|---|---|---|
| RDS CPU utilization | > 80% for 5 minutes | Email alert |
| RDS free storage | < 2GB | Email alert |
| RDS connection count | > 80% of `max_connections` | Email alert |
| ElastiCache memory usage | > 80% | Email alert |
| ECS task desired vs. running | Running < Desired | Email alert (task has crashed) |
| ECS CPU utilization | > 80% for 10 minutes | Email alert (consider scaling) |
| ALB 5xx error rate | > 1% over 5 minutes | Email alert |
| ALB target response time p95 | > 5 seconds | Email alert |

### Application Alarms (Custom Metrics)

The Next.js app publishes custom CloudWatch metrics via the AWS SDK at key events.

| Metric | Namespace | Unit | What it tells you |
|---|---|---|---|
| `AiSessionsStarted` | `ScoreLab/AI` | Count | Volume of AI sessions |
| `AiSessionCostCents` | `ScoreLab/AI` | Count | Running daily AI cost |
| `TopicLockTriggered` | `ScoreLab/AI` | Count | Guardrail activity |
| `RateLimitHit` | `ScoreLab/AI` | Count | Users hitting rate limits |
| `TestAttemptSubmitted` | `ScoreLab/Tests` | Count | Assessment activity |
| `SubscriptionCreated` | `ScoreLab/Billing` | Count | New paying users |
| `SubscriptionCanceled` | `ScoreLab/Billing` | Count | Churn |
| `EuUserCount` | `ScoreLab/Compliance` | Count | Running total of EU-based paying users — GDPR trigger at 25 |

**AI cost alarm — the most important operational alert:**

```
Alarm: DailyAiCostExceeded
Metric: Sum of AiSessionCostCents over 24 hours
Threshold: $50/day (500 cents * 100 = $5,000 cents — adjust as user base grows)
Action: Email immediately
```

This alarm fires before a runaway cost situation becomes a significant financial problem. The threshold is adjusted upward as the user base grows and daily AI usage becomes predictable.

**Topic-lock abuse alarm:**

```
Alarm: TopicLockAbuse
Metric: TopicLockTriggered for a single studentProfileId, > 10 in 1 hour
Action: Email with studentProfileId — review manually, consider temporary session suspension
```

**EU user threshold alarm (GDPR compliance trigger):**

```
Alarm: EuUserThresholdApproaching
Metric: EuUserCount >= 10
Action: Email — EU users are present; monitor heading toward GDPR review threshold

Alarm: EuUserThresholdReached
Metric: EuUserCount >= 25
Action: Email immediately — GDPR compliance review required before accepting
         additional EU sign-ups. See legal-compliance.md for required actions.
```

---

## AI-Specific Monitoring

AI sessions have a cost dimension that standard web request monitoring does not cover. Every AI turn logs to both CloudWatch and the `aiSessionMessages` table in PostgreSQL.

### Cost Dashboard (Admin)

A section of the admin dashboard displays:
- Today's AI API cost (sum of `estimatedCostCents` in `aiSessions` started today)
- This week's AI API cost
- This month's AI API cost vs. projected monthly
- Top 10 students by AI session cost this month (anomaly detection)
- Average cost per AI session

This is not a monitoring tool — it is a business intelligence view. The CloudWatch alarm handles the "something is wrong" alert; this view handles "how are we tracking against budget."

### Session Anomaly Detection

The following patterns are flagged for manual review (logged to CloudWatch, visible in admin dashboard):

| Pattern | Definition | Response |
|---|---|---|
| High-volume single session | Single session > 60 turns | Log + flag; may indicate a student running a very long session or a runaway loop |
| Rapid session creation | Student starts > 5 sessions in 1 hour | Log + flag; rate limiting should prevent this, but a bug could allow it |
| High topic-lock rate | > 30% of turns in a session trigger topic-lock | Flag for review; student may be frustrated or attempting systematic bypass |

---

## Defining "Healthy"

The platform is healthy when all of the following are true simultaneously:

| Signal | Healthy threshold |
|---|---|
| Uptime (scorelab.com) | 99.9% over 30 days |
| API p95 response time | < 1 second |
| AI session turn p95 response time | < 6 seconds (Claude + TTS has inherent latency) |
| Error rate (5xx) | < 0.1% of requests |
| ECS task restarts | 0 in last 24 hours |
| RDS CPU | < 60% sustained |
| Active CloudWatch alarms | 0 in ALARM state |
| Daily AI cost | Within 20% of projected based on active user count |
| Sentry new error types | 0 in last 24 hours |

These thresholds are reviewed and adjusted after each phase launch as real usage data informs what "normal" looks like.

---

## Incident Response

ScoreLab is a solo-operated platform. Incident response is simple by necessity.

### Severity Levels

| Severity | Definition | Response time |
|---|---|---|
| P1 | Platform is down (uptime alert fires); payment processing broken; data loss possible | Immediate — drop everything |
| P2 | Key feature broken (AI tutor 500s; test submission failing); significant error rate spike | Within 1 hour |
| P3 | Minor feature degraded; single user affected; non-critical error | Within 24 hours |

### P1 Response Checklist

1. Check Betterstack — is the outage confirmed external (not a false positive)?
2. Check CloudWatch ECS — is the task running? How many restarts in the last hour?
3. Check Sentry — what is the error? What changed recently (last deploy)?
4. Check RDS — is the database reachable? CPU/connections normal?
5. If a recent deployment caused it: roll back via Vercel (one-click for Next.js) or redeploy previous ECS image
6. If the database is unreachable: follow the RDS recovery runbook in `documentation.md`
7. Communicate status — update a status page (Betterstack includes one) so users know there's a known issue

### Post-Incident

After every P1 and P2 incident, write a brief post-mortem:
- What broke
- Why it broke
- How it was detected (alert vs. user report)
- How it was fixed
- What changes prevent recurrence

Post-mortems live in `planning/incidents/` as dated markdown files. They are not blame documents — they are learning artifacts.
