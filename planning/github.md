# GitHub — ScoreLab

---

## Repository

`mbinkley08/scorelab` — mono-repo. All services, infrastructure, and planning in one repository.

### Directory Structure

```
scorelab/
├── app/                        # Next.js application (frontend + API routes)
├── ai-service/                 # Python/FastAPI AI service
├── infra/                      # Terraform (AWS infrastructure)
├── planning/                   # All planning docs, ADRs, learnings, runbooks
├── .github/
│   ├── workflows/
│   │   ├── nextjs.yml          # CI/CD for Next.js app
│   │   ├── ai-service.yml      # CI/CD for Python service
│   │   └── infra.yml           # Terraform plan/apply
│   ├── ISSUE_TEMPLATE/
│   │   ├── feature.md
│   │   └── bug.md
│   └── dependabot.yml
├── .env.example                # Documents all required env vars
├── docker-compose.yml          # Full local dev stack
└── README.md                   # Root README (see documentation.md)
```

---

## Branching Strategy

Trunk-based development. All work merges directly to `main`. No long-lived feature branches.

- `main` — the default branch; deployable at all times; protected
- Short-lived branches are acceptable for larger chunks of work but must be merged quickly — days, not weeks
- No release branches; tags mark releases

---

## Commit Message Format

Same format as Project Bourne. Enforced by convention, not tooling.

```
Title: Phase X, brief description of overall goal

* Bullet one — what was done
* Bullet two — what was done
* Bullet three — what was done

closes #N
```

**Rules:**
- Subject line: `Title: Phase X, brief goal` — capitalize the title word, no em dashes anywhere in the message
- Body: bulleted list with `*`, one bullet per logical change
- No periods at end of bullets
- No em dashes anywhere — use commas or plain phrasing
- Always end with `closes #N` — the only format GitHub recognizes for auto-closing issues on merge
  - Multiple issues: `closes #6, closes #7`
  - "Issue 6" or "#6" alone do NOT trigger auto-close

---

## Issue Tracking

GitHub Issues only. One issue per deliverable, mapped to phases in `plan.md`.

### Labels

Create all labels before opening the first issue.

**Phase labels** (blue gradient):
```
phase-0    phase-1    phase-2    phase-3    phase-4    phase-5
```

**Type labels:**
```
feature      New user-facing capability
infra        Infrastructure, CI/CD, DevOps
planning     Documentation, ADRs, planning docs
chore        Maintenance, dependency updates, refactoring
security     Security controls, COPPA, compliance
bug          Something broken in production or staging
legal        Legal and compliance tasks (sunbiz, ToS, Privacy Policy, DMCA)
```

**Priority labels** (for bugs and production incidents only):
```
p1-critical    Platform down or data loss; fix immediately
p2-high        Key feature broken; fix within hours
p3-normal      Non-critical; fix in normal flow
```

### Issue Templates

**Feature template (`.github/ISSUE_TEMPLATE/feature.md`):**
```markdown
---
name: Feature
about: New functionality to implement
labels: feature
---

## What
[What is being built — one sentence]

## Why
[Why it's needed — link to planning doc section if relevant]

## Acceptance criteria
- [ ] Criterion one
- [ ] Criterion two

## Notes
[Any implementation notes, ADR links, dependencies on other issues]
```

**Bug template (`.github/ISSUE_TEMPLATE/bug.md`):**
```markdown
---
name: Bug
about: Something that isn't working correctly
labels: bug
---

## What happened
[Describe the incorrect behavior]

## Expected behavior
[What should have happened]

## Steps to reproduce
1. Step one
2. Step two

## Environment
- Browser/device:
- User role/tier:

## Notes
[Logs, screenshots, related issues]
```

### Milestones

One milestone per phase. Issues are assigned to the milestone for their phase. Milestones give a clear view of what's left before the phase closes.

```
Phase 0 — Foundation & Infrastructure
Phase 1 — Assessment Engine
Phase 2 — Content & Communication
Phase 3 — Analytics, Scheduling & Tutor Tools
Phase 4 — AI Voice Tutor
Phase 5 — Polish & Launch
```

Milestone due dates are set when the phase begins, not when the project starts. Predicting a due date for Phase 4 before Phase 0 is done is guesswork.

### Issue Lifecycle

```
Open → In Progress (assigned, branch created if needed) → PR/commit with closes #N → Closed (auto on merge)
```

- Issues are never closed manually unless the work was done outside a commit (e.g., a planning-only task completed in a conversation)
- Closed issues are not reopened — if work needs revisiting, a new issue is created referencing the original

---

## Pull Requests

PRs are not required for solo work in V1 — direct commits to `main` are acceptable. When PRs are used (for larger changes worth reviewing before merge):

