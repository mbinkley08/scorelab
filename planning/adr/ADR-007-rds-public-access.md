# ADR-007 — Public RDS in Phase 0 (Vercel → RDS connectivity)
**Date:** 2026-05-03
**Status:** Accepted

## Decision
RDS PostgreSQL is deployed with `publicly_accessible = true` in Phase 0. SSL is required via RDS parameter group. Before launch, this is replaced with Option B (see Issue #28).

## Context
Vercel serverless functions run on Vercel's infrastructure, entirely outside the AWS VPC. RDS in a private subnet cannot be reached from Vercel. AWS RDS Proxy is also VPC-internal and explicitly states: "RDS Proxy can't be accessed from outside the VPC." There is no way to keep RDS private and allow Vercel to connect without additional infrastructure.

## Alternatives Considered

**Option B — PgBouncer on ECS behind a Network Load Balancer (chosen pre-launch path)**
Vercel → NLB (TCP 5432) → ECS PgBouncer → private RDS. RDS stays private. PgBouncer handles connection pooling, which is important for serverless. This is the right long-term architecture and is tracked in Issue #28.

**RDS Proxy**
Does not solve the problem. RDS Proxy resolves to a private VPC IP and cannot be reached from outside the VPC.

**Move Next.js to ECS (same VPC as RDS)**
Eliminates the connectivity problem entirely, but means abandoning Vercel — losing preview deployments, edge functions, and the simplicity of the Vercel DX. Not worth it for Phase 0.

**Managed database (Neon, Supabase)**
Designed for edge/serverless but requires changing the data layer away from AWS RDS. Not appropriate given the COPPA data requirements and our AWS-first architecture.

## Reasoning
Phase 0 is development and early testing. No real user data, no live Stripe payments. `publicly_accessible = true` with SSL required and a strong random password (stored in Secrets Manager) is acceptable risk for this phase. It unblocks development without adding infrastructure complexity.

## Tradeoffs
The RDS endpoint is reachable from the public internet on port 5432. Mitigations in place: SSL required (`rds.force_ssl = 1`), 32-character random password, no public documentation of the endpoint, deletion protection enabled. This is not acceptable for production with real student data — Issue #28 must be resolved before launch.

## How to switch to Option B (Issue #28)
1. Add `modules/pgbouncer/` — ECS service running PgBouncer + NLB (TCP 5432) in public subnets
2. In `modules/rds/main.tf`: set `db_publicly_accessible = false`, remove `aws_security_group_rule.rds_inbound_public`, add ingress from PgBouncer security group
3. Update `DATABASE_URL` Vercel env var to point to the NLB DNS name
4. Zero application code changes required — Prisma is agnostic to whether it connects to RDS directly or through a pooler
