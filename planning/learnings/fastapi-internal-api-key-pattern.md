---
issue: #2
topic: FastAPI — Internal API Key Middleware Pattern
---

## ELI5

The Python AI service should only accept requests from the Next.js app — not from the internet. An internal API key acts like a secret handshake: the Next.js app knows the password, everyone else gets turned away at the door.

## The Pattern

### Middleware (ai-service/middleware.py)

```text
from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from config import settings

class InternalApiKeyMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        if request.url.path == "/health":
            return await call_next(request)

        api_key = request.headers.get("X-Internal-API-Key")
        if not api_key or api_key != settings.internal_api_key:
            return JSONResponse(status_code=401, content={"detail": "Unauthorized"})

        return await call_next(request)
```

Key decisions:
- `/health` is exempted — uptime monitors hit it without credentials
- Returns 401 (not 403) — don't confirm whether the route exists
- Header name: `X-Internal-API-Key` — matches what Next.js sends

### Config (ai-service/config.py)

```text
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file="../.env", env_file_encoding="utf-8")
    internal_api_key: str
    # ...

settings = Settings()
```

`internal_api_key` has no default — the service will refuse to start if the env var is missing. This is intentional.

### Register in main.py

```text
app.add_middleware(InternalApiKeyMiddleware)
```

### Lifespan (modern FastAPI pattern)

```text
from contextlib import asynccontextmanager

@asynccontextmanager
async def lifespan(app: FastAPI):
    log.info("ai-service started", environment=settings.environment)
    yield

app = FastAPI(lifespan=lifespan)
```

`@app.on_event("startup")` is deprecated in FastAPI — use `lifespan` instead.

## Common Gotchas

- `pydantic_settings` uses `SettingsConfigDict`, not the old `class Config` pattern (deprecated in Pydantic v2)
- In tests, set `os.environ` before importing `main` — pydantic-settings reads at import time
- `ruff` enforces import sort order (isort) — imports must be grouped: stdlib, then third-party, then local

## Generating the key

```text
openssl rand -hex 32
```

Store in `.env` as `INTERNAL_API_KEY=<value>` and in GitHub Secrets for CI.

## ScoreLab Usage

Every request from Next.js API routes to `https://ai.scorelab.com` must include `X-Internal-API-Key: ${process.env.INTERNAL_API_KEY}` in the header. The ALB is internet-facing (required because Vercel runs outside the VPC), so this key is the only thing preventing public access to the AI service.
