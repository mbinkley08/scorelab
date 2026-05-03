---
issue: #20
topic: TypeScript — double cast through unknown when source type is never
---

## ELI5

TypeScript won't let you directly rename a thing if it can't see any similarity between what it is and what you're calling it. Casting through `unknown` is the escape hatch: it tells TypeScript "I know what I'm doing, trust me."

## The Pattern

### Direct cast fails when the source type is `never`

```text
const redirect = mockNav.redirect as ReturnType<typeof vi.fn>;
//                               ^^^ TS2352: neither type sufficiently overlaps
```

`next/navigation`'s `redirect` has return type `never` (it always throws). TypeScript's cast safety check requires some structural overlap between the source and target types. `never` has no overlap with the vitest mock type, so the direct cast is rejected.

### Double cast through unknown

```text
const redirect = mockNav.redirect as unknown as ReturnType<typeof vi.fn>;
```

Casting to `unknown` first is always valid — every type is assignable to `unknown`. From `unknown`, you can cast to anything. This is the approved TypeScript escape hatch for type assertion mismatches.

### When other mocks don't need it

Other mocks in the same file cast fine without `unknown`:

```text
const studentCreate = mockDb.db.studentProfile.create as ReturnType<typeof vi.fn>;
```

Those functions return `Promise<...>` or `void`, which have enough structural overlap with the mock type for TypeScript to accept the direct cast. `never` is the special case.

## Common Gotchas

- **Use `as unknown as T`, not `as any as T`** — `any` disables type checking entirely; `unknown` only widens enough to allow the second cast. Prefer `unknown`.
- **This is a test-only pattern** — double-casting mocks is fine in test files. In production code, if you need `as unknown as T`, that's usually a sign something is wrong with the types.
- **`never` return type means "this always throws"** — `redirect`, `notFound`, and similar Next.js functions return `never`. Anywhere you mock them, expect to need the double cast.

## ScoreLab Usage

- `app/__tests__/student-setup.test.ts` line 33 — `redirect` from `next/navigation` required `as unknown as ReturnType<typeof vi.fn>` to pass typecheck
- The same pattern will be needed any time a `next/navigation` function (redirect, notFound) is mocked in a test file
