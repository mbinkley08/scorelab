# ADR-C007 — Immutability triggers with a transaction-scoped COPPA purge opt-in
**Date:** 2026-11-28
**Status:** Accepted

## Decision
`student_answers` and `messages` are protected by a database trigger (`scorelab_enforce_immutable`) that:
- Always rejects `UPDATE`, by anyone, in every context
- Rejects `DELETE` and `TRUNCATE` unless the current transaction has opted in with `SET LOCAL scorelab.coppa_purge = 'on'`

Only the COPPA account-deletion path and the data-retention purge path may set that flag. Because it is `SET LOCAL`, it ends with the transaction and can never leak into other work on a pooled connection.

This is the second layer of the two-layer immutability pattern in `data.md`. The first layer, the Prisma extension in `lib/db.ts`, still blocks `update`/`delete` on both models from application code.

## Context
`data.md` and the schema comments described a database-level trigger on both tables, but no migration had ever created one. Only the Prisma extension existed, and raw SQL, a future service, or a manual `psql` session would bypass it. The gap was found while writing the #52 migration.

A trigger that blocks every `DELETE` conflicts with COPPA. Under 16 CFR 312.6 a parent can require deletion of their child's data, and under 312.10 data is kept only as long as reasonably necessary. ScoreLab deletes a student's data by cascading from `users` through `student_profiles` to `test_attempts`/`student_answers` and `message_threads`/`messages`. A blanket `DELETE` block would make that cascade, and therefore legally required deletion, fail.

## Alternatives Considered
**Allow only cascaded deletes, detected with `pg_trigger_depth() > 1`:** needs no application code. It was rejected because any `DELETE` on a `test_attempts` row, such as abandoned-attempt cleanup, a buggy admin action, or a mistaken query, would silently delete that attempt's answers. It also relies on how Postgres runs cascades internally, which another trigger or a future version could change.

**Block only `UPDATE` in the database and leave `DELETE` to the Prisma extension:** simplest, but leaves deletes unguarded outside Prisma, which is the exact gap this ADR closes.

## Reasoning
Every legitimate deletion of a student's answers or messages is a deliberate, legally driven act, so it should take one explicit, searchable step (`coppa_purge`), and every other path should fail loudly. The cost is one `SET LOCAL` statement inside the deletion transaction, plus a test. Both COPPA deletion paths (parent request and retention purge) use the same flag, so there is one pattern to review and audit.

## Tradeoffs
- Any code that legitimately needs to delete from these tables (including integration test teardown) must run inside a transaction that sets the flag. Forgetting it produces a clear `restrict_violation` error naming this ADR, not silent data loss.
- Anyone with direct database access can still set the flag. This control stops accidents and enforces the code path. It does not replace database role permissions, which remain the boundary against malicious access.
- `UPDATE` has no escape hatch at all. A wrong answer row is corrected by appending context elsewhere, never by editing it.