- PR title matches the work being done (not the issue title verbatim if the issue title is vague)
- PR description includes `closes #N` so the issue auto-closes on merge
- Vercel creates a preview deployment automatically for every PR — use it to verify UI changes before merging
- CI must pass before merge (to be enforced via branch protection once #58 lands; until then, check that CI is green manually before merging)

---

## Branch Protection (`main`)

> **Status (2026-12-10): NOT ENFORCED.** The repo is private on GitHub's free plan, which doesn't enforce branch protection or rulesets (API: `403 Upgrade to GitHub Pro or make this repository public`). Nothing below has been active since Phase 0. Merges and direct pushes to `main` are currently unguarded. Deploys are still gated, because the deploy jobs `need` the CI jobs. **#58** upgrades to GitHub Pro and applies this configuration, and must be done before Phase 1 closes. Making the repo public was ruled out (real product, minors' data).

Target configuration (applied via a branch ruleset in #58):

| Rule | Setting |
|---|---|
| Require status checks to pass before merging | Enabled — all three CI workflows must pass |
| Require branches to be up to date before merging | Enabled |
| Do not allow bypassing the above settings | Enabled (applies to admins too) |
| Allow force pushes | Disabled |
| Allow deletions | Disabled |

Status checks required (workflow / job, from `nextjs.yml` and `ai-service.yml`):
- `nextjs` / `dependency-audit` (added in #55, ADR-C009)
- `nextjs` / `lint-typecheck`
- `nextjs` / `unit-tests`
- `nextjs` / `integration-tests`
- `ai-service` / `lint`
- `ai-service` / `unit-tests`
- `ai-service` / `integration-tests`

**Gotchas to resolve in #58:**
- **Required checks match on the job's display `name:`, not the workflow/job ID.** Both workflows currently have jobs named `Unit tests` and `Integration tests`, so a required `Unit tests` check is ambiguous. Give every job a unique display name before requiring them.
- **Skipped workflows block merges.** Both workflows use `paths:` filters. A required check whose workflow didn't run stays "Expected" and **blocks the merge**. It isn't treated as passing. (An earlier version of this doc said skipped checks don't block; that was wrong.) #58 picks a fix, such as an always-run gate job or no path filter on `pull_request`, and records it in a coding ADR.

---

## Tags & Releases

Tags mark end-of-phase milestones. A GitHub Release is created at each tag.

**Tag format:** `v0.1.0`, `v0.2.0` — semantic versioning where the minor version maps to the phase:

| Tag | Phase completed |
|---|---|
| `v0.1.0` | Phase 0 — Foundation |
| `v0.2.0` | Phase 1 — Assessment Engine |
| `v0.3.0` | Phase 2 — Content & Communication |
| `v0.4.0` | Phase 3 — Analytics, Scheduling & Tutor Tools |
| `v0.5.0` | Phase 4 — AI Voice Tutor |
| `v1.0.0` | Phase 5 — Launch |

Each GitHub Release includes:
- What the phase delivered (summary of closed issues)
- Any known limitations or deferred items
- Link to the relevant `plan.md` phase section

Tags trigger the production Terraform apply in the `infra.yml` pipeline (requires manual approval in GitHub Actions environment).

---

## Dependabot

Configured in `.github/dependabot.yml`. Automated PRs for dependency updates — keeping dependencies current is the cheapest form of security maintenance.

```yaml
version: 2
updates:
  - package-ecosystem: "npm"
    directory: "/app"
    schedule:
      interval: "weekly"
    labels:
      - "chore"
    open-pull-requests-limit: 5

  - package-ecosystem: "pip"
    directory: "/ai-service"
    schedule:
      interval: "weekly"
    labels:
      - "chore"
    open-pull-requests-limit: 5

  - package-ecosystem: "terraform"
    directory: "/infra"
    schedule:
      interval: "monthly"
    labels:
      - "infra"
    open-pull-requests-limit: 3
```

**Merge policy for Dependabot PRs:**
- Patch updates (x.x.**X**): auto-merge if CI passes — no manual review needed
- Minor updates (x.**X**.x): review the changelog briefly, then merge if nothing alarming
- Major updates (**X**.x.x): full review required; may require code changes; never auto-merged

---

## GitHub Actions Secrets

These secrets must be configured in GitHub repository settings → Secrets and variables → Actions before CI/CD pipelines can deploy.

| Secret | Used by | Purpose |
|---|---|---|
| `AWS_ACCESS_KEY_ID` | `ai-service.yml`, `infra.yml` | AWS authentication for ECR push and ECS deploy |
| `AWS_SECRET_ACCESS_KEY` | `ai-service.yml`, `infra.yml` | AWS authentication |
| `AWS_REGION` | `ai-service.yml`, `infra.yml` | Target AWS region (us-east-2) |
| `VERCEL_TOKEN` | `nextjs.yml` | Vercel deployment authentication |
| `VERCEL_ORG_ID` | `nextjs.yml` | Vercel organization identifier |
| `VERCEL_PROJECT_ID` | `nextjs.yml` | Vercel project identifier |
| `SNYK_TOKEN` | Both CI workflows | Snyk vulnerability scanning |
| `ECR_REGISTRY` | `ai-service.yml` | AWS ECR registry URL for Docker image push |

**GitHub Actions Environments:**

Two environments are configured for deployment approval gates:

| Environment | Used for | Protection rule |
|---|---|---|
| `staging` | Auto-deployed on merge to `main` | No approval required |
| `production` | Deployed on release tag | Manual approval required |

The production environment gate ensures no production deployment happens without an explicit approval click — a guard against accidentally tagging a release on a bad commit.

---

## GitHub Projects

A single GitHub Project (kanban board) tracks all open work across phases.

**Columns:**
```
Backlog → Ready → In Progress → In Review → Done
```

- **Backlog:** Issues created but not yet scheduled for the current phase
- **Ready:** Issues in the current active phase, not yet started
- **In Progress:** Actively being worked on (one or two at a time — this is a solo project)
- **In Review:** PR open or work done but not yet merged
- **Done:** Issue closed via commit

Issues are moved manually as work progresses. Automation: GitHub can auto-move issues to "Done" when they are closed — configure this in Project settings.
