---
issue: #6
topic: Nested Git Repositories
---

## ELI5

A git repository is a folder that git is tracking. If you accidentally create a second git repo inside the first one, git sees the inner folder as a mystery object it can't look inside — it shows the whole folder as untracked (`??`) and refuses to add its contents. Removing the inner `.git` folder fixes it.

## What Happened in ScoreLab

`create-next-app` (or an early agent session) ran `git init` inside `app/` while the ScoreLab root was already a git repo. This created a nested repo at `app/.git`. Every subsequent agent saw `?? app/` in `git status` and could not stage or commit any application code. The inner `.git` also registered in IntelliJ as a separate VCS root, which produced a "Invalid VCS root mapping" warning once it was removed.

**Detection:**

```text
git ls-files app/        # returns nothing if app/ is a nested repo
ls app/.git              # if this exists, it's a nested repo
git status --short       # shows ?? app/ instead of individual files
```

**Fix:**

```text
rm -rf app/.git
```

Then remove the stale VCS root mapping in IntelliJ: Settings → Version Control → Directory Mappings → remove the `app/` entry.

## Why git Refuses to Track Nested Repos

When git encounters a directory that contains its own `.git`, it treats it as a submodule candidate rather than a plain directory. Without a `.gitmodules` entry registering it as a proper submodule, git refuses to recurse into it. The directory shows as `??` in `git status` and `git add app/` silently does nothing.

## Proper Submodules vs. Accidental Nesting

A proper git submodule is registered via `git submodule add` and gets an entry in `.gitmodules`. It is intentional and managed. An accidental nested repo has no `.gitmodules` entry — git just ignores it. ScoreLab is a mono-repo by design (`github.md`); `app/` is not a submodule and never should be.

## Common Gotchas

- `git add app/` produces no error and no output when `app/` is a nested repo — it silently does nothing. This is the classic silent failure: the command runs, no error appears, and nothing is staged.
- Commit messages can describe code work that was never actually committed if the code lived in a nested repo. The diff will only show config/planning files.
- `git ls-files app/ | head -20` returning nothing (while `app/` clearly has files in it) is the definitive diagnostic.

## ScoreLab Decision

Removed `app/.git`. All application code now lives in the root ScoreLab repo per the mono-repo design in `github.md`. The nested repo was accidental, not intentional.
