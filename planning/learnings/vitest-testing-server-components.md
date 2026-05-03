---
issue: #7
topic: Vitest — Testing async Next.js server components and page routing
---

## ELI5

A Next.js server component is just an async function that returns JSX. To test it, call it like a regular async function, await the result, then render the JSX with Testing Library and assert on it. Redirects are caught by making `redirect()` throw a recognizable error.

## Core Pattern

### Testing a page that conditionally redirects or renders

```text
// app/page.tsx (simplified)
export default async function RootPage() {
  const session = await getSession();
  if (session?.user?.role === "PARENT") redirect("/parent/dashboard");
  return <LandingPage />;
}
```

Test setup:

```text
vi.mock("@/lib/dal", () => ({
  getSession: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  }),
}));
vi.mock("@/components/landing/LandingPage", () => ({
  LandingPage: () => <div data-testid="landing-page" />,
}));

import { getSession } from "@/lib/dal";
import RootPage from "@/app/page";
const mockGetSession = vi.mocked(getSession);
```

Test: no session → renders landing page:

```text
mockGetSession.mockResolvedValue(null);
const jsx = await RootPage();          // call like a plain async function
render(jsx);                           // render the returned JSX element
expect(screen.getByTestId("landing-page")).toBeInTheDocument();
```

Test: authenticated user → redirects:

```text
mockGetSession.mockResolvedValue({ user: { googleId: "g-1", role: "PARENT" } } as never);
await expect(RootPage()).rejects.toThrow("REDIRECT:/parent/dashboard");
```

### Why redirect() throws

`next/navigation`'s `redirect()` is mocked to throw an error whose message is `REDIRECT:/the/path`. The test then asserts with `rejects.toThrow("REDIRECT:/parent/dashboard")`. This is the same pattern used throughout the DAL tests (`dal.test.ts`). The actual Next.js `redirect()` does something similar internally (it throws a special error that the framework catches), so the pattern maps naturally.

### Mock heavy child components

If the page renders a complex component, mock it with a lightweight stub:

```text
vi.mock("@/components/landing/LandingPage", () => ({
  LandingPage: () => <div data-testid="landing-page" />,
}));
```

The routing test only cares that the page returned `<LandingPage />` — not what that component renders. Pulling in the full component would drag in its dependencies (Lucide icons, etc.) and add noise.

### When all branches redirect — no render step needed

```text
await expect(RootPage()).rejects.toThrow("REDIRECT:/parent/dashboard");
```

No `render()` needed. The component throws before returning JSX.

## Gotchas

- **`vi.mock()` is hoisted** — Vitest moves `vi.mock()` calls above all imports. The mock factory runs before any module code, so factory functions can't close over variables defined above them. Use `vi.fn()` inline inside the factory.
- **Import order** — `vi.mock()` is hoisted, but the typed reference (`vi.mocked(getSession)`) must still be declared after the import of the actual module.
- **`as never` for partial mocks** — `mockResolvedValue({ user: { role: "PARENT" } })` won't satisfy TypeScript's full Session type. Cast the partial object `as never` to suppress the error without building a full fixture object.
- **`vi.clearAllMocks()` in `beforeEach`** — without this, `mockResolvedValue` set in test A carries into test B. One test might pass and the next might silently test the wrong scenario.
- **`cache()` from React** — if a DAL function is wrapped in `cache()` (like `getSession` is), module-level caching shouldn't affect tests since each test file gets a fresh module instance. But if you see unexpected bleedthrough between tests in the same file, `vi.resetModules()` before each test will force a fresh import.
- **Server vs. client component imports** — `"use client"` components can still be imported and rendered in Vitest's jsdom environment. They just can't use browser APIs that jsdom doesn't implement. The `SignInButton` client component works fine in tests because `signIn()` is fully mocked.

## ScoreLab Usage

`app/__tests__/landing-page-routing.test.tsx` — 8 tests covering all routing branches of `app/page.tsx` using this pattern. Tests cover: no session, missing googleId, PARENT/TUTOR/ADMIN redirect, STUDENT redirect, UNKNOWN role with DB account (stale JWT), UNKNOWN role with no DB account.

`app/__tests__/sign-in-button.test.tsx` — 3 tests for the `SignInButton` client component: click triggers `signIn()`, className prop is applied, children render as the button label.
