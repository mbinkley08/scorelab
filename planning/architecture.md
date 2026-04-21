# Architecture — ScoreLab

---

## System Overview

ScoreLab is a two-service system backed by a relational database, a cache layer, and a set of managed external services. The Next.js application handles all user-facing routes and all API logic. The Python/FastAPI service handles all AI operations. Services communicate over HTTP. No service shares code with another.

```
┌──────────────────────────────────────────────────────────────────┐
│                           CLIENT                                 │
│            Next.js App Router (React, TypeScript)                │
│         Server Components + Client Components (Vite-free,        │
│                    built into Next.js)                           │
└──────────────────────────┬───────────────────────────────────────┘
                           │ HTTPS
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│                      NEXT.JS APP                                 │
│              App Router + API Routes (Node.js)                   │
│                                                                  │
│  - Auth (NextAuth.js + Google OAuth2 + COPPA DOB gate)           │
│  - Parent + student account management                           │
│  - Subscription management (Stripe)                              │
│  - Test delivery engine (diagnostic + practice)                  │
│  - Video library (browse, gate, play)                            │
│  - Async messaging (immutable)                                   │
│  - Scheduling (Teams link generation)                            │
│  - Analytics + progress graphs                                   │
│  - Admin + tutor dashboards                                      │
│  - Proxies AI Voice Tutor requests to Python service             │
└──────┬──────────────────────────────────────┬────────────────────┘
       │                                      │
       │ Prisma / SQL                         │ HTTP (internal only)
       ▼                                      ▼
┌──────────────────┐             ┌────────────────────────────────┐
│   PostgreSQL     │             │       PYTHON / FASTAPI         │
│   (Primary DB)   │             │         AI SERVICE             │
│                  │             │                                │
│  - users         │             │  - AI Voice Tutor sessions     │
│  - students      │             │  - Claude API integration      │
│  - subscriptions │             │  - Topic-lock guardrail        │
│  - questions     │             │  - Teaching-mode guardrail     │
│  - test attempts │             │  - Prompt caching              │
│  - answers       │             │  - OpenAI TTS integration      │
│  - messages      │             │  - Per-session cost logging    │
│  - videos        │             │  - Rate limit enforcement      │
│  - sessions      │             │  - Complex analytics queries   │
│  - ai_sessions   │             └──────────────┬─────────────────┘
└──────────────────┘                            │
       ▲                                        │ HTTPS
┌──────┴───────────┐                    ┌───────┴──────────────────┐
│     Redis        │                    │     External AI APIs     │
│   (Cache)        │                    │                          │
│                  │                    │  Anthropic (Claude)      │
│  - Sessions      │                    │  OpenAI TTS              │
│  - Rate limits   │                    └──────────────────────────┘
│  - Question bank │
│    cache         │        ┌──────────────────────────────────────┐
│  - Analytics     │        │      External Services               │
│    result cache  │        │                                      │
└──────────────────┘        │  Google OAuth2 (auth)                │
                            │  Stripe (billing + subscriptions)    │
                            │  Microsoft Teams (scheduling)        │
                            │  Cloudflare Stream (video storage)   │
                            └──────────────────────────────────────┘
```

---

## Services

### Next.js App

The entire user-facing product and the core backend. Owns all application logic except AI operations.

**Responsibilities:**
- All pages: marketing, auth, student, parent, tutor, admin
- All API routes: auth callbacks, Stripe webhooks, test delivery, messaging, scheduling, analytics, AI proxy
- Database access via Prisma (no raw SQL in application code)
- Session management via NextAuth.js (JWT in httpOnly cookie)
- Subscription gating enforced server-side on every protected route and API endpoint
- Proxies AI Voice Tutor requests to the Python service — the client never calls the Python service directly

**Key design decisions:**
- **App Router throughout** — no Pages Router. Server Components are the default; Client Components are used only where interactivity requires it (test delivery, AI session UI, charts, message compose)
- **Server Components for data-heavy pages** — analytics dashboards, video library, tutor dashboards render on the server; no loading spinners for static data
- **Client Components for interactive flows** — test delivery engine, AI Voice Tutor session, messaging UI, booking calendar
- **Prisma as the ORM** — all schema changes via migrations; no schema changes outside migration files
- **React Query (TanStack Query) for client-side data fetching** — server state lives in React Query, not in component state or Redux
- **No business logic in UI components** — data transformation, access control checks, and scoring logic live in API routes or server-side functions; components render and handle input only
- **TypeScript strict mode throughout** — no `any`, no escape hatches

**Port:** 3000 (local), served via ECS Fargate or Vercel in production

