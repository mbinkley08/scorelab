# ScoreLab — Next.js App

Full-stack Next.js application (App Router). Handles all frontend UI and internal API routes. Connects to PostgreSQL via Prisma and Redis directly. Communicates with the Python AI service via internal HTTP.

---

## Run standalone (without Docker Compose)

```
npm install
cp ../.env.example .env
# fill in .env values
docker compose -f ../docker-compose.yml up -d postgres redis
npm run dev
```

App runs at `http://localhost:3000`. If `npm run dev` reports port 3001, something else (often the Compose `app` container) owns 3000, and Google sign-in won't work. Stop it with `docker compose stop app`.

---

## Environment variables

All required variables are documented in `../.env.example` at the repo root.

There are two `.env` files. `app/.env` is read by `npm run dev`, Prisma, and the tests. The repo-root `.env` is read by Docker Compose (`env_file`). Keep both in sync when you add a variable.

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
