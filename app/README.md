# ScoreLab — Next.js App

Full-stack Next.js application (App Router). Handles all frontend UI and internal API routes. Connects to PostgreSQL via Prisma and Redis directly. Communicates with the Python AI service via internal HTTP.

---

## Run standalone (without Docker Compose)

```
npm install
cp ../.env.example ../.env
# fill in .env values
npm run dev
```

App runs at `http://localhost:3000`.

---

## Environment variables

All required variables are documented in `../.env.example` at the repo root.

---

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start development server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript type check (no emit) |
| `npm run test` | Unit tests (Vitest) |
| `npm run test:watch` | Unit tests in watch mode |
| `npm run test:integration` | Integration tests — CI only (requires Postgres + Redis) |
| `npm run format` | Prettier format |

---

## Prisma

```bash
npx prisma migrate dev       # apply migrations and regenerate client
npx prisma migrate deploy    # apply migrations (production/CI — no client regen)
npx prisma generate          # regenerate client without migrating
npx prisma studio            # open database browser at localhost:5555
```
