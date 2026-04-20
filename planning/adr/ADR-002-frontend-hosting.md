# ADR-002 — Frontend Hosting: Vercel vs. AWS ECS Fargate
**Date:** 2026-04-19
**Status:** Accepted

## Decision
Use **Vercel Pro** to host the Next.js application.

## Context
The Next.js app needs a production hosting environment. The rest of the infrastructure (Python AI service, PostgreSQL, Redis) runs on AWS. Two approaches were evaluated for the Next.js layer specifically.

## Alternatives Considered

**AWS ECS Fargate:**
- Containerize the Next.js app and run it on ECS Fargate behind an Application Load Balancer
- Consistent with the rest of the AWS infrastructure stack
- Full control over compute, networking, and deployment pipeline
- Estimated cost: ~$25/month (Fargate) + ~$18/month (ALB) = ~$43/month

Ruled out because: Next.js on ECS requires manual configuration of several features that Vercel provides automatically — streaming server components, edge runtime, incremental static regeneration, and image optimization. These are not impossible on ECS, but each requires non-trivial Dockerfile and infrastructure work. The engineering time has higher value elsewhere in V1. If the Vercel relationship becomes untenable, migration to ECS is well-documented and achievable.

## Reasoning

Vercel is built by the Next.js team. The integration is first-class:

- **Zero-config deployment:** `git push` deploys. No Dockerfile to maintain for the frontend, no ECR push, no ECS task definition updates.
- **Preview deployments:** Every pull request gets a unique preview URL automatically — useful for reviewing UI changes before merging.
- **Native Next.js features:** Server Components streaming, edge middleware, ISR, and image optimization work without any additional configuration. On ECS these require custom setup.
- **Cost:** Vercel Pro is $20/month — $23/month cheaper than ECS + ALB at equivalent scale in early stages.
- **Separation of concerns:** Next.js (Vercel) handles the frontend; AWS handles the data layer (RDS, ElastiCache) and the AI service (ECS Fargate). Each is on the right platform for its purpose.

The Python/FastAPI AI service remains on AWS ECS Fargate regardless of this decision. The Next.js app calls it over an internal-facing URL — the hosting provider for Next.js does not change how that service-to-service call works.

## Tradeoffs
- **Vendor dependency:** Deployment pipeline depends on Vercel. If Vercel changes pricing, terms, or has an outage, the deployment path is affected. Mitigated by: the codebase is standard Next.js and can be containerized and moved to ECS with a known migration path.
- **Split infrastructure:** Two vendors (Vercel + AWS) instead of one. Minor operational overhead — one additional dashboard, one additional set of environment variables to manage.
- **Cost scales with traffic:** Vercel Pro includes generous limits; heavy traffic (bandwidth, function invocations) beyond those limits incurs additional charges. Re-evaluate if traffic grows significantly beyond the included tier.
