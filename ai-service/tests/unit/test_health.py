import os

from fastapi.testclient import TestClient

os.environ.setdefault("INTERNAL_API_KEY", "test-key")
os.environ.setdefault("ANTHROPIC_API_KEY", "test")
os.environ.setdefault("OPENAI_API_KEY", "test")

from main import app  # noqa: E402

client = TestClient(app)


def test_health_returns_200() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_requires_no_api_key() -> None:
    response = client.get("/health")
    assert response.status_code == 200


def test_missing_api_key_returns_401() -> None:
    response = client.get("/nonexistent-route")
    assert response.status_code == 401


def test_wrong_api_key_returns_401() -> None:
    response = client.get("/nonexistent-route", headers={"X-Internal-API-Key": "wrong-key"})
    assert response.status_code == 401


def test_correct_api_key_passes_middleware() -> None:
    response = client.get("/nonexistent-route", headers={"X-Internal-API-Key": "test-key"})
    assert response.status_code == 404
