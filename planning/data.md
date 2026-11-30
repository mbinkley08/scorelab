# Data — ScoreLab

---

## Database Selection

**PostgreSQL 16** is the primary data store. All persistent application data lives here.

### Why PostgreSQL

- Relational model is the correct fit: users own students, students have attempts, attempts have answers, domains nest under sections nest under tests — these are relationships, not documents
- Native support for the constraints that matter most here: unique indexes, foreign key enforcement, check constraints, and the trigger-based immutability enforcement for messages and student answers
- First-class JSON support (`jsonb`) for fields that are genuinely schemaless (future: student profile extensions, AI session metadata)
- Appeared in 40% of job postings analyzed when building the stack — direct skill gap value
- Managed via RDS on AWS: automated backups, PITR, failover, no operational overhead

### Why Not

**MongoDB:** The data is highly relational — documents would require constant cross-collection joins that MongoDB handles poorly. NoSQL is not the right tool here.

**MySQL:** PostgreSQL is the modern default for new application development. Stronger standards compliance, better JSON support, and no licensing complexity.

**SQLite:** Development-only convenience database. No production viability for a multi-user, multi-connection platform.

---

## ORM — Prisma

Prisma is the ORM for all database access from the Next.js application.

- **Schema as the source of truth:** `schema.prisma` defines all models, relationships, and constraints. The database schema is always derived from it — never modified manually.
- **Type safety end-to-end:** Prisma generates TypeScript types from the schema. Any query that references a non-existent field fails at compile time, not at runtime.
- **Migration discipline:** All schema changes go through `prisma migrate dev` (local) → committed migration file → `prisma migrate deploy` (CI/staging/production). No manual `ALTER TABLE` statements ever.
- **Prisma 7 driver adapter:** Prisma 7 no longer reads `DATABASE_URL` implicitly at runtime. The client requires `@prisma/adapter-pg` — the connection string is passed explicitly via `new PrismaPg({ connectionString: process.env.DATABASE_URL })`. The CLI (migrate, generate, studio) reads from `prisma.config.ts`. See `planning/learnings/prisma-7-breaking-changes.md`.
- **No raw SQL in application code** except for analytics aggregation queries where Prisma's query builder would produce less readable SQL than the raw query. Raw queries still use parameterized inputs — no string interpolation.

---

## Full Schema

All tables, fields, indexes, and constraints. This is the authoritative data model reference.

### Enums

```
Role:               PARENT | STUDENT | TUTOR | ADMIN
SubscriptionTier:   FREE | CORE | AI | COACH | PREMIUM
SubscriptionStatus: ACTIVE | CANCELED | PAST_DUE | INCOMPLETE
AttemptType:        DIAGNOSTIC | PRACTICE
AttemptStatus:      IN_PROGRESS | COMPLETED | ABANDONED
SessionStatus:      SCHEDULED | COMPLETED | CANCELED
AiSessionStatus:    ACTIVE | COMPLETED | RATE_LIMITED | ABANDONED
MessageRole:        USER | ASSISTANT
```

`TestName`, `SectionName`, and `Difficulty` moved to Atlas along with the tables that used them (see ADR-008). ScoreLab stores `testId`/`sectionId` as opaque strings referencing Atlas records — it no longer needs local enums for content it doesn't own.

### Users & Accounts

```
users
  id                  String        @id @default(cuid())
  email               String        @unique
  googleId            String        @unique
  name                String
  role                Role          @default(PARENT)
  createdAt           DateTime      @default(now())
  updatedAt           DateTime      @updatedAt

  @@index([email])
  @@index([googleId])

studentProfiles
  id                  String        @id @default(cuid())
  parentUserId        String
  googleId            String        @unique   (the student's Google account ID; used for sign-in matching)
  firstName           String
  dateOfBirth         DateTime
  gradeLevel          Int?          (nullable — not all students are in a standard grade)
  createdAt           DateTime      @default(now())
  updatedAt           DateTime      @updatedAt

  parent              users         @relation(parentUserId)
  @@index([parentUserId])
  @@index([googleId])

  COPPA NOTE: No email address is stored for student profiles.
  All communication goes to the parent's email. No profile photos.
  Only firstName is collected — no last name required at the student level.
  googleId is stored to support Google OAuth sign-in; it is not a contact detail.

subscriptions
  id                        String        @id @default(cuid())
  studentProfileId          String        @unique   (one subscription per student)
  tier                      SubscriptionTier
  status                    SubscriptionStatus
  stripeSubscriptionId      String?       @unique   (null on FREE tier — no Stripe subscription)
  stripeCustomerId          String?       (null on FREE tier; belongs to the parent Stripe customer)
  sessionsPerMonth          Int?          (COACH and PREMIUM only; null on other tiers)
  sessionsRemaining         Int?          (COACH and PREMIUM only; shared bank of available sessions)
  pendingTier               SubscriptionTier?   (downgrade queued for next billing renewal)
  pendingSessionsPerMonth   Int?          (session count decrease queued for next renewal)
  currentPeriodEnd          DateTime?     (null on FREE tier)
  createdAt                 DateTime      @default(now())
  updatedAt                 DateTime      @updatedAt

  studentProfile            studentProfiles   @relation(studentProfileId)
  @@index([studentProfileId])
  @@index([stripeSubscriptionId])
```

