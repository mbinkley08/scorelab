# GitHub Actions CI Patterns

**Related issues:** #8

---

## ELI5

GitHub Actions workflows are made of jobs. Sometimes a job is expected to fail — not because something broke, but because a prerequisite isn't in place yet (like a database that hasn't been created). You have two ways to handle this: let the job fail but ignore it, or skip the job entirely until the prerequisite is ready. Skipping is almost always the better choice because it looks intentional rather than broken.

---

## continue-on-error vs Conditional Skip

### `continue-on-error: true`

```text
jobs:
  my-job:
    continue-on-error: true
    steps:
      - run: some-command-that-might-fail
```

The job runs and may fail. If it fails:
- The job shows a **red X** in the GitHub Actions UI
- The overall workflow run still shows **green** (the failure is "allowed")

**Problem:** the red X looks like a real failure to anyone reading the UI. It's not obvious whether this is expected or broken. This creates noise and erodes trust in CI output.

---

### Conditional Skip with a Repository Variable

```text
jobs:
  my-job:
    if: vars.SOME_FLAG == 'true'
    steps:
      - run: some-command
```

If `vars.SOME_FLAG` is not set (or not `'true'`), the job is **skipped**:
- The job shows a **grey dash** in the GitHub Actions UI
- The overall workflow run shows **green**
- It's visually obvious the job was intentionally not run

**Advantage over `continue-on-error`:** grey/skipped communicates "not ready yet," while red X communicates "something went wrong." These are different signals that mean different things to engineers reading CI output.

---

## ScoreLab Pattern: BOOTSTRAP_COMPLETE

`plan-staging` and `apply-staging` both require the Terraform S3 state backend to exist. That backend is created by `bootstrap.sh` (Issue #27), which hasn't been run yet. Until it is, these jobs would fail on `terraform init`.

```text
  plan-staging:
    if: github.event_name == 'pull_request' && vars.BOOTSTRAP_COMPLETE == 'true'

  apply-staging:
    if: github.ref == 'refs/heads/main' && github.event_name == 'push' && vars.BOOTSTRAP_COMPLETE == 'true'
```

**How to activate after Issue #27:**
1. Run `infra/bootstrap.sh` to create the S3 bucket and DynamoDB lock table
2. Go to the GitHub repo → Settings → Variables → Actions
3. Add a new variable: `BOOTSTRAP_COMPLETE` = `true`
4. From that point on, `plan-staging` runs on every PR and `apply-staging` runs on every merge to main

**How `vars.` works:**
- `vars.` accesses repository variables (Settings → Variables → Actions)
- Unset variables evaluate to an empty string — `'' == 'true'` is false, so the job is skipped
- This is different from `secrets.` (which are masked and hidden) — `vars.` values are visible in workflow logs

---

## Job-Level vs Step-Level `continue-on-error`

If you use `continue-on-error: true` on a single step, subsequent steps still won't run if that step fails (unless you add `if: always()` to them). Putting it at the job level is cleaner when you want the whole job to be "allowed to fail" regardless of which step fails.

```text
# Step-level: only this step is allowed to fail, but the job still fails
steps:
  - run: terraform plan
    continue-on-error: true

# Job-level: the job can fail at any step without failing the workflow
jobs:
  my-job:
    continue-on-error: true
    steps:
      - run: terraform init   # if this fails, the job fails — but workflow passes
      - run: terraform plan
```

For the "backend doesn't exist yet" situation, step-level `continue-on-error` on the plan step only was not enough — `terraform init` failed first, before plan even ran. The conditional skip approach is cleaner in every way.

---

## Key Takeaway

Prefer conditional skips (`if: vars.FLAG == 'true'`) over `continue-on-error: true` whenever a job is expected to be non-functional until a prerequisite is met. Red X always looks like a bug. Grey dash looks like a deliberate gate.
