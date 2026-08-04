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


def test_atr_calculation() -> None:
    """Ensure the ATR indicator produces finite non-negative values."""
    data = pd.DataFrame(
        {
            "open": [100, 101, 102, 103, 104, 105, 106, 107],
            "high": [101, 102, 103, 104, 105, 106, 107, 108],
            "low": [99, 100, 101, 102, 103, 104, 105, 106],
            "close": [100.5, 101.5, 102.5, 103.5, 104.5, 105.5, 106.5, 107.5],
            "volume": [1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700],
        }
    )
    indicators = TechnicalIndicators()
    atr = indicators.calculate_atr(data)
    assert not atr.empty
    assert (atr.dropna() >= 0).all()
    assert (atr.dropna()).notna().all()


def test_volume_confirmation() -> None:
    """Ensure volume confirmation scores direction agreement."""
    data = pd.DataFrame(
        {
            "open": [100, 101, 102, 103],
            "high": [101, 102, 103, 104],
            "low": [99, 100, 101, 102],
            "close": [101, 102, 103, 104],
            "volume": [1000, 1200, 1400, 1800],
        }
    )
    indicators = TechnicalIndicators()
    result = indicators.calculate_volume_confirmation(data)
    assert "confirmation" in result
    assert 0.0 <= result["confirmation"] <= 1.0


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