---

### Python / FastAPI AI Service

The intelligence layer. Owns everything involving the LLM and TTS. Not publicly accessible — only reachable by the Next.js app.

**Responsibilities:**
- AI Voice Tutor session: receive student input, build prompt with context, call Claude, return structured response
- TTS conversion: pass Claude's text response to OpenAI TTS, return audio
- Guardrail enforcement: topic-lock and teaching-mode are enforced in the system prompt; the service validates that guardrails are present before sending any request to Claude
- Per-session cost logging: calculate and log estimated token counts and cost per turn
- Complex analytics: any analytics query too expensive for the Next.js API layer (pandas/numpy aggregations, pattern detection across large answer datasets)

**Key design decisions:**
- **Stateless by design** — receives all context it needs in the request payload (student profile, enrolled subjects, diagnostic results, conversation history); no database access
- **Single LLM module** — all Claude API calls go through one internal module; swapping providers touches one file
- **System prompt is version-controlled** — prompt templates are files in the repo, not strings in code; changes are code changes tracked in git
- **Pydantic models for all I/O** — request and response schemas are typed; if Claude returns malformed output, the service returns a clean error, not garbage
- **Prompt caching required** — the system prompt (guardrails + subject context) is large and identical across sessions; cached at ~10% of normal token cost from day one

**Port:** 8000 (local), internal-only in production

---

## Route Structure (Next.js App Router)

```
app/
├── (marketing)/                # Public, unauthenticated
│   ├── page.tsx                # Landing page
│   └── pricing/page.tsx
├── (auth)/                     # Auth flows
│   ├── sign-in/page.tsx
│   └── sign-up/
│       ├── page.tsx            # Step 1: Google OAuth
│       ├── dob/page.tsx        # Step 2: DOB gate (COPPA)
│       └── student/page.tsx    # Step 3: Student profile + test enrollment
├── (app)/                      # Authenticated — parent/student
│   ├── dashboard/page.tsx
│   ├── tests/
│   │   ├── page.tsx            # Test enrollment overview
│   │   ├── [testId]/diagnostic/page.tsx
│   │   └── [testId]/practice/page.tsx
│   ├── results/[attemptId]/page.tsx
│   ├── progress/page.tsx       # Score graphs + domain breakdown
│   ├── videos/
│   │   ├── page.tsx            # Library browse
│   │   └── [videoId]/page.tsx  # Playback
│   ├── messages/page.tsx
│   ├── schedule/page.tsx
│   └── ai-tutor/page.tsx
├── (tutor)/                    # Authenticated — tutor role only
│   ├── dashboard/page.tsx      # Student roster + session prep
│   ├── students/[studentId]/page.tsx
│   ├── messages/page.tsx
│   └── content/page.tsx        # Video upload
├── (admin)/                    # Authenticated — admin role only
│   ├── users/page.tsx
│   ├── subscriptions/page.tsx
│   ├── content/page.tsx
│   └── metrics/page.tsx
└── api/
    ├── auth/[...nextauth]/route.ts
    ├── stripe/webhook/route.ts
    ├── tests/route.ts
    ├── tests/[testId]/attempt/route.ts
    ├── answers/route.ts
    ├── messages/route.ts
    ├── videos/route.ts
    ├── schedule/route.ts
    ├── analytics/route.ts
    ├── ai/session/route.ts     # Proxy to Python service
    ├── stripe/session-pack/route.ts  # One-time session pack checkout
    └── cron/session-balance-alert/route.ts  # Vercel Cron Job — low-session balance notification (CRON_SECRET protected)
```

**Middleware (`middleware.ts`):**
- Unauthenticated users accessing `(app)/`, `(tutor)/`, or `(admin)/` routes are redirected to `/sign-in`
- Authenticated users without the tutor role accessing `(tutor)/` routes get a 403
- Authenticated users without the admin role accessing `(admin)/` routes get a 403
- Subscription check for gated routes: users on Free tier accessing Core/AI/Premium content get an upgrade page
- All checks happen server-side in middleware — not just hidden in the UI

---

## Auth Architecture

```
1. User clicks "Sign in with Google"
2. NextAuth.js redirects to Google OAuth2 consent screen
3. Google redirects back to /api/auth/callback/google with auth code
4. NextAuth.js exchanges auth code for Google user profile
5. If new user: redirect to /sign-up/dob
6. DOB gate: if age < 18, show "Your parent or guardian must complete sign-up"
   and halt — the under-18 user cannot proceed
7. If age >= 18 (parent): continue to student profile creation
8. Parent creates student profile; selects test enrollment(s)
9. NextAuth.js creates JWT session; set as httpOnly cookie
10. All subsequent requests include the session cookie automatically
11. Middleware validates session on every protected route
```

