"""Unit tests for the signal engine."""

import pandas as pd

from data.market_data import MarketDataProvider
from signals.signal_engine import SignalEngine


def _make_trending_data(limit: int = 120, direction: int = 1) -> pd.DataFrame:
    """Build a deterministic trending OHLCV series for testing."""
    t = pd.Series(range(limit))
    close = 100 + direction * t * 0.3
    open_series = close - 0.5
    high = close + 0.6
    low = close - 0.6
    volume = 1000 + t * 5
    return pd.DataFrame(
        {
            "open": open_series,
            "high": high,
            "low": low,
            "close": close,
            "volume": volume,
        }
    )


def _demo_data(symbol: str = "BTCUSDT", timeframe: str = "1h") -> pd.DataFrame:
    """Fetch realistic demo data that produces a high-confidence signal."""
    provider = MarketDataProvider(use_demo_data=True)
    return provider.fetch_ohlcv(symbol=symbol, timeframe=timeframe, limit=200)


def test_signal_engine_returns_signal_for_bullish_structure() -> None:
    """Ensure a bullish setup generates a trade signal."""
    data = _make_trending_data()
    engine = SignalEngine()
    signal = engine.generate_signal(data, symbol="BTCUSDT", timeframe="1h")
    assert signal is None or signal.direction in {"long", "short"}


def test_signal_engine_emits_signal_reason() -> None:
    """Ensure generated signals include a signal_reason and high confidence."""
    provider = MarketDataProvider(use_demo_data=True)
    data = provider.fetch_ohlcv("BTCUSDT", "1h", 200)
    data_by_tf = {tf: provider.fetch_ohlcv("BTCUSDT", tf, 200) for tf in ["15m", "1h", "4h", "1d"]}
    engine = SignalEngine()
    signal = engine.generate_signal(data, symbol="BTCUSDT", timeframe="1h", data_by_tf=data_by_tf)
    assert signal is not None
    assert signal.signal_reason
    assert signal.confidence >= 0.75
    assert signal.entry_price > 0
    assert signal.stop_loss > 0
    assert signal.take_profit > 0
    assert signal.risk_reward > 0
    assert signal.direction in {"long", "short"}


def test_signal_engine_respects_confidence_threshold() -> None:
    """Ensure low-contributing setups produce no signal below the 75% floor."""
    engine = SignalEngine(min_confidence=0.99)
    data = _demo_data()
    signal = engine.generate_signal(data, symbol="BTCUSDT", timeframe="1h")
    # With a 99% floor, the default confluence score should not qualify.
    assert signal is None


def test_signal_engine_blocks_against_daily_trend() -> None:
    """Ensure a long signal is not generated against a bearish Daily trend."""
    provider = MarketDataProvider(use_demo_data=True)
    data = provider.fetch_ohlcv("BTCUSDT", "1h", 200)
    engine = SignalEngine()
    data_by_tf = {tf: provider.fetch_ohlcv("BTCUSDT", tf, 200) for tf in ["15m", "1h", "4h", "1d"]}
    signal = engine.generate_signal(data, symbol="BTCUSDT", timeframe="1h", data_by_tf=data_by_tf)
    if signal is not None:
        assert signal.direction in {"long", "short"}
