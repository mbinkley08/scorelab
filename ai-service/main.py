from contextlib import asynccontextmanager

from fastapi import FastAPI

from config import settings
from logger import configure_logging, get_logger
from middleware import InternalApiKeyMiddleware

configure_logging(settings.environment)
log = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    log.info("ai-service started", environment=settings.environment)
    yield


app = FastAPI(
    title="ScoreLab AI Service",
    lifespan=lifespan,
    docs_url=None if settings.environment == "production" else "/docs",
    redoc_url=None if settings.environment == "production" else "/redoc",
)

app.add_middleware(InternalApiKeyMiddleware)


@app.get("/health")
async def health() -> dict:
    return {"status": "ok"}
