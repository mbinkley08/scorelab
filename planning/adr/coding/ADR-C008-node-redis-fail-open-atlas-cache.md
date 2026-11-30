# ADR-C008 — node-redis client with a fail-open Atlas cache
**Date:** 2026-11-29
**Status:** Accepted

## Decision
ScoreLab's Atlas cache layer (`app/lib/atlas/`) uses **node-redis** (`redis` package, v6) behind a two-method `CacheStore` interface, and the cache **fails open**:
- Any cache failure (Redis down, slow first connect, corrupt entry) is treated as a miss, and the request is served from Atlas
- The offline queue is disabled, so commands reject immediately while Redis is down instead of waiting
- The first connection attempt is waited on for at most 500ms. After that, a not-ready client rejects at once while node-redis reconnects in the background
- Atlas errors are never cached
- In production, a missing `REDIS_URL` is a startup error, not a silent fallback to an in-memory cache

## Context
#53 introduced ScoreLab's first Redis client. Test delivery and scoring read the question pool, taxonomy, and scale tables through it (`planning/data.md`, "Redis"). Atlas is the source of truth (ADR-008), so the cache only ever saves round-trips and is never needed for correctness.

During testing, the obvious implementation (`await client.connect()` on first use) hung every request for the whole outage. node-redis's `connect()` promise doesn't reject while `reconnectStrategy` keeps retrying.

## Alternatives Considered
**ioredis:** the long-time community favorite, with a nicer API in places. It was ruled out because it is now in best-effort maintenance, while node-redis is the client Redis itself maintains. Longevity matters more here than API ergonomics.

**Fail closed (return an error when Redis is down):** this would turn a cache outage into a product outage, even though the source of truth, Atlas, is still up. It was rejected.

**Await connect() with no bound:** it hangs requests for the whole outage. Rejected after reproducing the hang.

**Fall back to MemoryCacheStore in production when REDIS_URL is missing:** this hides a misconfiguration, and each serverless instance would hold its own cache, so instances would disagree. It was rejected. The in-memory store is for local development and tests only.

## Reasoning
- Atlas always has the data, so serving from Atlas is always correct, only slower
- The `CacheStore` interface keeps the Redis library an adapter detail. Unit tests use `MemoryCacheStore`, and swapping clients later means rewriting one file
- Bounding only the first connect keeps the worst case to one 500ms delay per server instance per outage, not 500ms on every call (measured: about 502ms once, then about 1ms)

## Tradeoffs
- During an outage, every request goes to Atlas, so Atlas must handle ScoreLab's uncached load for that time
- The first request on a cold instance can pay up to 500ms if Redis is unreachable
- Next.js on Vercel can't reach the VPC-private ElastiCache, so production needs a Vercel-reachable Redis (Upstash) in Phase 1 instead of Phase 4 (`architecture.md`, Infrastructure; #56)
