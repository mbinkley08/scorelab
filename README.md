# ScoreLab

ACT/SAT tutoring platform. Students take diagnostic tests, watch instructional videos, and work with a human tutor and AI voice tutor. Parents manage accounts and billing.

See [planning/architecture.md](planning/architecture.md) for the full system design.

---

## Prerequisites

- Node.js 20+
- Python 3.12+
- Docker Desktop
- Stripe CLI (for local webhook forwarding)

---

## Run the full stack locally

```
cp .env.example .env
# Fill in all values in .env — see comments in the file
docker compose up
```

The Next.js app will be available at `http://localhost:3000`.
The Python AI service will be available at `http://localhost:8000`.

---

## Database migrations

```
npx prisma migrate dev
```

---

## Services

| Service | Path | README |
|---|---|---|
| Next.js app | `app/` | [app/README.md](app/README.md) |
| Python AI service | `ai-service/` | [ai-service/README.md](ai-service/README.md) |
| Terraform (AWS infra) | `infra/` | [infra/README.md](infra/README.md) |

---

## Planning docs

All planning documentation lives in [`planning/`](planning/).