### Test Structure — Moved to Atlas

`tests`, `testSections`, `domains`, `questions`, and `answerChoices` no longer live in ScoreLab's schema. They live in Atlas, the shared skills/question-bank service also consumed by Project Sauron (and later Project Mimir). See `Atlas/planning/data.md` for the authoritative schema (renamed there to `subjects`/`sections` to reflect that Atlas serves classroom content in addition to ACT/SAT) and ADR-008 for the rationale.

ScoreLab holds no local copy of question content. `testEnrollments`, `testAttempts`, and `studentAnswers` (below) reference Atlas `testId`/`sectionId`/`questionId` values as opaque strings — validated against the Atlas API at write time, with no local foreign key (Atlas is a separate database).

### Enrollments & Assessments

```
testEnrollments
  id                    String      @id @default(cuid())
  studentProfileId      String
  testId                String
  enrolledAt            DateTime    @default(now())
  diagnosticCompletedAt DateTime?   (null until diagnostic attempt is COMPLETED)

  @@unique([studentProfileId, testId])
  @@index([studentProfileId])

testAttempts
  id                  String        @id @default(cuid())
  studentProfileId    String
  testId              String
  attemptType         AttemptType
  status              AttemptStatus @default(IN_PROGRESS)
  startedAt           DateTime      @default(now())
  completedAt         DateTime?
  compositeScore      Float?        (null until COMPLETED)
  sectionScores       Json?         (null until COMPLETED — map of Atlas sectionId → { scale, scaleTableVersion, domains: { [atlasDomainId]: { correct, total } }, questionTypes: { [type]: { correct, total } } }. Keys are Atlas IDs, never names, so an Atlas rename (Atlas ADR-003) cannot break stored results)

  @@index([studentProfileId])
  @@index([studentProfileId, testId])
  @@index([studentProfileId, testId, attemptType])

studentAnswers
  id                  String        @id @default(cuid())
  attemptId           String
  questionId          String
  selectedChoiceId    String?       (Atlas answer choice ID; multiple choice only)
  responseText        String?       @db.Text  (Grid-In value or essay text; non-MC only)
  sectionId           String        (Atlas reference, snapshot at answer time)
  domainId            String        (Atlas reference, snapshot at answer time)
  questionType        String        (snapshot at answer time)
  isCorrect           Boolean
  timeSpentSeconds    Int
  answeredAt          DateTime      @default(now())
  (no updatedAt — immutable once written)

  @@unique([attemptId, questionId])   (one answer per question per attempt)
  @@index([attemptId])
  @@index([attemptId, questionId])

  CHECK constraint: exactly one of selectedChoiceId or responseText is set.

  Immutability enforcement:
  - Prisma extension (lib/db.ts) throws on any update/delete of studentAnswers
  - Database-level trigger (ADR-C007) always rejects UPDATE; rejects DELETE and
    TRUNCATE unless the transaction ran SET LOCAL scorelab.coppa_purge = 'on',
    which only the COPPA account-deletion and retention purge paths may do
  - Written only inside the submission transaction — never written incrementally

  Why the snapshot columns: question content lives in Atlas, so analytics
  cannot join studentAnswers → questions → domains locally. Storing the
  Atlas section/domain IDs and question type at answer time keeps domain
  breakdowns a single local GROUP BY, and keeps history accurate even if a
  domain is later split in Atlas (ADR-003). These are references, not content.
```

### Content & Communication

