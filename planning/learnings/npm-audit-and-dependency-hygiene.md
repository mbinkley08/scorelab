# npm audit and Dependency Hygiene

**Related issues:** #55 | **Related ADRs:** ADR-C009, ADR-C010

---

## ELI5

Every package you install brings its own friends, and those friends bring theirs. `npm audit` checks the whole party against a list of known troublemakers. Most of the troublemakers weren't invited by you. They came in with someone else, so you fix them by updating whoever brought them, or by telling npm "whoever brings this guy, bring the newer version instead" (an override).

---

## Core Concepts

### 1. Direct vs transitive dependencies

A **direct** dependency is in your `package.json`. A **transitive** one is pulled in by something you installed. In #55, 31 of 35 findings were transitive. `npm ls <package>` shows who pulled it in:

```text
npm ls proxy-addr
app@0.1.0
`-- shadcn@4.3.0
  `-- @modelcontextprotocol/sdk@1.29.0
    `-- express@5.2.1
      `-- proxy-addr@2.0.7
```

That chain shows `proxy-addr` came from the shadcn **CLI**, not from anything the app runs. Always trace the chain before deciding how serious a finding is and how to fix it.

### 2. --omit=dev

`npm audit --omit=dev` checks only `dependencies`, the packages that ship to production. `devDependencies` (test runners, linters, CLIs) never run on the server, so a vulnerability there is a much smaller risk. This is why putting each package in the right section matters: a build-time tool listed in `dependencies` makes the production audit noisy, and it trains you to ignore findings.

### 3. --audit-level decides what fails

`npm audit` always lists everything. `--audit-level` sets the lowest severity that makes the command **exit non-zero**, and a non-zero exit is what fails a CI job.

| Flag | Exit 1 on |
|---|---|
| `--audit-level=critical` | critical only |
| `--audit-level=high` | high and critical |
| (none) | anything, even low |

### 4. npm audit reads only the lockfile

`npm audit` sends the dependency tree from `package-lock.json` to the registry. It doesn't need `node_modules`, so a CI audit job can skip `npm ci` and finish in seconds.

### 5. npm audit fix vs --force

- `npm audit fix` applies only updates allowed by your semver ranges. Safe to run.
- `npm audit fix --force` will jump major versions **or downgrade**. In #55 it offered to "fix" Prisma by installing **6.12.0**, a downgrade from 7.x. Never run `--force` blind. Read what it proposes.

### 6. Scoped overrides

When a parent package **pins** a vulnerable version exactly (`"effect": "3.20.0"`), no update to your own ranges can fix it. An override replaces the version inside that parent's tree only:

```text
"overrides": {
  "@prisma/config": {
    "effect": "^3.22.6"
  }
}
```

A scoped override (nested under the parent) is safer than a global one (`"effect": "^3.22.6"` at the top level). It only touches the one dependency chain you checked. Stay within the same major version so the parent's API expectations still hold.

### 7. dist-tags: "latest" isn't always stable

`npm view <pkg> dist-tags` shows what each tag points to. During #55, Prisma's `latest` tag pointed at **8.0.0-rc.42**, a release candidate. `npm install prisma@latest` would have pulled a pre-release major version into a production app. Pin the version you actually want (`prisma@7.10.1`).

---

## Common Gotchas

- **The audit finding names the wrong package to upgrade.** `postcss` and `sharp` showed up as high, but their fix was "upgrade `next`", because Next bundles them. Read `fixAvailable` in `npm audit --json`.
- **Exact pins in package.json.** `next` and `eslint-config-next` are pinned exactly (no `^`). Upgrading with `npm install next@16.5.1` keeps the exact pin. Check the diff after an install.
- **New advisories appear without any code change.** An audit that passes today can fail tomorrow on the same lockfile. That's what an audit gate is for, but it means a red build isn't always caused by the PR.
- **Moving a package between sections:** `npm install -D <pkg>` moves it from `dependencies` to `devDependencies` in one step. Check that nothing imports it at runtime first (grep `.ts`, `.tsx`, and `.css`).

---

## ScoreLab Usage

#55 took the production audit from 35 findings (4 critical, 19 high) to 0:
1. Upgraded the direct dependencies with fixes: `next` 16.5.1, `next-auth` 4.24.15, Prisma 7.10.1, `shadcn` 4.24.1
2. Ran `npm audit fix` for the transitive leftovers
3. Added a scoped `effect` override under `@prisma/config` for the one pinned dependency (ADR-C010)
4. Moved `shadcn` to `devDependencies`
5. Added a CI `dependency-audit` job (ADR-C009)

> **ScoreLab Decision:** `shadcn` lives in **devDependencies**. It's a code generator CLI: it copies component source into `components/ui/` and is never imported by app code. Its only remaining trace is `@import "shadcn/tailwind.css"` in `globals.css`, which Tailwind resolves at **build** time. Vercel installs devDependencies for the build, so this still works, and the CLI's server tooling (Express, the MCP SDK, `cross-spawn`) no longer shows up in production audits. The general rule: anything only needed to build, test, lint, or generate code goes in `devDependencies`.

> **ScoreLab Decision:** ScoreLab stays on **Prisma 7.x** (7.10.1) and does not follow the `latest` dist-tag to 8.0.0-rc. A release candidate isn't a production dependency for a platform holding minors' data. Moving to Prisma 8 is a deliberate upgrade, done once it's stable, with its own issue and migration notes, not something an install pulls in by accident.

> **ScoreLab Decision:** before upgrading Next.js, read the version history tables in `node_modules/next/dist/docs/` (required by `app/AGENTS.md`). For 16.2 to 16.5, every change was additive (new config options, Turbopack defaults). Nothing needed code changes, which a passing typecheck, test suite, and `next build` confirmed.
