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
│  - test attempts │             │  - Teaching-mode guardrail     │
│  (question data  │             │  - Prompt caching              │
│   lives in Atlas)│             │                                │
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
                            │  Atlas (skills + question bank —     │
                            │    internal ecosystem service, not   │
                            │    third-party; HTTPS + API key)     │
                            └──────────────────────────────────────┘
```

**Atlas:** ScoreLab no longer owns skill/question content directly. `tests`, `testSections`, `domains`, `questions`, and `answerChoices` live in Atlas — a shared service also consumed by Project Sauron (and later Project Mimir) so the same question bank investment pays off across the whole ecosystem. ScoreLab calls Atlas over HTTPS with a service API key, the same pattern used for the Next.js ↔ Python AI service boundary. See ADR-008 and `Atlas/planning/`.

---

## Services

### Next.js App

The entire user-facing product and the core backend. Owns all application logic except AI operations.

**Responsibilities:**
- All pages: public marketing landing page (`/`), auth, student, parent, tutor, admin. The root route serves both as the public-facing marketing page (unauthenticated visitors) and as the auth router (authenticated users are redirected to their dashboard based on role, with a DB fallback for stale JWTs)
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

### Atlas (External Dependency)

Not part of this repo. A separate ecosystem service owning the skills taxonomy and question bank, shared with Project Sauron (and later Project Mimir). See `IdeaProjects/Atlas/planning/` for its own about/architecture/data docs and ADR-008 in this project's `adr/` folder for the rationale.

**How ScoreLab uses it:**
- Test delivery (diagnostic + practice) fetches question sets from Atlas by section/domain/difficulty instead of querying a local `questions` table
- Results are cached in Redis (`questions:{testId}:{sectionId}`, 1 hour TTL) to avoid an Atlas round-trip on every test load. Taxonomy (`taxonomy:*`, 1 hour) and scale tables (`scale-table:{sectionId}:active`, 1 hour; `scale-table:{sectionId}:v{version}`, 30 days) are cached the same way
- The cache fails open (ADR-C008): if Redis is down or slow to connect, the request is served straight from Atlas. Atlas errors are never cached
- ScoreLab's own tables (`testEnrollments`, `testAttempts`, `studentAnswers`) store Atlas question/section IDs by reference — no local foreign key, since Atlas is a separate database
- Authenticated via a service-to-service API key (`X-Internal-API-Key`-style header), validated before any Atlas route logic runs
- Scoring fetches the section's raw-to-scaled scale table from Atlas (Atlas ADR-007), cached in Redis with a long TTL; scoring math stays in ScoreLab
- ScoreLab's key scopes: `questions:read` + `question-candidates:write` (Phase 4 AI tutor submissions only, Atlas ADR-006). ScoreLab never writes served content
- Accessed through an `AtlasClient` interface (`app/lib/atlas/`, #53): `FakeAtlasClient` (JSON fixtures) in unit tests and local development without Atlas credentials, `HttpAtlasClient` when `ATLAS_BASE_URL` and `ATLAS_API_KEY` are set, wrapped in `CachedAtlasClient`. Production refuses to start without Atlas credentials or `REDIS_URL`
- *Changed from the original plan:* the HTTP client and its types are hand-written for now, because Atlas hasn't published its OpenAPI spec yet. When it does, generate types with `openapi-typescript` and check the hand-written types against them. The `AtlasClient` interface stays the same, so callers don't change
- Only `app/lib/atlas/` knows Atlas's URL, API key, or routes. A unit test (`atlas-module.test.ts`) fails if they appear anywhere else

**Answer-key data never reaches the browser early:** Atlas returns `isCorrect`, `commonMistake`, `explanation`, and (for Writing) `lookFor` with each question. Questions sent to the client must go through `toPublicQuestion()`, which builds a new object from an allowlist of fields, so a field Atlas adds later can't leak by default. Grading is server-side. The answer key is only returned on the results page, after the attempt is COMPLETED. The Redis cache holds full questions, answer keys included, so it is treated as confidential (`security.md`, "Redis Holds Answer Keys").

**ScoreLab tests map to Atlas subjects by name (#53):** the parent picks "ACT" and/or "SAT" at sign-up. `getSubjectsByName()` looks those up among Atlas's active subjects by exact `name`, and `testEnrollments.testId` stores the Atlas subject ID it finds. If a name isn't found, sign-up throws instead of enrolling the student in nothing. *Known risk:* a display-name change in Atlas would break sign-up until ScoreLab is updated. The fix is a stable subject `code` in Atlas (Atlas #10) that ScoreLab matches on instead of `name`. Stored enrollments are safe either way, because they hold IDs, not names.

**When Atlas is unavailable:** ScoreLab never falls back to stale local content, because there is none (ADR-008). Each flow fails in the way that does no harm:
- **Student sign-up** looks up Atlas subjects *before* creating the student profile, so an Atlas failure creates nothing. There are no half-made profiles with no test enrollment, and the parent can just submit again. *Gap:* the action doesn't catch the error yet, so the parent sees Next's generic error page instead of a "try again in a moment" message
- **Parent dashboard** shows "Unavailable" in place of the test name and still renders everything else. Enrollments are read from ScoreLab's own database
- **Cached reads** (taxonomy, question pools, scale tables) keep working from Redis until their TTL expires
- **Test delivery and scoring** (#42, #44) are still to be designed for this case. A test already in progress must not lose answers that are staged in Redis

**ACT Writing:** graded against Atlas's canonical `lookFor`/`points` for the prompt. ScoreLab has no local rubric override.

---

## Route Structure (Next.js App Router)

```
app/
├── page.tsx                    # Role-based redirect: PARENT → /parent/dashboard, STUDENT → /student/dashboard
├── (auth)/                     # Auth flows (parenthetical — no URL prefix)
│   ├── login/page.tsx          # Google OAuth sign-in — single button; backend determines role from googleId lookup
│   ├── onboarding/page.tsx     # New parent sign-up: DOB gate (COPPA), student profile creation
│   └── no-account/page.tsx     # Shown to unrecognized Google accounts (student whose gmail is not yet linked)
├── parent/                     # Authenticated — PARENT role (URL prefix: /parent/)
│   ├── dashboard/page.tsx      # Overview of all students, quick links
│   ├── students/[studentId]/
│   │   ├── progress/page.tsx   # Score graphs for this student
│   │   └── messages/page.tsx   # Read-only message history for this student
│   ├── billing/page.tsx        # Per-student subscriptions, upgrade/downgrade, session packs
│   ├── setup/student/page.tsx  # Add a student (sign-up flow and ongoing account management)
│   └── account/page.tsx        # Parent account settings, add/remove students
├── student/                    # Authenticated — STUDENT role (URL prefix: /student/)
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
│   ├── messages/page.tsx       # Messaging with tutor
│   ├── schedule/page.tsx       # View scheduled sessions
│   └── ai-tutor/page.tsx
├── (tutor)/                    # Authenticated — TUTOR role
│   ├── dashboard/page.tsx      # Student roster + session prep
│   ├── students/[studentId]/page.tsx
│   ├── messages/page.tsx
│   └── content/page.tsx        # Video upload
├── (admin)/                    # Authenticated — ADMIN role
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
    ├── ai/session/route.ts              # Proxy to Python service
    ├── stripe/session-pack/route.ts     # One-time session pack checkout
    └── cron/session-balance-alert/route.ts
