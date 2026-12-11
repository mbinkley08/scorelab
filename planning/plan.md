# Plan & Roadmap — ScoreLab

---

## Overview

ScoreLab is built in six phases (0–5), each ending with a concrete, testable definition of done. No phase begins until the previous one is complete and stable. V2+ work is documented at the end and not scheduled until the platform is live.

The critical path runs through auth → assessment engine → content delivery → analytics → AI tutor → launch. Every phase builds on the one before it. Phases are not features lists — they are working software at the end.

---

## Phase 0: Foundation & Infrastructure

**Goal:** A deployable skeleton. Nothing the user can do yet except sign up and subscribe — but the entire engineering infrastructure is in place and every service talks to every other service correctly.

### Deliverables

- GitHub repo created (`scorelab`), branch protection on `main`, CI pipelines scaffolded (Next.js, Python/FastAPI, infra)
- Docker Compose for local development (Next.js, PostgreSQL, Redis, Python service)
- Next.js app scaffolded: App Router, TypeScript strict mode, Tailwind CSS, shadcn/ui, ESLint, Prettier
- Python/FastAPI service scaffolded: Ruff linting, basic health check endpoint
- PostgreSQL schema v1 via Prisma migrations: users, studentProfiles (with googleId for student OAuth), subscriptions (per-student — one subscription row per StudentProfile)
- NextAuth.js configured: Google OAuth2 sign-in for all user types (parents, students, tutors, admins); sign-in page handles both by looking up the authenticated googleId in both `users` and `studentProfiles`
- COPPA DOB gate: DOB collected during sign-up; if under 18, flow redirects — "Your parent or guardian will need to complete the sign-up process." The under-18 user cannot proceed independently.
- Parent account model: parent is the legal account owner; student profiles are created and owned by the parent; parent links the student's Google account (by Gmail address) during student profile creation so the student can sign in independently
- Student auth: Google OAuth only; no username/password path; a student whose parent has not linked a Google account cannot sign in independently — the parent manages that student via the parent dashboard
- Per-student subscriptions: each StudentProfile has exactly one Subscription record; a parent with multiple students manages each student's plan separately from the billing page; all students share the same Stripe customer (the parent), but each has their own Stripe subscription
- Stripe integration: subscription plans defined (Free/Core/AI/Coach/Premium), checkout flow, webhook handling for subscription lifecycle events (created, updated, canceled, payment failed); COACH and PREMIUM use a quantity-based session price ($30/session, 1–16 sessions); any tier can purchase a one-time session pack (1–5 sessions, $35/session — $5/session premium over subscription rate to incentivize COACH/PREMIUM signup); all sessions share a single `sessionsRemaining` bank per student; at renewal, rollover is capped at a flat 2 sessions regardless of tier (see ADR-004); downgrade to FREE uses `cancel_at_period_end` so the student retains paid access through the billing period (see ADR-C004)
  - **Important:** Stripe can be configured and tested in Phase 0 using Stripe test mode. Live payment collection requires the business to be legally registered first — see legal note below.
