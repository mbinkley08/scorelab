# Infrastructure & DevOps — ScoreLab

---

## Environments

Three environments. Each is isolated — no shared databases, no shared secrets.

| Environment | Purpose | Infrastructure |
|---|---|---|
| **Local** | Development and testing on the developer's machine | Docker Compose |
| **Staging** | Pre-launch integration testing; mirrors production | Full AWS stack + Vercel preview deployment |
| **Production** | Live platform serving real users | Full AWS stack + Vercel Pro production deployment |

Staging is not a permanent environment — it is spun up when needed and torn down after validation to save cost. Terraform makes this straightforward.

---

## Local Development

All services run locally via Docker Compose. No cloud resources are needed for day-to-day development.

### Services in Docker Compose

```yaml
services:
  app:          # Next.js (port 3000)
  ai-service:   # Python/FastAPI (port 8000)
  postgres:     # PostgreSQL 16 (port 5432)
  redis:        # Redis 7 (port 6379)
```

### Starting the Local Dev Environment (PowerShell)

ScoreLab runs on port **3000**. Project Bourne runs on port **3001**. Do not run both on 3000 simultaneously — Google OAuth is configured for port 3000 only.

If port 3000 is already in use from a previous session (process survives terminal close on Windows):

```powershell
netstat -ano | findstr :3000   # find the PID
taskkill /PID <PID> /F         # kill it
```

Start ScoreLab for day-to-day development (start only the backing services, then run Next.js on the host):

```powershell
cd C:\Users\mbink\IdeaProjects\ScoreLab
docker compose up -d postgres redis
cd app
npm run dev
```

Then visit `http://localhost:3000`. **Check the port in the `npm run dev` startup output.** If it says 3001, something else owns 3000 and Google sign-in will silently bounce back to the login page.

Do **not** run plain `docker compose up -d` before `npm run dev`. It also starts the `app` container on port 3000, so the dev server moves to 3001. Google then sends the OAuth callback (`NEXTAUTH_URL`) to the container, a separate older copy of the app, and sign-in never completes. See `learnings/nextauth-url-port-mismatch.md`. Plain `docker compose up` is only for running the full stack in containers. If the `app` container is already running: `docker compose stop app`.

Until #57 adds a sign-out button, sign out at `http://localhost:3000/api/auth/signout` to switch between parent and student accounts.

To generate `NEXTAUTH_SECRET` on Windows (no openssl available):

```powershell
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
```

---

### Secrets (Local)

All secrets live in a `.env` file at the repo root. Docker Compose reads it automatically. `.env` is gitignored. `.env.example` is committed and documents every required variable with instructions for generating or obtaining values.

Required local secrets:

| Variable | Purpose | How to obtain |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | Auto-composed from DB container |
| `REDIS_URL` | Redis connection string | Auto-composed from Redis container |
| `ATLAS_BASE_URL` | Atlas API base URL | Leave blank to use the fixture-backed `FakeAtlasClient`; set to a local or staging Atlas to call it |
| `ATLAS_API_KEY` | Atlas service key (`X-Internal-API-Key`) | Issued by Atlas; set both Atlas variables or neither (setting only one makes `createAtlas()` throw on first use) |
| `NEXTAUTH_SECRET` | NextAuth.js signing secret | `openssl rand -base64 32` |
| `NEXTAUTH_URL` | NextAuth.js base URL | `http://localhost:3000` |
| `GOOGLE_CLIENT_ID` | Google OAuth2 | Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | Google OAuth2 | Google Cloud Console |
| `STRIPE_SECRET_KEY` | Stripe (test mode key in local) | Stripe Dashboard |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret | `stripe listen` CLI |
| `ANTHROPIC_API_KEY` | Claude API | Anthropic Console |
| `OPENAI_API_KEY` | OpenAI TTS | OpenAI Platform |
| `CLOUDFLARE_STREAM_ACCOUNT_ID` | Cloudflare Stream | Cloudflare Dashboard |
| `CLOUDFLARE_STREAM_API_TOKEN` | Cloudflare Stream | Cloudflare Dashboard |
| `INTERNAL_API_KEY` | Next.js → Python service auth | `openssl rand -base64 32` |

### Local Stripe Webhooks

Stripe webhooks in production are sent to the live URL. Locally, the Stripe CLI is used to forward webhook events:

```
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

This requires the Stripe CLI installed locally. The `STRIPE_WEBHOOK_SECRET` printed by the CLI is what goes in `.env`.

---

## CI/CD Pipelines

One GitHub Actions workflow per service. Per best-practices.md — a change to the Next.js app does not trigger the Python service pipeline.

### Next.js Pipeline (`.github/workflows/nextjs.yml`)

**Triggers:** Push to `main` where `app/**` files changed; pull requests targeting `main`

**Stages:**
0. Dependency audit (`npm audit --omit=dev --audit-level=high`), a separate job that runs in parallel and gates both deploy jobs (ADR-C009)
1. ESLint + TypeScript type check (`tsc --noEmit`)
2. Unit tests (Vitest)
3. Integration tests (against PostgreSQL service container in CI runner)
4. `next build` — verifies the production build succeeds
5. **On merge to `main`:** Deploy to Vercel (production)
6. **On pull request:** Vercel creates a preview deployment automatically (handled by the Vercel GitHub integration — no explicit step needed in the workflow)

### Python AI Service Pipeline (`.github/workflows/ai-service.yml`)

**Triggers:** Push to `main` where `ai-service/**` files changed; pull requests targeting `main`

**Stages:**
1. Ruff lint + format check
2. pytest unit tests
3. pytest integration tests
4. Docker image build
5. **On merge to `main`:** Push image to ECR, update ECS service (rolling deployment)

### Infrastructure Pipeline (`.github/workflows/infra.yml`)

**Triggers:** Push to `main` where `infra/**` files changed; pull requests targeting `main`

**Stages:**
1. `terraform fmt` check
2. `terraform validate`
3. `terraform plan` (output posted as PR comment)
4. **On merge to `main`:** `terraform apply` (staging)
5. **On release tag:** `terraform apply` (production) — requires manual approval in GitHub Actions environment

---

## AWS Infrastructure

### Resource Map

| Resource | Service | Purpose |
|---|---|---|
| VPC | Networking | Isolated network for all AWS resources |
| Private subnets (x2, multi-AZ) | Networking | RDS, ElastiCache, ECS Python service |
| Public subnets (x2, multi-AZ) | Networking | ALB (Python service), NAT Gateway |
| RDS PostgreSQL 16 (db.t3.small) | Database | Primary data store |
| ElastiCache Redis 7 (cache.t3.micro) | Cache | Sessions, rate limiting, analytics cache |
| ECS Cluster | Compute | Hosts Python AI service |
| ECS Fargate Task (Python) | Compute | Python/FastAPI AI service container |
| ECR Repository | Registry | Docker images for Python service |
| ALB (Application Load Balancer) | Networking | HTTPS endpoint for Python service |
| S3 Bucket (assets) | Storage | Static assets, backups |
| S3 Bucket (terraform state) | State | Terraform remote state |
| DynamoDB Table (tf-lock) | State | Terraform state locking |
| CloudFront Distribution | CDN | Static asset delivery |
| ACM Certificate | TLS | HTTPS for all public endpoints |
| Route 53 Hosted Zone | DNS | scorelab.com DNS management |
| AWS Secrets Manager | Secrets | All production secrets |
| IAM Roles + Policies | Auth | Least-privilege roles for each service |
| CloudWatch | Observability | Logs, metrics, alarms |

### Networking Note: Vercel → Python Service

Vercel serverless functions run on Vercel's infrastructure outside the AWS VPC. The Python service cannot be VPC-internal and reachable from Vercel simultaneously. Resolution:

- The Python service ALB is **internet-facing** with HTTPS
- A **shared internal API key** (`INTERNAL_API_KEY`) is required on every request as an `X-Internal-API-Key` header
- The Python service rejects any request missing or presenting an invalid key — this is the first check in FastAPI middleware before any route logic runs
- The `INTERNAL_API_KEY` value lives in AWS Secrets Manager (injected into the ECS task) and in Vercel's environment variables (injected into Next.js API routes)
- No public documentation exists for the Python service URL — security by obscurity is supplementary, not primary; the API key is the actual control
- **Future hardening (post-launch):** Add an AWS WAF rule to the ALB restricting inbound traffic to Vercel's published IP ranges, reducing exposure further

### RDS Configuration

- Engine: PostgreSQL 16
- Instance: db.t3.small (upgrade to db.t3.medium at ~500 active users)
- Multi-AZ: disabled in staging, enabled in production (automatic failover)
- Automated backups: daily, 7-day retention
- Point-in-time recovery: enabled
- Storage: 20GB gp3, auto-scaling enabled up to 100GB
- No public access: accessible only from within the VPC private subnets

### ECS Fargate (Python Service)

- Task size: 0.5 vCPU / 1GB memory (upgrade to 1 vCPU / 2GB if AI sessions show latency under load)
- Desired count: 1 (production); auto-scaling target: CPU utilization > 70%
- Rolling deployments: minimum 50% healthy during deploy
- Health check: `GET /health` on the Python service, 200 response required
- Task execution role: read-only access to the specific Secrets Manager secrets this service needs (Anthropic key, OpenAI key, Internal API key) — nothing else

---

## Secrets Management (Production)

All production secrets are stored in AWS Secrets Manager. No secrets in environment files, Docker images, or source code in production.

ECS task definitions reference secrets by ARN; ECS fetches the value at task launch and injects it as an environment variable. The Python service code itself has no AWS SDK dependency for secrets.

Vercel environment variables hold the Next.js-specific secrets (NextAuth, Google OAuth, Stripe, Cloudflare Stream, Internal API Key, database URL). These are set in the Vercel project dashboard and are not in source code.

| Secret | Held by | Service that reads it |
|---|---|---|
| `DATABASE_URL` | Vercel env vars | Next.js |
| `REDIS_URL` | Vercel env vars | Next.js (Upstash `rediss://` URL, #56; required in production) |
| `ATLAS_BASE_URL` | Vercel env vars | Next.js (required in production) |
| `ATLAS_API_KEY` | Vercel env vars | Next.js (required in production; never sent to the browser, read only in `app/lib/atlas/`) |
| `NEXTAUTH_SECRET` | Vercel env vars | Next.js |
| `GOOGLE_CLIENT_ID/SECRET` | Vercel env vars | Next.js |
| `STRIPE_SECRET_KEY` | Vercel env vars | Next.js |
| `STRIPE_WEBHOOK_SECRET` | Vercel env vars | Next.js |
| `CLOUDFLARE_STREAM_ACCOUNT_ID/TOKEN` | Vercel env vars | Next.js |
| `INTERNAL_API_KEY` | Vercel env vars + Secrets Manager | Next.js (caller) + Python (validator) |
| `ANTHROPIC_API_KEY` | Secrets Manager | Python service |
| `OPENAI_API_KEY` | Secrets Manager | Python service |

**IAM least-privilege:** The ECS task execution role for the Python service is granted `secretsmanager:GetSecretValue` only for the three secrets it needs (Anthropic, OpenAI, Internal API Key). It cannot read the Stripe key, the database URL, or any other secret.

---

## Cron Jobs

Scheduled background tasks run as Vercel Cron Jobs (see ADR-005). Each cron job invokes an internal Next.js API route on a defined schedule configured in `vercel.json`.

### Security

Vercel sets an `Authorization: Bearer <CRON_SECRET>` header on every cron invocation. Every cron API route must validate this header and return 401 for all other callers. `CRON_SECRET` is stored as a Vercel environment variable.

### Current Cron Jobs

| Job | Route | Schedule | Purpose |
|---|---|---|---|
| Low-session balance notification | `POST /api/cron/session-balance-alert` | Daily at 9:00 AM ET | Email parents with `sessionsRemaining > 2` and billing cycle ending within 10 days |

### Failure Handling

Vercel Cron Jobs do not retry on failure. Each cron route must:
- Be idempotent (safe to run multiple times)
- Log failures via structured logging so CloudWatch captures them
- Return 2xx on success, 5xx on failure (Vercel logs non-2xx responses)

---

## Domain & DNS

- **Domain:** scorelab.com (register before Phase 0 launch)
- **DNS provider:** Route 53 (hosted zone for scorelab.com)
- **TLS:** ACM certificate for `scorelab.com` and `*.scorelab.com` (wildcard covers all subdomains)

| Subdomain | Routes to | Purpose |
|---|---|---|
| `scorelab.com` | Vercel | Main application |
| `www.scorelab.com` | Vercel (redirect to apex) | Standard redirect |
| `ai.scorelab.com` | ALB → ECS Python service | Internal AI service (API key protected) |

Vercel handles the `scorelab.com` DNS mapping via CNAME or A record as per their documentation. The `ai.scorelab.com` subdomain points to the ALB.

---

## IaC — Terraform

All AWS resources are provisioned via Terraform. No manual resource creation in the AWS console (except initial S3 bucket + DynamoDB table for Terraform state itself — bootstrapped once).

### Directory Structure

```
infra/
├── main.tf
├── variables.tf
├── outputs.tf
├── terraform.tfvars.example   # committed; actual .tfvars gitignored
├── modules/
│   ├── vpc/
│   ├── rds/
│   ├── elasticache/
│   ├── ecs/
│   ├── ecr/
│   ├── alb/
│   ├── s3/
│   ├── cloudfront/
│   ├── route53/
│   ├── acm/
│   ├── secrets/
│   └── iam/
└── environments/
    ├── staging.tfvars
    └── production.tfvars
```

### Remote State

Terraform state is stored in S3 with DynamoDB locking:

```
S3 bucket:    scorelab-terraform-state
DynamoDB:     scorelab-terraform-locks
Region:       us-east-2
```

The S3 bucket and DynamoDB table are created manually once as a bootstrap step and are never managed by Terraform itself.

---

## Deployment Summary

| Component | Deploy mechanism | Trigger |
|---|---|---|
| Next.js (production) | Vercel auto-deploy | Merge to `main` |
| Next.js (preview) | Vercel preview deploy | Pull request opened/updated |
| Python AI service | GitHub Actions → ECR → ECS rolling update | Merge to `main` (ai-service/** changed) |
| AWS infrastructure | GitHub Actions → Terraform apply | Merge to `main` (infra/** changed) |
| Database migrations | Prisma migrate deploy (run in Next.js startup) | Every Next.js deployment |
| Production infra changes | GitHub Actions → Terraform apply + manual approval | Release tag |