```

**Middleware (`proxy.ts` — exported as Next.js middleware):**
- Unauthenticated users on any non-public path are redirected to `/login`
- Public paths: `/login`, `/onboarding`, `/no-account`, `/api/auth`, `/api/stripe/webhook`
- Authenticated users hitting `/login` are auto-redirected to their dashboard (`/parent/dashboard` or `/student/dashboard`)
- `/parent/**` — STUDENT role sessions are redirected to `/student/dashboard`; all other authenticated roles pass through
- `/student/**` — PARENT/TUTOR/ADMIN sessions are redirected to `/parent/dashboard`; UNKNOWN role is redirected to `/no-account`
- All enforcement is via redirect, not 403 — users see the correct dashboard rather than an error page
- Subscription gating for content routes (Core/AI/Premium) is enforced at the API layer, not in middleware

---

## Auth Architecture

All users authenticate via Google OAuth — parents, students, tutors, and admins. There is no username/password path. Students never self-register; their accounts are always created by a parent who links the student's Google account during onboarding.

This is a deliberate decision: if a student is not old enough or internet-savvy enough to have a Google account, they should not be independently signing in, scheduling sessions, or managing their own account. The parent handles it for them. Google's account infrastructure (password management, 2FA, recovery) handles credential security — we don't re-invent it.

### Parent / Tutor / Admin Sign-In

```
1. User clicks "Sign in with Google"
2. NextAuth.js redirects to Google OAuth2 consent screen
3. Google redirects back to /api/auth/callback/google with auth code
4. NextAuth.js exchanges auth code for Google user profile (email, googleId, name)
5. If new user: redirect to /sign-up/dob
6. DOB gate: if age < 18, show "Your parent or guardian must complete sign-up" — halt
7. If age >= 18: assign PARENT role, continue to student profile creation
8. Parent adds student(s): name, DOB, grade level, and the student's Gmail address
9. System stores the student's googleId on their StudentProfile
10. NextAuth.js creates JWT session; stored as httpOnly cookie
11. Middleware validates session on every protected route
```

### Student Sign-In

```
1. Student clicks "Sign in with Google" on the same sign-in page
2. NextAuth.js retrieves Google user profile (email + googleId)
3. NextAuth.js checks if a StudentProfile exists with this googleId
4. If not found by googleId: check if a StudentProfile exists with this email (gmail field)
   — this is the lazy backfill path for a student signing in for the first time
   — if found by gmail: write googleId to StudentProfile; treat as found
5. If found: JWT session created with role: STUDENT, studentProfileId, parentUserId
6. If not found: redirect to a "No account found" page that tells the student
   to ask their parent to link their Google account
```

**Why students use the same sign-in page:** There is no reason to maintain separate URLs. The backend distinguishes role by whether the googleId matches a User row (parent/tutor/admin) or a StudentProfile row (student). One sign-in button, one flow.

### Session Data Stored in JWT

**Parent / Tutor / Admin session:**
- `userId` — the authenticated user's ID
- `role` — `PARENT`, `TUTOR`, or `ADMIN`

**Student session:**
- `studentProfileId` — the specific StudentProfile that signed in
- `parentUserId` — the owning parent's userId (used for authorization scope checks)
- `role` — `STUDENT`
- `subscriptionTier` — this student's current subscription tier; refreshed on Stripe webhook events

**Why httpOnly cookie:** localStorage is accessible to JavaScript and vulnerable to XSS. httpOnly cookie is not. This is a security requirement, not a preference — doubly important because student sessions involve minors' data.

---

## Data Model

All tables managed via Prisma migrations. No schema changes outside migration files.

```
users
├── id, email, googleId, name, role (PARENT | TUTOR | ADMIN)
├── createdAt, updatedAt
└── linked to: studentProfiles (if PARENT)

studentProfiles
├── id, parentUserId, firstName, googleId, gmail, dateOfBirth, gradeLevel
│     gmail — the student's Gmail address; entered by the parent during setup
│     googleId — the student's Google account ID; resolved lazily on first sign-in
│              by matching the authenticated email against gmail (see ADR-C005)
├── createdAt, updatedAt
└── linked to: testEnrollments, testAttempts, messages, aiSessions, subscription

subscriptions
├── id, studentProfileId, tier (FREE | CORE | AI | COACH | PREMIUM)
├── stripeSubscriptionId, stripeCustomerId
├── status (ACTIVE | CANCELED | PAST_DUE)
├── sessionsPerMonth (nullable — COACH and PREMIUM only)
├── sessionsRemaining — shared bank for subscription sessions and one-off purchased sessions; at billing renewal, capped at flat 2 before new month's allocation is added; no tracking of session origin or vintage
├── pendingTier (nullable — downgrade queued for next renewal)
├── pendingSessionsPerMonth (nullable — session count decrease queued for next renewal)
├── currentPeriodEnd, createdAt, updatedAt
└── linked to: studentProfile

┌─────────────────────────────────────────────────────────────────┐
│ tests, testSections, domains, questions, answerChoices moved to │
│ Atlas (see ADR-008). ScoreLab references them by ID only — the  │
│ tables below no longer exist in ScoreLab's own schema. Section   │
│ naming quirk (SAT "Reading and Writing" uses the READING enum    │
│ value; no READING_WRITING variant exists) now lives in Atlas's   │
│ schema, not ScoreLab's. See Atlas/planning/data.md.              │
└─────────────────────────────────────────────────────────────────┘

testEnrollments
├── id, studentProfileId, testId, enrolledAt
└── diagnosticCompletedAt (null until diagnostic is done)

testAttempts
├── id, studentProfileId, testId
├── attemptType (DIAGNOSTIC | PRACTICE)
├── startedAt, completedAt
├── compositeScore, sectionScores (calculated on completion; keyed by Atlas IDs, includes scale table version)
└── linked to: studentAnswers

studentAnswers
├── id, attemptId, questionId (Atlas ID, by reference)
├── selectedChoiceId (nullable, Atlas ID) OR responseText (nullable; Grid-In and Essay)
│   CHECK: exactly one of the two is set
├── sectionId, domainId, questionType (Atlas reference snapshot taken at answer time)
├── isCorrect, timeSpentSeconds
└── (no updatedAt — answers are immutable once submitted; written in one transaction at submission)

**Staged submission pattern:** While a test is in progress, the student's in-flight answers are held in Redis (key: `test-attempt:{attemptId}:answers`, TTL: 4 hours). The student can change any answer freely until they click Submit. On Submit, a single PostgreSQL transaction writes all answers to `studentAnswers`, calculates section and composite scores, and marks the `testAttempt` as completed. Nothing is written to `studentAnswers` until that transaction fires. Once written, answers are immutable — no UPDATE or DELETE permitted, enforced the same way as messages (Prisma extension + database-level trigger, ADR-C007). If the Redis key expires before submission (student abandons mid-test), the attempt is marked ABANDONED and no answers are stored. The student may start a new attempt.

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
    (enforced via Prisma extension + database-level trigger, ADR-C007)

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

**Immutability enforcement for messages and studentAnswers:**
- A Prisma client extension (`app/lib/db.ts`; Prisma 7 removed `$use` middleware) intercepts any `update`/`updateMany`/`delete`/`deleteMany` on `Message` or `StudentAnswer` and throws before reaching the database
- A database-level trigger (`scorelab_enforce_immutable`, created in the #52 migration) always rejects `UPDATE`, and rejects `DELETE` and `TRUNCATE` unless the transaction has run `SET LOCAL scorelab.coppa_purge = 'on'`. Only the COPPA account-deletion and data-retention purge paths may set it, so legally required deletion can cascade while every other delete is blocked (ADR-C007). Two layers of protection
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
- Domain breakdown: `SELECT domainId, COUNT(*) filter(isCorrect) / COUNT(*) as accuracy FROM studentAnswers WHERE attemptId IN (...) GROUP BY domainId`. No join to question content (it lives in Atlas); domain IDs are resolved to display names through the cached Atlas client. Grouping by ID, never name, means an Atlas rename (ADR-003) never splits a student's history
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
1. Dependency audit (`npm audit --omit=dev --audit-level=high`), a separate job that gates both deploys (ADR-C009)
2. ESLint + TypeScript type check
3. Unit tests (Vitest)
4. Integration tests (against real PostgreSQL via Docker service in CI)
5. Build (`next build`)
6. Push Docker image to ECR (or deploy to Vercel)
7. Deploy to staging on merge to `main`; deploy to production on release tag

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
    ├── scorelab.com / www.scorelab.com
    │       │
    │       ▼ (Route 53 A record → Vercel IP)
    │   Vercel (Next.js — App Router, SSR, API routes)
    │       │
    │       ├── Prisma / SSL ──────────────────────────► RDS PostgreSQL (private subnet)
    │       │                                            (Phase 0: publicly_accessible=true — ADR-007)
    │       │                                            (Pre-launch: PgBouncer via NLB — Issue #28)
    │       │
    │       └── HTTP + X-Internal-API-Key ─────────────► ai.scorelab.com
    │                                                          │
    ├── ai.scorelab.com                                        │
    │       │                                                  │
    │       ▼ (Route 53 alias → ALB)                          │
    │   ALB (HTTPS, ACM cert, public subnets)  ◄──────────────┘
    │       │
    │       ▼
    │   ECS Fargate (Python AI service, private subnets)
    │       │
    │       └── ElastiCache Redis (private subnet — rate limiting, Phase 4)
    │
    └── assets via CloudFront (xxxx.cloudfront.net → S3)

Cloudflare Stream ◄──── video upload/delivery (separate from AWS stack)
```

**Key decisions:**
- **Next.js runs on Vercel** (ADR-002) — not ECS. Vercel handles preview deployments, CDN, and edge routing.
- **Python AI service runs on ECS Fargate behind an internet-facing ALB** — required because Vercel serverless functions run outside the AWS VPC and cannot reach VPC-internal resources. The ALB is HTTPS-only. All requests require a valid `X-Internal-API-Key` header validated in FastAPI middleware before any route logic runs (see `fastapi-internal-api-key-pattern.md`).
- **RDS Phase 0 caveat:** `publicly_accessible = true` so Vercel can reach it (see ADR-007 and Issue #28 for the pre-launch PgBouncer migration).
- **ElastiCache Redis is VPC-private** — only ECS tasks can reach it. Vercel's Redis needs will use Upstash, a serverless Redis designed for edge environments. *Changed:* this was planned for Phase 4 rate limiting, but the Atlas cache (#53, ADR-C008) is a Phase 1 Next.js consumer, and production won't start without `REDIS_URL`. So a Vercel-reachable Redis has to be provisioned before Phase 1 ships to production (#56).
- RDS PostgreSQL with automated backups (daily) and point-in-time recovery
- ACM for TLS — free, auto-renewing wildcard cert (`scorelab.com` + `*.scorelab.com`)
- AWS Secrets Manager for all secrets; ECS task execution roles inject them as environment variables at launch

---

## Security Posture

| Concern | Approach |
|---|---|
| Auth tokens | httpOnly cookie — never localStorage |
| Student auth | Google OAuth only — no username/password path; student's googleId is linked by the parent during onboarding |
| COPPA DOB gate | Under-18 users cannot complete sign-up independently; parent account is the legal owner |
| Student sign-in isolation | STUDENT role sessions cannot access parent routes; parent sessions cannot access student routes — enforced in middleware |
| Secrets | AWS Secrets Manager in production; `.env` locally (gitignored) |
| Input validation | Zod schemas on all Next.js API route inputs; Pydantic on all Python service inputs |
| SQL injection | Parameterized queries via Prisma — no string interpolation in queries |
| XSS | React escapes output by default; Content-Security-Policy header set |
| Message and answer immutability | Prisma extension + database trigger with a transaction-scoped COPPA purge opt-in — two enforcement layers (ADR-C007) |
| Answer-key exposure | Allowlist `toPublicQuestion()` before any question reaches the browser; grading server-side |
| AI topic abuse | Topic-lock enforced in system prompt; rejection events logged |
| Subscription bypass | Server-side tier check on every gated API route — UI gating alone is not enforcement |
| Video access | Signed, time-limited Cloudflare Stream URLs — sharing links gives temporary access only |
| LLM cost abuse | Per-user session rate limits in Redis; session cost logging in database |
| Dependency vulnerabilities | Dependabot; `npm audit --omit=dev --audit-level=high` CI gate blocks deploys (ADR-C009); Snyk planned |
| IAM | Least-privilege; Next.js task role cannot read AI service secrets; Python task role cannot read Stripe keys |
| Atlas access | Service-to-service API key required on every request; ScoreLab's key is scoped read-only (no question-content write access) |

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