```
videos
  id                    String      @id @default(cuid())
  title                 String
  description           String      @db.Text
  tutorUserId           String
  testId                String?     (Atlas subject ID, by reference — no local FK)
  testSectionId         String?     (Atlas section ID, by reference)
  domainId              String?     (Atlas domain ID, by reference)
  cloudflareStreamId    String      @unique
  durationSeconds       Int
  publishedAt           DateTime?   (null = draft/processing; non-null = visible to subscribers)
  createdAt             DateTime    @default(now())

  @@index([testId])
  @@index([testSectionId])
  @@index([domainId])
  @@index([publishedAt])

videoViews
  id                    String      @id @default(cuid())
  videoId               String
  studentProfileId      String
  viewedAt              DateTime    @default(now())
  percentWatched        Int         (0–100)

  @@index([videoId])
  @@index([studentProfileId])

messageThreads
  id                    String      @id @default(cuid())
  studentProfileId      String
  subject               String?
  createdAt             DateTime    @default(now())
  lastMessageAt         DateTime    @default(now())

  @@index([studentProfileId])

messages
  id                    String      @id @default(cuid())
  threadId              String
  senderUserId          String      (no onDelete cascade yet, and students
                                     can't be senders; to be redesigned in #54)
  studentProfileId      String
  body                  String      @db.Text
  sentAt                DateTime    @default(now())
  (no updatedAt — immutable by design)

  @@index([threadId])
  @@index([studentProfileId])
  @@index([sentAt])

  Immutability enforcement: same two-layer pattern as studentAnswers (ADR-C007).
  No UPDATE is permitted at any layer, by any role, ever. DELETE happens only
  through the COPPA purge opt-in, never as an edit or moderation action.
```

### Scheduling

```
scheduledSessions
  id                    String      @id @default(cuid())
  studentProfileId      String
  tutorUserId           String
  scheduledAt           DateTime
  durationMinutes       Int
  teamsLink             String
  status                SessionStatus @default(SCHEDULED)
  tutorNotes            String?     @db.Text  (filled post-session)
  createdAt             DateTime    @default(now())
  updatedAt             DateTime    @updatedAt

  @@index([studentProfileId])
  @@index([tutorUserId])
  @@index([studentProfileId, scheduledAt])
  @@index([scheduledAt])
```

### AI Sessions

```
aiSessions
  id                    String      @id @default(cuid())
  studentProfileId      String
  status                AiSessionStatus @default(ACTIVE)
  startedAt             DateTime    @default(now())
  endedAt               DateTime?
  totalInputTokens      Int         @default(0)
  totalOutputTokens     Int         @default(0)
  estimatedCostCents    Int         @default(0)

  @@index([studentProfileId])
  @@index([studentProfileId, startedAt])

aiSessionMessages
  id                    String      @id @default(cuid())
  sessionId             String
  role                  MessageRole
  textContent           String      @db.Text
  ttsAudioUrl           String?     (Cloudflare R2 or S3 URL for stored audio)
  inputTokens           Int         @default(0)
  outputTokens          Int         @default(0)
  topicLockTriggered    Boolean     @default(false)
  sentAt                DateTime    @default(now())

  @@index([sessionId])
  @@index([sessionId, sentAt])
  @@index([topicLockTriggered])   (partial index — monitoring queries on guardrail events)
```

---

## Redis Data

Redis is used for four purposes. All keys are namespaced. Redis is not the source of truth for anything — it is always a cache or temporary state. Losing Redis (restart, eviction) is recoverable.

| Key pattern | Content | TTL | Recovery if lost |
|---|---|---|---|
| `test-attempt:{attemptId}:answers` | Hash: questionId → selectedChoiceId | 4 hours | Student must retake or resume from scratch |
| `rate-limit:ai:{studentProfileId}:daily` | Integer count | Until midnight UTC | Limits reset (conservative — student gets a fresh limit) |
| `rate-limit:ai:{studentProfileId}:monthly` | Integer count | Until end of month | Limits reset |
| `analytics:{studentProfileId}:progress` | JSON — cached progress query result | 5 minutes | Cache miss triggers fresh DB query |
| `questions:{testId}:{sectionId}` | JSON array — question bank for a section, fetched from Atlas | 1 hour | Cache miss triggers fresh Atlas API call, not a local DB query |
| `taxonomy:subjects`, `taxonomy:sections:{subjectId}`, `taxonomy:domains:{sectionId}` | JSON array — Atlas taxonomy | 1 hour | Cache miss triggers fresh Atlas API call |
| `scale-table:{sectionId}:active` | JSON — active Atlas scale table for a section (Atlas ADR-007) | 1 hour (the active version can change) | Cache miss triggers fresh Atlas API call |
| `scale-table:{sectionId}:v{version}` | JSON — a specific published scale table version | 30 days (published versions are never edited) | Cache miss triggers fresh Atlas API call |

**Redis failure behavior:** If Redis is unavailable, the application falls back gracefully for cache misses (re-query the database, or call Atlas for Atlas-backed keys). The Atlas cache waits at most 500ms for the first Redis connection, then skips the cache immediately while Redis is down, and never caches an Atlas error (`lib/atlas/cached-client.ts`). Rate limiting becomes unavailable — the fail-open behavior (allow the request) is acceptable for brief Redis outages. Staged test answers are the only data that cannot be recovered from a Redis failure. Students are warned that closing the browser during a test may cause answer loss.

