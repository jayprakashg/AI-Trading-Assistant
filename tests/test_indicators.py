"""Unit tests for indicator calculations."""

import pandas as pd

from indicators.market_structure import MarketStructureDetector
from indicators.technical_indicators import TechnicalIndicators


def test_rsi_and_ema_calculation() -> None:
    """Ensure the indicators produce finite values for a simple price series."""
    prices = pd.Series([100, 102, 101, 104, 103, 106, 105, 108], dtype=float)
    indicators = TechnicalIndicators()
    rsi = indicators.calculate_rsi(prices)
    ema = indicators.calculate_ema(prices, 3)
    assert rsi.notna().all()
    assert ema.notna().all()


def test_market_structure_detection() -> None:
    """Ensure the detector returns a structured analysis object for sample data."""
    data = pd.DataFrame(
        {
            "close": [100, 102, 101, 104, 103],
            "high": [101, 103, 102, 105, 104],
            "low": [99, 100, 98, 102, 101],
            "volume": [100, 110, 105, 120, 130],
        }
    )
    detector = MarketStructureDetector()
    result = detector.detect(data)
    assert result.explanation