**Session data stored in JWT:**
- `userId` — parent's user ID
- `role` — `parent`, `tutor`, or `admin`
- `subscriptionTier` — `free`, `core`, `ai`, or `premium`; refreshed on Stripe webhook events

**Why httpOnly cookie:** Same reasoning as Project Bourne — localStorage is accessible to JavaScript and vulnerable to XSS. httpOnly cookie is not. This is a security requirement, not a preference. Especially important here because sessions involve minor students' data.

---

## Data Model

All tables managed via Prisma migrations. No schema changes outside migration files.

```
users
├── id, email, googleId, name, role (PARENT | TUTOR | ADMIN)
├── createdAt, updatedAt
└── linked to: studentProfiles (if PARENT), subscriptions

studentProfiles
├── id, parentUserId, name, dateOfBirth, gradeLevel
├── createdAt, updatedAt
└── linked to: testEnrollments, testAttempts, messages, aiSessions

subscriptions
├── id, userId, tier (FREE | CORE | AI | COACH | PREMIUM)
├── stripeSubscriptionId, stripeCustomerId
├── status (ACTIVE | CANCELED | PAST_DUE)
├── sessionsPerMonth (nullable — COACH and PREMIUM only)
├── sessionsRemaining — shared bank for subscription sessions and one-off purchased sessions; at billing renewal, capped at flat 2 before new month's allocation is added; no tracking of session origin or vintage
├── currentPeriodEnd, createdAt, updatedAt
└── linked to: user

tests
├── id, name (ACT | SAT | ...), active, createdAt
└── linked to: testSections, testEnrollments

testSections
├── id, testId, name (MATH | ENGLISH | READING | SCIENCE | WRITING)
└── linked to: domains, questions

domains
├── id, testSectionId, name (e.g., "Fractions", "Punctuation")
└── linked to: questions

questions
├── id, testSectionId, domainId, questionType, body, explanation
├── difficulty (1-5), active, createdAt
└── linked to: answerChoices, studentAnswers

answerChoices
├── id, questionId, choiceLetter, body, isCorrect
└── linked to: question

testEnrollments
├── id, studentProfileId, testId, enrolledAt
└── diagnosticCompletedAt (null until diagnostic is done)

testAttempts
├── id, studentProfileId, testId
├── attemptType (DIAGNOSTIC | PRACTICE)
├── startedAt, completedAt
├── compositeSore (calculated on completion)
└── linked to: studentAnswers

studentAnswers
├── id, attemptId, questionId, selectedChoiceId
├── isCorrect, timeSpentSeconds
└── (no updatedAt — answers are immutable once submitted; written in one transaction at submission)

**Staged submission pattern:** While a test is in progress, the student's in-flight answers are held in Redis (key: `test-attempt:{attemptId}:answers`, TTL: 4 hours). The student can change any answer freely until they click Submit. On Submit, a single PostgreSQL transaction writes all answers to `studentAnswers`, calculates section and composite scores, and marks the `testAttempt` as completed. Nothing is written to `studentAnswers` until that transaction fires. Once written, answers are immutable — no UPDATE or DELETE permitted, enforced the same way as messages (Prisma middleware + database-level trigger). If the Redis key expires before submission (student abandons mid-test), the attempt is marked ABANDONED and no answers are stored. The student may start a new attempt.

videos
├── id, title, description, tutorUserId
├── testId (nullable), testSectionId (nullable), domainId (nullable)
├── cloudflareStreamId, durationSeconds
├── publishedAt, createdAt
└── linked to: videoViews

videoViews
├── id, videoId, studentProfileId, viewedAt, percentWatched

messages
├── id, threadId, senderUserId, studentProfileId
├── body, sentAt
└── NO updatedAt — immutable by design; no UPDATE or DELETE permitted
    (enforced via Prisma middleware + database-level trigger)

messageThreads
├── id, studentProfileId, subject, createdAt, lastMessageAt

scheduledSessions
├── id, studentProfileId, tutorUserId
├── scheduledAt, durationMinutes, teamsLink
├── status (SCHEDULED | COMPLETED | CANCELED)
├── tutorNotes (nullable, filled in post-session)
└── createdAt, updatedAt

aiSessions
├── id, studentProfileId, startedAt, endedAt
├── totalInputTokens, totalOutputTokens, estimatedCostCents
├── sessionStatus (ACTIVE | COMPLETED | RATE_LIMITED)
└── linked to: aiSessionMessages

aiSessionMessages
├── id, sessionId, role (USER | ASSISTANT)
├── textContent, ttsAudioUrl (nullable)
├── inputTokens, outputTokens, sentAt
└── topicLockTriggered (boolean — true if guardrail fired on this turn)
```

