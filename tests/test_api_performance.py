"""API responsiveness and non-blocking behavior tests."""

from __future__ import annotations

import importlib
import os
import time

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client() -> TestClient:
    # Force demo data so API tests are deterministic, fast, and never hit the
    # live exchange. The app itself can still be configured for LIVE mode.
    os.environ["USE_DEMO_DATA"] = "true"
    import config.settings as settings_mod
    importlib.reload(settings_mod)

    import webapp
    importlib.reload(webapp)

    webapp._assistant = None
    with TestClient(webapp.app) as test_client:
        yield test_client
    webapp._assistant = None


def test_openapi_schema_returns_quickly(client: TestClient) -> None:
    start = time.perf_counter()
    response = client.get("/openapi.json")
    elapsed = time.perf_counter() - start

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/json")
    assert "openapi" in response.json()
    assert elapsed < 2.0


def test_docs_page_returns_quickly(client: TestClient) -> None:
    start = time.perf_counter()
    response = client.get("/docs")
    elapsed = time.perf_counter() - start

    assert response.status_code == 200
    assert "swagger" in response.text.lower()
    assert elapsed < 2.0


def test_signal_endpoint_returns_json_quickly(client: TestClient) -> None:
    start = time.perf_counter()
    response = client.get("/api/signal", params={"symbol": "BTCUSDT", "timeframe": "1h"})
    elapsed = time.perf_counter() - start

    assert response.status_code == 200
    payload = response.json()
    assert "signal" in payload
    assert "explanation" in payload
    assert elapsed < 2.0


def test_market_prices_endpoint_returns_json_quickly(client: TestClient) -> None:
    start = time.perf_counter()
    response = client.get("/api/market-prices", params={"symbol": "BTCUSDT", "timeframe": "1h"})
    elapsed = time.perf_counter() - start

    assert response.status_code == 200
    payload = response.json()
    assert payload["symbol"] == "BTCUSDT"
    assert "price" in payload
    assert "candles" in payload
    assert elapsed < 2.0


def test_demo_mode_skips_live_exchange_fetch(monkeypatch: pytest.MonkeyPatch) -> None:
    from data.market_data import MarketDataProvider

    def fail_fetch(*args, **kwargs):
        raise AssertionError("live exchange fetch should not run in demo mode")

    provider = MarketDataProvider(use_demo_data=True)
    monkeypatch.setattr(provider, "_fetch_ohlcv_with_timeout", fail_fetch)

    frame = provider.fetch_ohlcv("BTCUSDT", "1h", limit=50)

    assert not frame.empty
    assert len(frame) == 50
