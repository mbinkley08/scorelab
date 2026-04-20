# Documentation — ScoreLab

---

## Philosophy

Documentation has one job: reduce the time it takes to answer a question. User docs answer "how do I use this?" Runbooks answer "how do I fix this?" READMEs answer "how do I run this?" If any of those questions require hunting through code or memory to answer, the documentation has failed.

Three rules:
1. **Documentation is part of the definition of done.** A feature is not complete until the relevant doc reflects it. This applies to user-facing features (help content), operational procedures (runbooks), and code (READMEs).
2. **Stale documentation is worse than no documentation.** A wrong runbook costs more time than no runbook. When something changes, the doc changes in the same PR.
3. **Documentation lives close to what it documents.** READMEs live in the repo. Runbooks live in the repo. User help content lives in the app. Nothing important lives only in someone's head or in a Notion page that requires a login to access.

---

## README Files

Four README files are required. Each is committed to the repo and kept current.

### Root `README.md`

Audience: any developer who clones the repo for the first time.

Required sections:
- What ScoreLab is (two sentences — not a marketing pitch)
- System architecture overview (link to `planning/architecture.md`)
- Prerequisites (Node.js version, Python version, Docker, Stripe CLI)
- How to run the full stack locally:
  ```
  cp .env.example .env
  # fill in .env values per the instructions in the file
  docker compose up
  ```
- How to run database migrations: `npx prisma migrate dev`
- Links to service-level READMEs
- Links to planning docs (`planning/` directory)

### `app/README.md` (Next.js)

Audience: developer working on the Next.js application.

Required sections:
- What the service does
- How to run standalone (without Docker Compose): `npm install && npm run dev`
- All required environment variables with descriptions (mirrors `.env.example`)
- How to run unit tests: `npm run test`
- How to run integration tests: `npm run test:integration` (CI only — note the Windows constraint)
- How to run the linter: `npm run lint`
- How to run TypeScript type check: `npm run typecheck`
- Prisma commands reference: migrate, generate, studio

### `ai-service/README.md` (Python/FastAPI)

Audience: developer working on the Python AI service.

Required sections:
- What the service does
- How to run standalone: `pip install -r requirements.txt && uvicorn main:app --reload`
- All required environment variables
- How to run tests: `pytest`
- How to run the linter: `ruff check .`
- API endpoints summary (brief — full docs at `/docs` when running)
- Note on prompt template files: where they live, how to update them

### `infra/README.md` (Terraform)

Audience: developer managing AWS infrastructure.

Required sections:
- What this Terraform configuration provisions
- Prerequisites (Terraform version, AWS CLI, configured AWS credentials)
- How to initialize: `terraform init`
- How to plan: `terraform plan -var-file=environments/staging.tfvars`
- How to apply: `terraform apply -var-file=environments/staging.tfvars`
- Remote state setup (S3 bucket + DynamoDB — the bootstrap that must exist first)
- How to destroy a staging environment (and the warning about doing it to production)

---

## API Documentation

### Next.js API Routes

ScoreLab does not expose a public API in V1. The Next.js API routes are internal — consumed only by the Next.js frontend. However, a machine-readable OpenAPI spec is generated and used for two purposes:

1. **TypeScript client generation:** The API client used by Client Components is generated from the OpenAPI spec. This ensures the frontend is always type-safe against the backend contract.
2. **Developer reference:** The spec serves as a human-readable description of all endpoints, their inputs, and their responses.

**Implementation:** `zod-to-openapi` generates the OpenAPI spec from the Zod schemas already defined on every API route. No duplicate schema work — the validation schema and the documentation schema are the same object. Spec is served at `/api/docs` in development; not exposed in production.

### Python/FastAPI AI Service

FastAPI generates OpenAPI documentation automatically from Pydantic models and route annotations. Available at:
- `/docs` — Swagger UI (development only; disabled in production via `docs_url=None`)
- `/redoc` — ReDoc (development only)

The Python service's OpenAPI spec is not consumed by the Next.js frontend directly (Next.js calls the service via a proxy route), but it serves as the contract reference for the internal HTTP interface between services.

---

## User-Facing Help Content

Help content lives as static pages within the Next.js app — no third-party help center tool in V1. A dedicated `/help` section with subpages covers the questions users actually ask.

### Parent Help Pages