**Immutability enforcement for messages:**
- Prisma middleware intercepts any `update` or `delete` operation on the `messages` table and throws before reaching the database
- A database-level trigger (written in the migration) raises an exception on any `UPDATE` or `DELETE` on the `messages` table — two layers of protection
- This is documented in `security.md` as a compliance control

---

## AI Voice Tutor Architecture

```
1. Student submits input via AI Tutor UI (Client Component)
2. Next.js API route /api/ai/session receives the request
3. Next.js validates: session auth, subscription tier (AI or Premium), rate limit check via Redis
4. Next.js fetches session context from PostgreSQL:
   - Student's enrolled subjects
   - Diagnostic results (domain scores, identified gaps)
   - Current ai_session record (conversation history)
5. Next.js POSTs to Python service: /ai/session/turn
   Payload: { studentMessage, enrolledSubjects, diagnosticSummary, conversationHistory }
6. Python service builds the prompt:
   - System prompt (topic-lock + teaching-mode guardrails + subject context) — CACHED
   - Conversation history as messages array
   - New student message
7. Python service sends to Claude API; receives text response
8. Python service sends Claude's response text to OpenAI TTS; receives audio
9. Python service logs turn: tokens in/out, cost estimate, topicLockTriggered flag
10. Python service returns: { text, audioUrl, tokensUsed, topicLockTriggered }
11. Next.js stores the turn in aiSessionMessages
12. Next.js updates aiSessions with running token totals
13. Next.js returns response to client
14. Client displays text, plays audio
```

**Rate limiting (Redis):**
- Per-student per-day limit (e.g., 3 sessions/day)
- Per-student per-month limit (e.g., 30 sessions/month)
- Limits are configurable per subscription tier in environment config
- When a limit is hit, the API returns a clear message with reset time — not a generic 429

---

## Analytics Architecture

Analytics are served from PostgreSQL aggregation queries for most use cases. The Python service handles complex cross-session analysis if needed.

**Query patterns:**
- Score progression: `SELECT attemptType, completedAt, compositeScore FROM testAttempts WHERE studentProfileId = ? ORDER BY completedAt`
- Domain breakdown: `SELECT d.name, COUNT(*) filter(isCorrect) / COUNT(*) as accuracy FROM studentAnswers JOIN questions JOIN domains GROUP BY d.name`
- All queries are parameterized via Prisma raw queries or Prisma's query builder — no string interpolation

**Caching:** Analytics results for a student are cached in Redis with a short TTL (5 minutes). A new test attempt invalidates the cache for that student. This avoids re-running expensive aggregations on every dashboard visit.

**Charts rendered client-side:** The Next.js API route returns raw data; the browser renders charts using Recharts (React-native charting library, TypeScript-friendly, lightweight). No server-side chart rendering.

---

## Subscription Gating Architecture

Subscription enforcement is layered — UI hiding is cosmetic, server-side enforcement is the actual control.

```
Layer 1 — Middleware (Next.js middleware.ts):
  Checks session tier before the page renders.
  Free tier user hits /videos → sees upgrade page, never loads content.

Layer 2 — API Routes:
  Every API route that returns gated content checks tier before querying.
  A Free tier user calling /api/videos GET receives 403 with upgrade message.
  This is the real enforcement — a clever user bypassing the UI still hits this.

Layer 3 — Prisma query scope:
  Queries for gated content are written to only return data when the tier check passes.
  Belt-and-suspenders: even if a bug in Layer 2 lets the query run, scoped data limits exposure.
```

Subscription tier is stored in the JWT session and refreshed on every Stripe webhook event (subscription updated, canceled, payment failed). There is no polling — the webhook is the source of truth.

---

## Video Architecture

**Storage and delivery:** Cloudflare Stream (ADR pending; S3 + CloudFront is the fallback). Cloudflare Stream handles upload, transcoding (adaptive bitrate), and delivery via its built-in player or the Stream API.

**Upload flow:**
1. Tutor initiates upload from the content management UI
2. Next.js API route requests a signed upload URL from Cloudflare Stream
3. Client uploads directly to Cloudflare (bypasses the Next.js server — no large file proxying)
4. Cloudflare sends a webhook when processing is complete
5. Next.js receives the webhook and sets `publishedAt` on the video record

