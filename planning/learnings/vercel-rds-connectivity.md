# Vercel → RDS Connectivity

**Related issues:** #8, #27, #28 | **Related ADR:** ADR-007

---

## ELI5

Vercel runs your Next.js app on servers you don't control, outside of AWS. Your database (RDS) lives inside a private AWS network. By default, servers outside AWS can't reach inside that private network — like trying to call a phone number that doesn't have a public listing. This is a real architectural problem that needs a deliberate solution.

---

## The Problem

Vercel serverless functions run on Vercel's infrastructure — completely outside the AWS VPC. Standard AWS networking assumptions break:

- **RDS in a private subnet**: unreachable from Vercel. No route in.
- **RDS Proxy**: also VPC-internal. AWS documentation explicitly states "RDS Proxy can't be accessed from outside the VPC."
- **VPC Peering**: connects two VPCs, not a VPC to Vercel's external infrastructure.
- **PrivateLink**: enterprise feature; requires Vercel Pro/Enterprise and significant setup.

There is no "private tunnel" option that works out of the box with Vercel's standard (non-enterprise) offering.

---

## Options Compared

### Option A — Public RDS (ScoreLab Phase 0 choice)

```text
Vercel → public internet → RDS (publicly_accessible = true)
```

**How:** Set `publicly_accessible = true` on the RDS instance. RDS gets a public DNS name. Vercel connects using standard `DATABASE_URL`. SSL required via `rds.force_ssl = 1` parameter.

**Security mitigations in place:**
- 32-character random password in Secrets Manager
- SSL required — connection rejected without it
- `deletion_protection = true`
- RDS endpoint not published anywhere; security by obscurity is supplementary

**Risk:** Port 5432 is open to the internet. Strong credentials + SSL bring this to acceptable risk for a development/pre-launch environment with no real user data. Not acceptable for production with student data.

**Terraform variable:** `db_publicly_accessible = true` (staging). The isolation of this into a single variable and a single SG rule is intentional — see Option B switchover below.

---

### Option B — PgBouncer on ECS behind NLB (ScoreLab pre-launch target, Issue #28)

```text
Vercel → NLB (TCP port 5432) → ECS PgBouncer → private RDS
```

**How:** Run PgBouncer (a lightweight Postgres connection pooler) as an ECS Fargate service. Put a Network Load Balancer (NLB) in public subnets with a TCP listener on port 5432. Vercel's `DATABASE_URL` points to the NLB DNS name. RDS stays private.

**Why PgBouncer is worth it beyond security:**
PgBouncer isn't just a security wrapper — it's a connection pooler. Serverless functions (Vercel) open a new database connection on every invocation and close it when done. PostgreSQL has a hard limit on concurrent connections. Without a pooler, a burst of Vercel invocations can exhaust RDS connections. PgBouncer maintains a small persistent pool to RDS and multiplexes many short-lived client connections through it.

**What changes when switching from Option A → Option B (no application code changes):**

| What changes | Where |
|---|---|
| Add `modules/pgbouncer/` | New Terraform module: ECS service, task definition, NLB, target group, SG |
| `db_publicly_accessible = false` | `production.tfvars` (already set to `false`) and `staging.tfvars.example` |
| Remove `aws_security_group_rule.rds_inbound_public` | `modules/rds/main.tf` (isolated, one resource) |
| Add SG rule: RDS inbound from PgBouncer SG | `modules/rds/main.tf` |
| Update `DATABASE_URL` | Vercel environment variable — change host to NLB DNS name |

Zero Prisma changes. Zero Next.js code changes. Prisma connects via `DATABASE_URL`; it doesn't know or care whether the endpoint is RDS directly or a pooler.

---

### Option C — Move Next.js to ECS (same VPC as RDS)

```text
ECS Fargate (Next.js) → private VPC → RDS (private subnet)
```

No connectivity problem at all — both services are in the same VPC. But this means abandoning Vercel: losing instant preview deployments per PR, edge functions, the Vercel DX, and everything that comes with the Vercel platform.

This is the architecturally cleanest option but has the highest operational cost in development speed. ADR-002 chose Vercel for good reasons. Not chosen.

---

### Option D — Managed serverless Postgres (Neon, Supabase)

Services like Neon and Supabase are designed from the ground up for serverless clients. They handle connection pooling themselves and expose public endpoints. Neon's serverless driver is specifically optimized for edge/Vercel environments.

Tradeoff: you're no longer on AWS RDS. Migration from RDS to Neon requires data migration and potentially driver changes. Not appropriate for ScoreLab given the AWS-first architecture and COPPA data requirements that benefit from having full control over infrastructure.

---

## Why RDS Proxy Doesn't Help

A common first instinct is to use RDS Proxy as a connection pooler. This works well when the app and the proxy are both inside the VPC (e.g., Lambda → RDS Proxy → RDS). But Vercel is outside the VPC. RDS Proxy endpoints resolve to private IPs — there is no public endpoint option. This is not a configuration issue; it's a fundamental constraint of how RDS Proxy is designed.

---

## Project Bourne Decision

Identical architectural problem applies to Project Bourne if it uses Vercel + RDS. The same three options apply. This note should be referenced when Project Bourne reaches infrastructure design.

---

## Key Takeaway for Future Reference

Whenever you use Vercel (or any external serverless platform) with a private AWS database, you must pick one of these patterns explicitly. There is no automatic solution. The decision should be an ADR because it affects security posture, cost, and operational complexity.
