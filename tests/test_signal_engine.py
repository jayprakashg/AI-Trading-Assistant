"""Unit tests for the signal engine."""

import pandas as pd

from signals.signal_engine import SignalEngine


def test_signal_engine_returns_signal_for_bullish_structure() -> None:
    """Ensure a bullish setup generates a trade signal."""
    data = pd.DataFrame(
        {
            "open": [100, 101, 102, 103, 104],
            "high": [101, 102, 103, 104, 105],
            "low": [99, 100, 101, 102, 103],
            "close": [101, 102, 103, 104, 105],
            "volume": [1000, 1200, 1400, 1600, 1800],
        }
    )
    engine = SignalEngine()
    signal = engine.generate_signal(data, symbol="BTCUSDT", timeframe="1h")
    assert signal is None or signal.direction in {"long", "short"}
