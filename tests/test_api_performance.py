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


def test_market_prices_accepts_limit_2_for_all_symbols_and_timeframes(client: TestClient) -> None:
    """The frontend requests limit=2 for the market overview cards. This must not
    trigger an HTTP 422 validation error for any supported symbol/timeframe."""
    symbols = ["BTCUSDT", "ETHUSDT", "XRPUSDT", "XAUUSD"]
    timeframes = ["15m", "1h", "4h", "1d"]

    for symbol in symbols:
        for timeframe in timeframes:
            response = client.get(
                "/api/market-prices",
                params={"symbol": symbol, "timeframe": timeframe, "limit": 2},
            )
            assert response.status_code == 200, (
                f"Expected 200 for {symbol}/{timeframe} (limit=2), got {response.status_code}: {response.text}"
            )
            payload = response.json()
            assert payload["symbol"] == symbol
            assert payload["timeframe"] == timeframe
            assert "price" in payload
            assert "candles" in payload
            assert isinstance(payload["candles"], list)


def test_demo_mode_skips_live_exchange_fetch(monkeypatch: pytest.MonkeyPatch) -> None:
    from data.market_data import MarketDataProvider

    def fail_fetch(*args, **kwargs):
        raise AssertionError("live exchange fetch should not run in demo mode")

    provider = MarketDataProvider(use_demo_data=True)
    monkeypatch.setattr(provider, "_fetch_ohlcv_with_timeout", fail_fetch)

    frame = provider.fetch_ohlcv("BTCUSDT", "1h", limit=50)

    assert not frame.empty
    assert len(frame) == 50


def test_chart_analysis_endpoint_returns_200_and_valid_json(client: TestClient) -> None:
    response = client.get("/api/chart-analysis", params={"symbol": "BTCUSDT", "timeframe": "1h", "limit": 300})

    assert response.status_code == 200
    payload = response.json()
    assert "symbol" in payload
    assert "timeframe" in payload
    assert "trend" in payload
    assert "confidence" in payload
    assert "summary" in payload
    assert "drawings" in payload
    assert isinstance(payload["drawings"], list)
    assert payload["symbol"] == "BTCUSDT"
    assert payload["timeframe"] == "1h"