---

## Data Privacy & COPPA Compliance

### What We Collect Per User Type

| Data point | Parent | Student (under 18) | Tutor |
|---|---|---|---|
| Email address | Yes | **No** | Yes |
| Google account ID (googleId) | Yes | Yes — required for sign-in | Yes |
| Full name | Yes | First name only | Yes |
| Date of birth | No | Yes (age gate + personalization) | No |
| Grade level | No | Optional | No |
| Billing address | Yes (Stripe) | **No** | No |
| Payment method | Yes (Stripe, tokenized) | **No** | No |
| Test answers | No | Yes | No |
| AI session transcripts | Read-only access | Yes | No |
| Message history | Read-only access | Yes | Yes |
| IP address | Yes (server logs) | Minimized (not stored in DB) | Yes |

**Principle:** Collect the minimum required to deliver the service. Student records contain no PII beyond first name and date of birth. All billing and contact information flows through the parent account.

### Data Deletion

When a parent requests account deletion:
1. All `studentProfiles` linked to the parent are deleted
2. All `testAttempts`, `studentAnswers`, `aiSessions`, `aiSessionMessages`, `videoViews`, and `messageThreads` linked to those student profiles are deleted
3. The parent `users` record is deleted
4. The `subscriptions` record is soft-deleted (retained for billing audit trail for 7 years, then purged)
5. Messages are deleted including the body — the `messages` table row is removed, not soft-deleted

**Exception:** If a message thread contains a legal hold (e.g., a dispute is open), deletion is deferred until the hold is released. This is an admin-level override logged in an audit table.

### Data Residency

All data is stored in AWS `us-east-2` (Ohio). No cross-region replication in V1. This is noted in the privacy policy.

### Future: Class Database Read Access (V2+, Not Scheduled)

Project Sauron (and later Project Mimir) will own a Class Database, populated from their Student Database, for schools/classes that purchase ScoreLab seats in bulk instead of parents signing up individually. ScoreLab may eventually read from that Class Database to support class-based rostering and bulk subscription management. This is explicitly **not** part of V1 — it is noted here only so that today's account/subscription model doesn't accidentally foreclose it. No schema changes are made for this now.

---

## Migration Discipline

All schema changes go through Prisma migrations. This is non-negotiable.

### Rules

1. **Never modify a migration file** after it has been applied to any environment. If a mistake was made, write a new migration that corrects it.
2. **Backward-compatible changes first.** Adding a column, adding a table, adding an index — these are safe to deploy before the code that uses them. Removing a column or table requires the code to stop referencing it in a prior deployment.
3. **Two-step for breaking changes:**
   - Step 1: Add the new column/table (deploy)
   - Step 2: Remove the old column/table in a subsequent migration (deploy after Step 1 is live everywhere)
4. **Never run `prisma migrate dev` against a production or staging database.** `migrate dev` can create shadow databases and reset state. `migrate deploy` only.
5. **Manual snapshots before major migrations:** Before any migration that alters existing data (not just schema), take a manual RDS snapshot. Document the snapshot ARN in the migration file as a comment.

### Naming Convention

Migration files are named by Prisma with a timestamp prefix. The descriptive suffix should be snake_case and describe what changed:

```
20260419_000000_init_schema
20260420_000000_add_topic_lock_triggered_to_ai_session_messages
20260421_000000_add_video_views_table
```

### `prisma migrate deploy` in CI

The Next.js build step in both the Vercel deployment and the GitHub Actions pipeline runs `prisma migrate deploy` before starting the application. Migrations run automatically on every deployment. If a migration fails, the deployment fails and the previous version continues serving traffic.

---

## Backup & Recovery

| Asset | Mechanism | Retention | RTO | RPO |
|---|---|---|---|---|
| PostgreSQL (RDS) | Automated daily snapshots + continuous WAL archiving | 7 days | < 1 hour (restore from snapshot) | < 5 minutes (PITR) |
| PostgreSQL (pre-migration manual snapshot) | Manual RDS snapshot | Until manually deleted | < 30 minutes | Point-in-time of snapshot |
| Redis (ElastiCache) | Not backed up — Redis is a cache only | N/A | Immediate (empty cache, app re-warms) | N/A |
| Terraform state (S3) | S3 versioning enabled | 30 days of versions | Immediate | Prior version |

**Recovery procedure for database:** Documented in `documentation.md` (runbooks). The short version: restore RDS snapshot to a new instance, update the `DATABASE_URL` secret in Secrets Manager, restart the ECS task. Prisma does not need to run migrations on a restored snapshot — the schema is already applied.
