"""Tests for Phase 6 features: multi-timeframe analysis and Telegram alerts."""

import pandas as pd

from indicators.multi_timeframe import MultiTimeFrameAnalyzer
from signals.signal_models import TradeSignal
from telegram.telegram_client import TelegramAlertClient


def _make_series(direction: str, limit: int = 60) -> pd.DataFrame:
    """Build a directional OHLCV series for testing."""
    t = pd.Series(range(limit))
    sign = 1 if direction == "bullish" else -1
    close = 100 + sign * t * 0.2
    return pd.DataFrame(
        {
            "open": close - 0.5,
            "high": close + 0.6,
            "low": close - 0.6,
            "close": close,
            "volume": 1000 + t * 5,
        }
    )


def test_multi_timeframe_daily_primary_filter() -> None:
    """Ensure the Daily timeframe is the primary trend filter."""
    analyzer = MultiTimeFrameAnalyzer()
    data_by_tf = {
        "1d": _make_series("bullish"),
        "4h": _make_series("bullish"),
        "1h": _make_series("neutral"),
        "15m": _make_series("neutral"),
    }
    result = analyzer.analyze(data_by_tf)
    assert result["primary_trend"] == "bullish"
    assert result["trend"] == "bullish"
    assert "1d" in result["timeframes"]


def test_multi_timeframe_block_when_daily_bearish() -> None:
    """Ensure a bearish Daily trend yields a bearish primary trend."""
    analyzer = MultiTimeFrameAnalyzer()
    data_by_tf = {
        "1d": _make_series("bearish"),
        "4h": _make_series("bearish"),
        "1h": _make_series("neutral"),
        "15m": _make_series("neutral"),
    }
    result = analyzer.analyze(data_by_tf)
    assert result["primary_trend"] == "bearish"
    assert result["trend"] == "bearish"


def test_telegram_signal_alert_formatting() -> None:
    """Ensure the structured Telegram alert includes all signal fields."""
    signal = TradeSignal(
        symbol="BTCUSDT",
        timeframe="1h",
        direction="long",
        entry_price=100.0,
        stop_loss=95.0,
        take_profit=110.0,
        risk_reward=2.0,
        confidence=0.82,
        signal_reason="LONG setup via EMA stack and BOS",
        explanation="Strong bullish confluence.",
    )
    client = TelegramAlertClient()
    message = client.format_signal_alert(signal)
    assert "LONG SIGNAL" in message
    assert "BTCUSDT" in message
    assert "100.00" in message
    assert "95.00" in message
    assert "110.00" in message
    assert "2.00" in message
    assert "82%" in message
    assert "LONG setup via EMA stack and BOS" in message
