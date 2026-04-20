---
issue: #1
topic: Vitest with Next.js App Router
---

## ELI5

Jest is the old way to test JavaScript. Vitest is the new way — same ideas, faster, and works better with modern TypeScript projects like Next.js App Router.

## Core Setup

### Install

```text
npm install --save-dev vitest @vitejs/plugin-react @testing-library/react @testing-library/jest-dom jsdom
```

### vitest.config.ts

```text
import { defineConfig } from "vitest/config"
import react from "@vitejs/plugin-react"
import path from "path"

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, ".") },
  },
})
```

### vitest.setup.ts

```text
import "@testing-library/jest-dom"
```

### tsconfig.json — add types for globals

Without this, TypeScript doesn't know about `describe`, `it`, `expect`:

```text
"types": ["vitest/globals", "@testing-library/jest-dom"]
```

### package.json scripts

```text
"test": "vitest run",
"test:watch": "vitest",
"test:integration": "vitest run --config vitest.integration.config.ts"
```

## Integration test config (CI-only)

```text
import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    include: ["**/*.integration.test.ts"],
    testTimeout: 30000,
  },
})
```

Integration tests run against a real Postgres + Redis in CI. Never run locally on Windows (Docker Desktop 4.x known issue — do not debug).

## Common Gotchas

- `globals: true` in config is required to avoid importing `describe`/`it`/`expect` in every test file
- The `@` alias must be replicated in vitest config — it's separate from tsconfig paths
- Always mock Prisma and external services in unit tests — never let unit tests touch the database

## ScoreLab Usage

Unit tests live in `app/__tests__/` (`.test.tsx` files). Integration tests use `.integration.test.ts` suffix. The smoke test at `__tests__/smoke.test.tsx` confirms shadcn/ui renders correctly and serves as the baseline that CI must always pass.
