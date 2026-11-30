# Splitting One Working Tree into Separate Commits in IntelliJ

**Related issues:** #52, #53

---

## ELI5

You cleaned two rooms at once, but each room gets its own "done" photo. Before taking each photo, you pick which things are in frame, even if one shelf (a file) has things from both rooms on it.

---

## Core Concepts

### 1. Whole-file selection

In the Commit tool window, check only the files that belong to the first issue, write that commit's message, and commit. The unchecked files stay modified in the working tree for the next commit.

### 2. Partial-file selection (chunks)

When one file has changes for both issues:
1. Double-click the file in the Commit window to open its diff
2. Each changed block has a checkbox in the gutter between the panes
3. Uncheck the blocks that belong to the other issue
4. Commit. Only the checked blocks go in, and the rest stay as local changes

With the Git staging area turned on (Settings, Version Control, Git, "Enable staging area"), each block has a **Stage** button instead of a checkbox. The idea is the same.

The command-line equivalent is `git add -p <file>` (interactive, so not usable from tools without a TTY).

### 3. Order the commits so each one builds

Commit the change the other one depends on first. Here, #53 (Atlas client) went before #52 (schema), because the sign-up and dashboard code had to stop using the old content models before the schema could drop them. Push both together so no one checks out a half-done state.

---

## Common Gotchas

- **Simpler fallback:** if splitting a doc file is fiddly, put the whole file in one of the commits. Docs landing one commit early does no harm when both are pushed together
- **Untracked junk:** leave generated folders unchecked (for example `__pycache__`), and add them to `.gitignore` at any depth with `__pycache__/`. A pattern with a slash in it, like `ai-service/__pycache__/`, only matches that one location
- **Subject-line whitespace:** a leading space in the message box gets into the commit subject. Check the first character before committing

---

## ScoreLab Usage

#53 and #52 were built in one working tree and committed separately (`364c454`, then `d3e2107`). `planning/data.md` had changes for both: the cache-key rows went with #53, and the `studentAnswers` and immutability blocks went with #52.
