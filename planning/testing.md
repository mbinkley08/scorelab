# Testing — ScoreLab

---

## Philosophy

Tests exist to catch regressions, verify behavior at system boundaries, and give confidence that the platform is safe to deploy. They do not exist to inflate a coverage number.

Three rules that govern every testing decision here:

1. **Test behavior, not implementation.** A test that breaks when you rename a private function is a bad test. A test that breaks when a student can bypass the subscription gate is a good test.
2. **Integration tests hit real databases.** Mocking Prisma in integration tests produces tests that pass and production that fails. A real PostgreSQL container in CI costs nothing and catches real bugs.
3. **AI API calls are always mocked in tests.** Real Claude and OpenAI TTS calls cost money, are non-deterministic, and have no place in an automated test suite. The behavior being tested is the application's handling of AI responses — not the quality of the responses themselves.

---

## Windows Local Dev Constraint

Integration tests require Docker to spin up PostgreSQL and Redis containers. Docker Desktop 4.x on Windows has known networking issues that cause intermittent container failures. **Integration tests run in CI only (Linux runners) — not locally on Windows.** This is a known, accepted environment limitation. Do not debug it.

Unit tests run locally without any Docker dependency.

---

## Test Stack

| Layer | Framework | Runs locally | Runs in CI |
|---|---|---|---|
| Next.js unit tests | Vitest | Yes | Yes |
| Next.js component tests | Vitest + React Testing Library | Yes | Yes |
| Next.js integration tests | Vitest + real PostgreSQL | No (Windows) | Yes |
| Python unit tests | pytest | Yes | Yes |
| Python integration tests | pytest + real PostgreSQL | No (Windows) | Yes |
| E2E tests | Playwright | No (Windows) | Yes |

---

## Unit Tests

### Next.js (Vitest)

Unit tests cover pure logic: functions that take inputs and return outputs with no side effects. Prisma is mocked at the module level — unit tests never touch a database.

**What gets unit-tested:**

| Module | What to test |
|---|---|
| Scoring engine | Section score calculation from raw answers; composite score calculation; domain accuracy calculation; edge cases (all correct, all wrong, empty section) |
| Subscription gate logic | Tier comparison function; feature → required tier mapping; edge cases (expired subscription, past-due status) |
| COPPA DOB gate | Age calculation from DOB; under-18 returns false; exactly-18 returns true; boundary dates |
| Analytics aggregations | Score progression computation; domain breakdown computation; time-per-question averages |
| Rate limit helpers | Daily reset logic; monthly reset logic; limit-exceeded detection |
| AI session cost estimator | Token count → cost calculation; running total logic |
| Staged submission helpers | Redis key construction; answer serialization/deserialization |

**Component tests (React Testing Library):**

Only interactive components with non-trivial behavior get component tests. Static layout components do not.

| Component | What to test |
|---|---|
| DOB gate input | Under-18 date shows redirect message; valid adult date proceeds; invalid date shows error |
| Test delivery UI | Question renders correctly; selecting an answer updates state; navigation between questions works; Submit button requires confirmation |
| Subscription gate wrapper | Renders locked state for insufficient tier; renders content for correct tier |
| AI tutor input | Submit button disabled while loading; topic-lock redirect message renders correctly |
| Progress charts | Renders without errors given valid data; renders empty state given no attempts |

### Python (pytest)

Unit tests for the AI service cover all logic that does not require a real database or real external API.

**What gets unit-tested:**

| Module | What to test |
|---|---|
| Prompt builder | System prompt includes topic-lock guardrail language; system prompt includes teaching-mode guardrail language; enrolled subjects are injected correctly; diagnostic summary is injected correctly; conversation history is formatted correctly |
| Guardrail detection | Off-topic response detection (does the response indicate a redirect fired?); teaching-mode redirect detection |
| Cost calculator | Token count → cost in cents; running session total; per-turn logging |
| Pydantic models | Valid input passes validation; missing required fields raise validation errors; malformed LLM output raises parsing error |
| Internal API key middleware | Request with valid key passes; request with missing key returns 401; request with wrong key returns 401 |

---

## Integration Tests

Integration tests verify that services work correctly against real infrastructure. They run in CI against Docker service containers (PostgreSQL, Redis). Prisma migrations are applied to the test database before the test suite runs.

