# ADR-C009 — CI dependency audit gate: production-only, fail on high
**Date:** 2026-12-10
**Status:** Accepted

## Decision
`nextjs.yml` has a dedicated `dependency-audit` job that runs:

```text
npm audit --omit=dev --audit-level=high
```

- **Production dependencies only** (`--omit=dev`)
- **Fails on high or critical** advisories
- **Its own job**, not a step in `lint-typecheck`, so it shows as a separate PR check (`nextjs / dependency-audit`)
- **Both deploy jobs (`deploy-staging`, `deploy-production`) list it in `needs`**, so a vulnerable lockfile can't reach Vercel
- **No `npm ci`:** the audit reads only `package-lock.json`

## Context
`security.md` planned Dependabot plus Snyk with a high-severity gate, but only Dependabot was ever configured. Nothing in CI ran a vulnerability scan. A manual `npm audit` during #53 found 4 critical and 19 high production advisories, including RCE and cache poisoning in `next` and OAuth cookie-binding flaws in `next-auth`. They had sat unnoticed. #55 fixed them and needed a control so it couldn't happen again.

Issue #55 originally specified `--audit-level=critical`.

## Alternatives Considered
**`--audit-level=critical` (the original #55 spec):** fewer surprise build failures, since criticals are rare. Rejected because the highs cleared in #55 were serious for this product: cross-user cache leakage (hono), bearer tokens accepted across services (MCP SDK), and SSRF/allowlist bypasses (ip-address). ScoreLab stores minors' data (COPPA), so a high-severity advisory in shipped code is worth stopping a deploy for. `security.md` already set high as the bar.

**Audit all dependencies (no `--omit=dev`):** dev tooling never runs in production, and the dev tree is much larger and noisier. Gating on it would cause frequent red builds over risks that don't reach users. Dependabot still opens PRs for dev-dependency updates.

**Wait for Snyk:** Snyk is still the target in `security.md`, but it needs an account and a `SNYK_TOKEN`. `npm audit` is free, built in, and enforcing today. Snyk can be added alongside it later.

**A step inside `lint-typecheck`:** works, but a failure would read as "lint failed". A separate job names the actual problem and can run in parallel without the `prisma generate` setup.

## Reasoning
- Catches what Dependabot alone missed: Dependabot proposes updates, but nothing made a known vulnerability block a merge or deploy
- Production-only scope keeps the signal meaningful. A red audit means shipped code is affected
- The project was at 0 high and 0 critical when the gate went in, so it starts green and any failure is new information
- Gating deploys, not just PRs, covers advisories published after a PR merged

## Tradeoffs
- **Builds can fail with no code change.** A new advisory against an existing dependency turns the next run red. That's the point, but it can block an unrelated PR until the dependency is fixed
- **Some fixes need upstream releases.** When a parent package pins a vulnerable version, the fix is an override (ADR-C010) or a wait. If a high has no fix at all, the documented escape hatch is to lower the level temporarily in a commit that links an issue, never to delete the job
- **Blocks deploys, not merges, for now.** Branch protection isn't enforced on the free GitHub plan for private repos, so a red audit can't block a merge yet. #58 (GitHub Pro plus a `main` ruleset, before Phase 2) adds the job as a required check. Until then, the deploy `needs` is the only enforcement