**Playback flow:**
1. Student navigates to a video
2. Next.js server component checks subscription tier (gating)
3. If permitted, server fetches a signed Cloudflare Stream playback URL (time-limited)
4. Signed URL is passed to the Cloudflare Stream player component
5. Video plays directly from Cloudflare's CDN — never from the Next.js server

**Why signed URLs:** Prevents subscribers from sharing video links with non-subscribers. The URL expires; sharing it gives temporary access at best.

---

## CI/CD Architecture

One GitHub Actions workflow per service. Per best-practices.md.

```
.github/workflows/
├── nextjs.yml       # On push to app/** — lint, test, build, deploy
├── ai-service.yml   # On push to ai-service/** — lint, test, build, deploy
└── infra.yml        # On push to infra/** — Terraform plan/apply
```

**Pipeline stages (Next.js):**
1. ESLint + TypeScript type check
2. Unit tests (Vitest)
3. Integration tests (against real PostgreSQL via Docker service in CI)
4. Build (`next build`)
5. Push Docker image to ECR (or deploy to Vercel)
6. Deploy to staging on merge to `main`; deploy to production on release tag

**Pipeline stages (Python/FastAPI):**
1. Ruff lint + format check
2. Unit tests (pytest)
3. Integration tests
4. Build Docker image
5. Push to ECR
6. Deploy to ECS Fargate

---

## Deployment Architecture (Production)

```
Internet
    │
    ▼
Route 53 (DNS — scorelab.com)
    │
    ▼
CloudFront (CDN — static assets, caching)
    │
    ▼
Application Load Balancer
    │
    └── /* ──────────────► ECS Fargate (Next.js)
                                │
                                ├── RDS PostgreSQL
                                ├── ElastiCache Redis
                                └── ECS Fargate (Python AI service — internal, not behind ALB)

Cloudflare Stream ◄──── video upload/delivery (separate from AWS stack)
```

**Key decisions:**
- Python AI service is NOT behind the load balancer — reachable only from within the VPC by the Next.js service
- Next.js runs on ECS Fargate (or Vercel — ADR pending); if Vercel, the Python service is still on ECS Fargate
- RDS PostgreSQL with automated backups (daily) and point-in-time recovery
- ElastiCache Redis — managed, no operational overhead
- ACM for TLS — free, auto-renewing
- AWS Secrets Manager for all secrets; ECS task roles inject them as environment variables at launch

---

## Security Posture

| Concern | Approach |
|---|---|
| Auth tokens | httpOnly cookie — never localStorage |
| COPPA DOB gate | Under-18 users cannot complete sign-up independently; parent account is the legal owner |
| Secrets | AWS Secrets Manager in production; `.env` locally (gitignored) |
| Input validation | Zod schemas on all Next.js API route inputs; Pydantic on all Python service inputs |
| SQL injection | Parameterized queries via Prisma — no string interpolation in queries |
| XSS | React escapes output by default; Content-Security-Policy header set |
| Message immutability | Prisma middleware + database trigger — two enforcement layers |
| AI topic abuse | Topic-lock enforced in system prompt; rejection events logged |
| Subscription bypass | Server-side tier check on every gated API route — UI gating alone is not enforcement |
| Video access | Signed, time-limited Cloudflare Stream URLs — sharing links gives temporary access only |
| LLM cost abuse | Per-user session rate limits in Redis; session cost logging in database |
| Dependency vulnerabilities | Dependabot + Snyk in CI; build fails on high-severity CVEs |
| IAM | Least-privilege; Next.js task role cannot read AI service secrets; Python task role cannot read Stripe keys |

---

## What This Architecture Demonstrates

| Skill | Where it shows |
|---|---|
| Full-stack Next.js | App Router, Server/Client Components, API Routes, middleware, TypeScript strict mode |
| Modern auth | NextAuth.js, Google OAuth2, COPPA-compliant account model, httpOnly JWT |
| Database design | PostgreSQL schema with relationships, migrations, immutability constraints |
| Billing integration | Stripe subscriptions, webhooks, tier-based access control |
| Microservice boundary | Next.js ↔ Python AI service over internal HTTP — clean separation |
| AI integration | Claude API with guardrails, prompt caching, structured output validation |
| TTS integration | OpenAI TTS, audio streaming to browser |
| Security | Input validation, secrets management, subscription enforcement, COPPA compliance |
| Analytics | SQL aggregations, Redis caching, client-side charting |
| Video platform | Cloudflare Stream upload/delivery, signed URLs, subscription gating |
| CI/CD | Per-service GitHub Actions pipelines |
| Infrastructure as Code | Terraform for AWS provisioning |
| Observability | Structured logging, cost monitoring, error tracking |