**Test database setup (CI):**
```
- PostgreSQL container starts
- prisma migrate deploy runs against test DB
- Test suite runs
- PostgreSQL container stops (data discarded)
```

Each test that writes data either uses a transaction that rolls back after the test (preferred) or explicitly cleans up the records it created. No test depends on data written by another test.

### Next.js API Route Integration Tests

Every API route gets at least one integration test covering the happy path and the most important failure modes.

**Critical routes and what to test:**

| Route | Tests |
|---|---|
| `POST /api/auth` (sign-up) | Parent account created; student profile created; DOB < 18 returns redirect response; duplicate email returns error |
| `GET /api/tests/:testId/attempt` | Returns questions for enrolled student; returns 403 for non-enrolled student; returns 403 for wrong subscription tier |
| `POST /api/tests/:testId/attempt/submit` | Answers written to PostgreSQL in single transaction; attempt marked COMPLETED; test enrollment diagnosticCompletedAt set; Redis key deleted after submission |
| `POST /api/messages` | Message written to DB; second write with same content from same sender succeeds (no dedup); UPDATE on a message throws Prisma middleware error; DELETE on a message throws Prisma middleware error |
| `POST /api/stripe/webhook` | Subscription created event updates DB tier; subscription canceled event sets status to CANCELED; invalid webhook signature returns 400 |
| `GET /api/videos` | Free tier returns 403; Core tier returns video list; unpublished videos not returned to any student |
| `POST /api/ai/session` | Returns 403 for Core-tier user; returns 429 when daily rate limit exceeded; valid request proxies to Python service (mocked) and returns response |
| `GET /api/analytics/progress` | Returns score progression for authenticated student; parent can access their student's data; student cannot access another student's data |

### Immutability Enforcement Tests

These are explicitly called out because they verify a compliance control, not just application behavior.

```
test: UPDATE on messages table throws
  - Write a message to the DB
  - Attempt prisma.messages.update(...)
  - Assert: Prisma middleware error thrown before reaching the database

test: DELETE on messages table throws
  - Write a message to the DB
  - Attempt prisma.messages.delete(...)
  - Assert: Prisma middleware error thrown

test: UPDATE on studentAnswers table throws
  - Write a studentAnswer to the DB
  - Attempt prisma.studentAnswers.update(...)
  - Assert: Prisma middleware error thrown

test: DELETE on studentAnswers table throws
  - Write a studentAnswer to the DB
  - Attempt prisma.studentAnswers.delete(...)
  - Assert: Prisma middleware error thrown
```

### Staged Submission Integration Test

```
test: staged submission — answers move from Redis to PostgreSQL on submit
  - Create a testAttempt record (status: IN_PROGRESS)
  - Write 10 answers to Redis (test-attempt:{attemptId}:answers)
  - Call POST /api/tests/:testId/attempt/submit
  - Assert: 10 studentAnswer records exist in PostgreSQL
  - Assert: testAttempt status is COMPLETED
  - Assert: testAttempt compositeScore is populated
  - Assert: Redis key no longer exists

test: staged submission — abandoned attempt leaves no studentAnswers
  - Create a testAttempt record (status: IN_PROGRESS)
  - Write 5 answers to Redis
  - Expire the Redis key (simulate abandonment)
  - Assert: no studentAnswer records exist for this attemptId
  - Assert: testAttempt status can be set to ABANDONED
```

### Subscription Gating Integration Tests

```
test: Free tier cannot access video list
test: Free tier cannot access messages
test: Free tier cannot start AI session
test: Core tier can access video list
test: Core tier cannot start AI session
test: AI tier can start AI session
test: AI tier cannot exceed daily rate limit (set limit to 1 in test config, make 2 requests)
test: Premium tier can access all features
test: Expired subscription (PAST_DUE) is treated as Free tier
```

### Python Integration Tests

```
test: /health returns 200
test: /ai/session/turn without API key returns 401
test: /ai/session/turn with wrong API key returns 401
test: /ai/session/turn with valid key and valid payload returns structured response
  (Claude mocked to return a canned teaching-mode response)
test: /ai/session/turn with off-topic input returns topic-lock redirect
  (Claude mocked to return a topic-lock trigger response — test that the service
   correctly identifies and logs the event, not that Claude fires the guardrail)
```

---

## E2E Tests (Playwright)

