# ScoreLab — AI Service

Python/FastAPI service handling all AI interactions: Claude sessions, TTS audio generation, and rate limiting. Internal-only — not publicly accessible. All requests must include the `X-Internal-API-Key` header.

---

## Run standalone

```bash
pip install -r requirements-dev.txt
uvicorn main:app --reload
```

Service runs at `http://localhost:8000`. API docs at `http://localhost:8000/docs` (development only).

---

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `INTERNAL_API_KEY` | Yes | Shared secret with Next.js app |
| `ANTHROPIC_API_KEY` | Yes (AI features) | Claude API key |
| `OPENAI_API_KEY` | Yes (AI features) | OpenAI TTS key |
| `ENVIRONMENT` | No | `development` or `production` (default: development) |

---

## Commands

| Command | What it does |
|---|---|
| `uvicorn main:app --reload` | Start dev server |
| `pytest` | Run all tests |
| `pytest tests/unit` | Unit tests only |
| `pytest tests/integration` | Integration tests only |
| `ruff check .` | Lint |
| `ruff check . --fix` | Lint and auto-fix |

---

## API endpoints

| Method | Path | Auth required | Description |
|---|---|---|---|
| GET | `/health` | No | Liveness check |

Additional endpoints added in Phase 4 (AI Voice Tutor).

---

## Prompt templates

Prompt templates live in `prompts/`. Each template is a plain text file version-controlled in git. Changes to prompts are code changes — they go through the same review and commit process as any other code.