- **Legal prerequisite — Florida business registration:** Before the platform accepts real payments, the business must be registered with the Florida Division of Corporations (sunbiz.org). This is a legal requirement for collecting money as a business entity in Florida. Complete this before switching Stripe from test mode to live mode. Budget ~1–2 weeks for state processing time.
- `.env` and `.env.example` at repo root; all secrets in Secrets Manager pattern documented
- **GitHub Actions secrets — add when ready:** Once Vercel is connected and the Terraform ECR repo is created, add these secrets to the repo: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` (from Vercel project settings), and `ECR_REGISTRY` (the ECR registry URL output from Terraform)
- Landing / marketing page: what ScoreLab is, what it costs, sign-up CTA
- AWS infrastructure provisioned via Terraform: RDS, ECS Fargate (Next.js + Python), ElastiCache Redis, S3, CloudFront, ALB, Secrets Manager, ACM
- Staging environment live on AWS; production environment configured but not yet public

### Definition of Done

A parent can visit the site, read what it is, sign up with Google, hit the COPPA gate if under-18, create a student profile (linking the student's Gmail address), select a subscription tier per student, and pay via Stripe. The student can sign in independently via their own Google account and reach the student dashboard. Each student has their own subscription record in the database. No tutoring features work yet — but the entire infrastructure does.

---

## Phase 1: Assessment Engine

**Goal:** Students can take a diagnostic pre-test and see their results. This is the data foundation everything else is built on.

### Deliverables

- **Atlas integration, not local ownership:** question/skill content now lives in Atlas, the shared service also consumed by Project Sauron (see ADR-008). This phase builds ScoreLab's Atlas API client and the local reference/caching layer — it does not build a local question bank schema.
- Atlas API client: typed client for fetching subjects/sections/domains/questions by criteria (section, domain, difficulty, count), with the Redis caching layer (`questions:{testId}:{sectionId}`, 1 hour TTL) in front of it (done in #53, with taxonomy and scale-table caching and a fail-open Redis layer, ADR-C008)
- Vercel-reachable Redis (Upstash) provisioned for production, since the Atlas cache needs it in this phase rather than Phase 4 (#56)
- ACT diagnostic content: seeded into Atlas, covering all five sections (Math, English, Reading, Science, Writing) with representative question distribution across domains
- SAT diagnostic content: seeded into Atlas, covering all sections (Math, Reading/Writing)
- Test enrollment flow: at sign-up, parent selects which test(s) the student is preparing for; student is enrolled in those test's diagnostic (`testEnrollments` stores Atlas `testId` by reference)
- Test delivery engine: presents questions one at a time, tracks time per question, enforces section structure, handles completion
- Diagnostic blueprint: ScoreLab-owned config defining how many questions per Atlas domain each diagnostic section serves (keyed by Atlas domain ID). This is product logic, not content, so it stays in ScoreLab; the questions themselves are sampled from Atlas
- Scoring engine: calculates section scores and composite score using raw-to-scaled scale tables fetched from Atlas (Atlas ADR-007), recording the table version used; breaks down performance by domain and question type, keyed by Atlas IDs
- ACT Writing: graded against Atlas's canonical `lookFor`/`points` for the prompt. ScoreLab has no local rubric override (unlike Sauron, per Atlas ADR-005)
- Diagnostic results stored per student per attempt: every answer (correct/incorrect), time spent, domain, question type
- Results dashboard: section scores, domain breakdown (bar charts or equivalent), question-type breakdown, strengths highlighted, gaps highlighted
- Tutor results view: same data as student/parent view, formatted for session prep
- Branch protection enforced on `main` (#58): GitHub Pro upgrade, unique CI job names, and a ruleset requiring PRs and passing checks. Found in #55 that protection had never been enforced on the free plan. Must land before Phase 2 begins

### Definition of Done

A subscribed student can be enrolled in ACT and/or SAT, complete the full diagnostic pre-test for each enrolled test, and see a clear results breakdown by section, domain, and question type. The tutor can view the same results for any student. Branch protection on `main` is enforced, so a PR with failing CI cannot be merged.

---

## Phase 2: Content & Communication

**Goal:** The core tutoring content delivery modes are live. Students can access video content and communicate with the tutor asynchronously.

### Deliverables

- Video library infrastructure: Cloudflare Stream (or S3 + CloudFront — ADR decision) for upload, storage, transcoding, and delivery
- Tutor video upload flow: tutor uploads a video, assigns it to a test/section/domain/topic, sets a title and description
- Video library UI: browse by test, section, domain; search by topic; thumbnail previews; playback
- Subscription gate: video library accessible to Core tier and above; Free tier sees locked state with upgrade CTA
- Async messaging schema: `messages` table — append-only, no UPDATE or DELETE permitted at the database level (enforced via the Prisma extension and the database trigger already created in Phase 1 #52, see ADR-C007); fields: sender, recipient, body, timestamp, thread/subject
- Messaging UI: student submits a question, sees their sent messages and tutor responses; tutor sees all student messages and responds inline
- Messaging rules enforced in UI and API: no edit button, no delete button, ever, for any user role including admin
- Email/notification on new message (tutor notified of new student question; student notified of tutor response)
- Subscription-gated feature access: access control enforced server-side per route and API endpoint, not just in UI

### Definition of Done

A Core-tier subscriber can browse and watch videos and exchange messages with the tutor. Subscription gating works — a Free-tier user sees locked content with an upgrade path. All messages are permanently stored and uneditable by all parties.

---

## Phase 3: Analytics, Scheduling & Tutor Tools

**Goal:** Progress is visible over time. Live sessions can be booked. The tutor has everything needed to run a great session before it starts.

### Deliverables

- Practice test engine: same delivery mechanism as the diagnostic, but repeatable; student can take a full practice test at any time; results stored as a new attempt in the same schema
- Progress analytics:
  - Score progression over time (line graph: composite + by section)
  - Domain performance over time (how a student's fraction score has changed across attempts)
  - Question-type performance breakdown
  - Time-per-question trend
  - Comparison to diagnostic baseline ("you've improved 4 points in ACT Math since your diagnostic")
  - All charts rendered in the browser; data served from the Next.js API route backed by PostgreSQL aggregation queries
- Parent analytics view: same charts as student, accessible via parent account
- Tutor dashboard:
  - Student roster with subscription tier, enrolled tests, last activity
  - Per-student session prep card: diagnostic results, progress since diagnostic, recent gaps, recent messages
  - One-click view of any student's full analytics
- Scheduling:
  - Tutor sets available time slots
  - Parent/student books an available slot
  - Booking creates a scheduled session record and generates a Teams meeting link (Microsoft Graph API or manual link entry — ADR decision)
  - Confirmation email to parent, student, and tutor with Teams link
  - Reminder email 24 hours and 1 hour before session
  - Session records stored: date, duration, student, tutor, notes field for tutor post-session notes
- Low-session balance notification (Vercel Cron Job, runs daily — see ADR-005):
  - If any user has more than 2 sessions remaining (`sessionsRemaining > 2`) and their billing cycle ends within 10 days, send a notification email to the parent
  - Applies to all tiers — COACH and PREMIUM subscribers with subscription sessions, but also any tier that has purchased one-off session packs
  - Notifies parent of their remaining session count and the rollover cap (max 2 carry forward) so they can schedule sessions before they are dropped
  - Cron endpoint is idempotent and validates `CRON_SECRET` header before executing

### Definition of Done

A student with multiple completed practice tests has visible score progression graphs. A parent can see the same. A parent can book a live session that generates a Teams link and sends confirmation emails. The tutor's dashboard shows a clear picture of every student before the session starts.

---

## Phase 4: AI Voice Tutor

**Goal:** On-demand AI tutoring is live. A student with the AI-tier subscription can start a session, work through content conversationally, and hear the AI tutor's voice.

**Note:** If implementation complexity at this phase would push the go-live date unacceptably, AI Voice Tutor moves to V1b and the platform launches without it. This is a judgment call at the time — not a predetermined fallback.

### Deliverables

- Python/FastAPI AI service fully built out (scaffolded in Phase 0, feature-complete here)
- Claude integration:
  - System prompt implements both guardrails: topic-lock (ACT/SAT subject matter only; redirect all off-topic input) and teaching mode (guide to answers, never give them directly)
  - System prompt is version-controlled in git; changes are code changes with tests
  - Prompt caching implemented from day one (system prompt and question bank context cached — required, not optional)
  - Student's enrolled subjects and current diagnostic results injected into session context so the AI knows what the student is working on and where the gaps are
- TTS integration: OpenAI TTS converts AI text responses to audio; audio streamed to the browser
- AI Voice Tutor session UI:
  - Student types input (V1); AI responds in text and audio simultaneously
  - Session transcript saved in real time
  - "Stop session" ends the session and stores the full transcript
  - Loading/thinking state shown while AI generates response — no blocking spinners on the full page
- All AI session data stored: session ID, student, start/end time, full message transcript, estimated token count per turn, total session cost estimate
- Per-session cost logging in the database: enables cost monitoring, abuse detection, and future per-user usage analytics
- Rate limiting: per-user limits on AI sessions per day and per month enforced at the API layer; limits defined per subscription tier
- Topic-lock rejection events logged: every time the guardrail fires, the event is stored (timestamp, student, rejected input category) — monitoring, not surveillance
- AI-generated practice questions are ephemeral: they exist only in the session transcript and are never stored as ScoreLab-owned questions. A generated question may be submitted to Atlas as a review candidate (`POST /question-candidates`, Atlas ADR-006) carrying only question content and provenance (target domain, model, prompt version). No student ID, transcript excerpt, or student-typed text is ever sent (COPPA). Promotion in Atlas never rewrites past transcripts

### Definition of Done

An AI-tier subscriber can start an AI Voice Tutor session, have a multi-turn conversation about ACT/SAT content, hear the AI tutor's voice, and end the session. Off-topic questions receive the correct redirect. Requests for direct answers receive the teaching-mode redirect. Session transcripts and cost estimates are stored. Rate limits are enforced.

---

## Phase 5: Polish, Security & Launch

**Goal:** The platform is production-ready. All tiers work end to end. Security has been reviewed. COPPA compliance has been formally audited. The launch checklist is complete.

### Deliverables

- Parent onboarding flow: after sign-up, parents see a brief expectation-setting screen explaining the platform's learning philosophy — mistakes on practice material are the mechanism of growth; using the AI for answers produces correct practice scores and flat test scores; the platform is designed to teach, not to shortcut
- Admin dashboard:
  - User management (view, suspend, delete accounts)
  - Subscription management (override tier, issue refunds via Stripe)
  - Content management (upload/remove videos, manage question bank)
  - Platform metrics: active users by tier, AI session volume, video views, message volume
- Security review: OWASP Top 10 audit, dependency vulnerability scan, secrets rotation verification, IAM least-privilege audit
- COPPA compliance audit: verify parent consent flow, data minimization for child accounts, data deletion flow (parent can request deletion of all child data), no PII collection without consent
- Monitoring and observability: structured logging live (Next.js + Python service), error tracking (Sentry or equivalent), uptime monitoring, AWS CloudWatch alerts
- Performance testing: load test key flows (test delivery, AI session, video playback) at projected user volumes
- All planning docs updated to reflect final implementation
- All ADRs written for every significant decision made during development
- Launch checklist in `launch.md` completed

### Definition of Done

Every subscription tier works end to end on production infrastructure. Security review is complete with all high/critical findings resolved. COPPA audit is complete. Monitoring is live. The platform is ready for real users.

---

## V2+ (Post-Launch, Not Scheduled)

These are intentionally out of scope for V1. They are documented here so that data model and architecture decisions made in V1 keep the door open.

| Feature | Notes |
|---|---|
| Additional subjects | SAT full expansion, grade-level subjects (K-12), PSAT, AP exams — subject/test model designed for this |
| Software development bootcamp track | Major content expansion; same platform infrastructure |
| Multi-tutor support | Tutor accounts, scheduling per tutor, messaging per tutor — data model supports it, V1 UI does not |
| In-house WebRTC video calling | Replaces Teams links; scheduling system designed for the swap |
| Mobile app | React Native; API-first architecture means the backend requires no changes |
| Group sessions | Live multi-student sessions with a tutor |
| AI student input via voice (STT) | Student speaks instead of types; adds speech-to-text layer to AI Voice Tutor |
| Institutional / school accounts | School district or tutoring center as account owner |
| Peer-to-peer study groups | Out of scope for the tutoring mission in V1 |

---

## Milestone Summary

| Phase | Key deliverable | Definition of done |
|---|---|---|
| 0 | Foundation & infrastructure | Parent can sign up, hit COPPA gate, create student (linking student's Google account), subscribe per student via Stripe; student can sign in independently |
| 1 | Assessment engine | Student completes diagnostic; results broken down by domain and question type |
| 2 | Content & communication | Videos watchable; messaging live and immutable; subscription gating enforced |
| 3 | Analytics, scheduling, tutor tools | Progress graphs live; sessions bookable; tutor dashboard complete |
| 4 | AI Voice Tutor | AI sessions live with both guardrails enforced; cost logging active |
| 5 | Polish & launch | Security + COPPA audits complete; monitoring live; platform production-ready |
