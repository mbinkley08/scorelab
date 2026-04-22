---
issue: #3
topic: Prisma 7 — Breaking Changes from Prisma 5/6
---

## ELI5

Old Prisma was like a car with a built-in GPS — it knew where to go (your database URL) automatically. Prisma 7 is like a car where you have to plug in your own GPS device (the driver adapter). More setup, but more control.

## Core Changes

### 1. New generator name

```text
# Old (Prisma 5/6)
generator client {
  provider = "prisma-client-js"
}

# New (Prisma 7)
generator client {
  provider = "prisma-client"
  output   = "../lib/generated/prisma"
}
```

The output path is now explicit. The generated client lands wherever you point it — not in `node_modules`.

### 2. No more implicit DATABASE_URL in the runtime client

Old Prisma read `DATABASE_URL` from the environment automatically at runtime. Prisma 7 requires a **driver adapter** — you pass the connection explicitly:

```text
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "./generated/prisma/client"

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! })
const prisma = new PrismaClient({ adapter })
```

`PrismaClient()` with no arguments is now a TypeScript error.

### 3. prisma.config.ts replaces schema-level datasource URL

Prisma CLI commands (migrate, generate, studio) read connection info from `prisma.config.ts` at the project root, not from the schema file:

```text
import "dotenv/config"
import { defineConfig } from "prisma/config"

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env["DATABASE_URL"] },
})
```

Requires `dotenv` as a dev dependency for local `.env` loading.

### 4. Generated client has no index.ts

Import from the specific file, not the directory:

```text
# Wrong — no index.ts exists
import { PrismaClient } from "./generated/prisma"

# Correct
import { PrismaClient } from "./generated/prisma/client"
```

### 5. $use middleware is gone — use Extensions

Prisma 7 removes `client.$use()`. Immutability enforcement uses the Extensions API instead:

```text
new PrismaClient({ adapter }).$extends({
  query: {
    message: {
      $allOperations({ operation, args, query }) {
        if (["update", "updateMany", "delete", "deleteMany"].includes(operation)) {
          throw new Error(`${operation} is not permitted on Message`)
        }
        return query(args)
      }
    }
  }
})
```

### 6. Generated client must be gitignored and regenerated

The generated client is not committed. Any environment that runs the app must run `npx prisma generate` first. This must be added to CI build steps before the TypeScript compile.

## Common Gotchas

- **CREATEDB permission:** `prisma migrate dev` creates a shadow database. The database user needs `CREATEDB` privilege: `ALTER USER scorelab CREATEDB;`
- **Moderate audit vulnerabilities in @prisma/dev:** These are in Prisma's own internal tooling, not the runtime. `npm audit fix --force` would downgrade to Prisma 6. Ignore them.
- **The `object` type for extension callbacks:** TypeScript strict mode requires explicit typing on `$allOperations` destructured params since the generated file uses `@ts-nocheck`.
- **Adding a NOT NULL column to a non-empty table:** `prisma migrate dev` will refuse — it would generate `ADD COLUMN col TEXT NOT NULL` which fails on existing rows. Use `--create-only` to generate the migration file without applying it, manually add a `DELETE FROM "table";` (or an `UPDATE` with a default) before the `ALTER TABLE` statement, then run `prisma migrate dev` again to apply. Example from Issue #18 (moving `subscriptions.userId` to `subscriptions.studentProfileId`): the dev database had 2 existing rows that would have blocked the NOT NULL add. Adding `DELETE FROM "subscriptions";` at the top of the migration file cleared them before the column change ran.

## Required packages

```text
# Runtime
@prisma/adapter-pg
pg

# Dev
prisma
dotenv
@types/pg
```

## ScoreLab Usage

`app/lib/db.ts` — singleton Prisma client with PrismaPg adapter and immutability extensions for `Message` and `StudentAnswer`. Imported as `db` throughout all API routes and server actions.

`app/prisma.config.ts` — CLI configuration for migrations and generate commands.

`app/prisma/schema.prisma` — source of truth for the full data model.