E2E tests run against the staging environment on CI. They cover complete user flows end-to-end — browser to database and back. Not every feature needs an E2E test; only the flows where a partial failure would be catastrophic or invisible.

**Critical flows:**

| Flow | Scenario |
|---|---|
| Sign-up — adult | Google OAuth → DOB (adult) → student profile creation → test enrollment → subscription checkout → dashboard |
| Sign-up — under 18 | DOB entry → redirect message shown → cannot proceed past DOB screen |
| Diagnostic test | Enroll → start diagnostic → answer questions → change an answer → submit → results dashboard shows scores |
| Subscription gate | Free tier user navigates to video library → sees locked state → clicks upgrade → Stripe checkout → redirected back → content now accessible |
| Async messaging | Student submits a question → message appears in thread → tutor logs in → sees message → responds → student sees response |
| AI tutor session | AI tier user starts session → submits a message → receives text and audio response → off-topic input receives redirect |
| Schedule a session | Parent navigates to scheduling → selects available slot → books session → confirmation shown with Teams link |

**What E2E tests do NOT cover:**
- Every edge case (unit and integration tests handle those)
- Full payment flow with real Stripe charges (Stripe test mode cards are used; actual charge processing is not the concern)
- Real AI API calls (Python service is pointed at a test stub during E2E runs that returns canned responses)

---

## Mocking Strategy

| External service | How it's mocked | Why |
|---|---|---|
| Anthropic (Claude) | pytest fixture / Vitest mock returning canned JSON | Non-deterministic; costs money; behavior being tested is application logic, not AI quality |
| OpenAI TTS | Returns dummy audio URL string | Costs money; audio quality is not testable automatically |
| Stripe (unit) | `stripe-mock` library or manual mock | Avoids live API calls in unit tests |
| Stripe (integration) | Stripe test mode keys + locally forwarded webhooks in CI | Test mode is purpose-built for this; test events are real Stripe events with no charge |
| Cloudflare Stream | Mock the API client; return a fake stream ID | Upload/transcoding pipeline is not testable in unit/integration scope |
| Microsoft Teams | Return a hardcoded fake meeting URL | No API integration in V1 — manual link entry; nothing to mock |
| Atlas (unit) | `FakeAtlasClient` (`app/lib/atlas/fake-client.ts`) backed by JSON fixtures in `app/lib/atlas/fixtures/`; `HttpAtlasClient` tested with an injected `fetchFn` | Same `AtlasClient` interface as production, so callers are tested against real behavior (NOT_FOUND, validation, active-only sampling) without a running Atlas. Fixtures hold no real student data |
| Atlas cache (unit) | `MemoryCacheStore` with an injectable clock | TTL expiry, corrupt entries, and outage-as-miss are testable without Redis |
| Atlas (integration) | A real Atlas instance (staging or a container), once Atlas ships | Verifies the hand-written client against Atlas's actual responses, and later against its OpenAPI spec |

---

## CI Test Gates

All three test types run in CI. A pull request cannot merge if any gate fails.

| Gate | Blocks merge | Runs on |
|---|---|---|
| ESLint + TypeScript type check | Yes | Every PR |
| Next.js unit tests (Vitest) | Yes | Every PR |
| Python unit tests (pytest) | Yes | Every PR |
| Next.js integration tests | Yes | Every PR |
| Python integration tests | Yes | Every PR |
| E2E tests (Playwright) | Yes | Merge to `main` only (not on every PR — too slow) |

E2E tests run post-merge to `main` against the staging deployment. If they fail, an alert fires and the release tag is not created until the failure is resolved.

---

## Coverage Targets

Coverage numbers are guidelines, not hard gates. A 95% coverage score with bad tests is worse than 70% with good ones.

| Layer | Target | What matters most |
|---|---|---|
| Scoring engine | 100% | Every branch of the scoring logic |
| Subscription gate logic | 100% | Every tier × feature combination |
| COPPA DOB gate | 100% | Boundary conditions |
| API routes (integration) | All routes have at least one test | Happy path + auth failure + subscription failure |
| Immutability enforcement | 100% | All four cases (message update, message delete, answer update, answer delete) |
| AI guardrails (unit) | 100% | Topic-lock fires; teaching-mode fires; valid input passes through |
| E2E critical flows | All 7 flows above | Completion of each flow without error |