| Page | Content |
|---|---|
| `/help/getting-started` | Step-by-step: sign up, create student profile, enroll in a test, choose a subscription, take the diagnostic |
| `/help/understanding-results` | What the diagnostic score means; how domain breakdowns are calculated; what to do with the results |
| `/help/scheduling-a-session` | How to view available slots, book a session, and what to expect; where to find the Teams link |
| `/help/subscription-management` | How to upgrade, downgrade, or cancel; billing cycle; refund policy; what happens after cancellation |
| `/help/messaging` | How messaging works; why messages cannot be edited or deleted (framed as a trust and safety feature, not a limitation) |
| `/help/privacy-and-safety` | How student data is protected; COPPA overview in plain language; how to request data deletion |

### Student Help Pages

| Page | Content |
|---|---|
| `/help/taking-a-test` | How the diagnostic works; how to navigate questions; changing answers before submission; what happens after submitting |
| `/help/ai-tutor` | What the AI tutor can help with; how to get the most out of a session; why it won't just give you the answer (framed positively — the process is the point) |
| `/help/videos` | How to browse the video library; which videos to watch based on your results |
| `/help/asking-questions` | How to write a good question for the tutor; what to expect for response time |

### Tutor Help Pages (Internal — Tutor Role Only)

| Page | Content |
|---|---|
| `/help/tutor/student-dashboard` | How to read the session prep card; what each metric means |
| `/help/tutor/responding-to-messages` | Message thread navigation; response time expectations; what not to put in writing |
| `/help/tutor/uploading-videos` | Upload process; how to tag videos by test/section/domain; publishing vs. draft state |
| `/help/tutor/managing-sessions` | How to set available slots; how to confirm bookings; how to add post-session notes |

### Writing Style for Help Content

- Plain language — no jargon, no technical terms
- Second person ("You can...") — not passive voice ("Users are able to...")
- Short paragraphs, numbered steps for procedures
- Every help page ends with: "Still have questions? Send a message to your tutor" (for students) or "Contact support at [email]" (for parents)

---

## Runbooks

Runbooks are step-by-step operational procedures for situations that require careful execution. They live in `planning/runbooks/` as individual markdown files. Each runbook is written before the situation it addresses is ever encountered — not during the incident.

### Required Runbooks (written by Phase 5)

| Runbook | Trigger |
|---|---|
| `database-restore.md` | RDS failure; data corruption; recovery from backup |
| `deployment-rollback.md` | Bad deploy identified post-merge; how to revert Vercel + ECS |
| `secret-rotation.md` | Suspected secret exposure; scheduled rotation |
| `stripe-dispute.md` | Chargeback or dispute filed; how to respond via Stripe Dashboard |
| `coppa-deletion-request.md` | Parent requests deletion of all student data |
| `account-suspension.md` | Abuse detected; how to suspend a user account and what to communicate |
| `ai-cost-anomaly.md` | Daily AI cost alarm fires; how to investigate and contain |
| `eu-user-threshold.md` | GDPR threshold alarm fires; immediate steps before accepting more EU sign-ups |

### Runbook Format

Every runbook follows the same structure:

```
# Runbook: [Title]
Last verified: YYYY-MM-DD

## When to use this runbook
[One or two sentences describing the trigger condition]

## Before you start
[Prerequisites, access needed, things to check first]

## Steps
1. Step one
2. Step two
...

## Verification
[How to confirm the procedure worked]

## Rollback
[What to do if the procedure makes things worse]

## Notes
[Known gotchas, edge cases, things that have gone wrong before]
```

The "Last verified" date is updated every time someone actually executes the runbook. A runbook that hasn't been verified in over a year is treated as potentially stale.

---

## Maintenance Discipline

### What triggers a documentation update

| Change | Documentation that must be updated |
|---|---|
| New API route added | API spec (automatic via zod-to-openapi); README if it changes setup |
| Environment variable added or removed | `.env.example`; relevant service README; `infrastructure-devops.md` secrets table |
| New user-facing feature shipped | Relevant help page written or updated before launch |
| Schema change (Prisma migration) | `data.md` schema section if the change is significant |
| New operational procedure identified | New runbook written before the situation is encountered |
| Planning doc diverges from implementation | Planning doc updated in the same PR that changes the implementation |
| Runbook executed in a real incident | Runbook reviewed and "Last verified" date updated |

### What documentation does not need to cover

- How code works internally — well-named functions and types do this
- Why a decision was made — that belongs in an ADR, not in a README or help page
- Current task status or in-progress work — that belongs in GitHub Issues, not in docs

### Versioning

Documentation does not have separate versioning. It lives in the same repo as the code and is versioned with it. The `main` branch docs always reflect the current production state.
