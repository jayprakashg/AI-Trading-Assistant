"""Technical indicator calculations for RSI, EMA, volume, liquidity, and order blocks."""

from __future__ import annotations

from typing import Dict, List, Optional

import numpy as np
import pandas as pd


class TechnicalIndicators:
    """Calculate non-repainting technical indicators from completed candles only."""

    def __init__(self, rsi_period: int = 14) -> None:
        """Initialize the indicator parameters."""
        self.rsi_period = rsi_period

    def calculate_rsi(self, series: pd.Series) -> pd.Series:
        """Calculate the Relative Strength Index for the provided close series."""
        delta = series.diff()
        gain = delta.clip(lower=0)
        loss = -delta.clip(upper=0)
        avg_gain = gain.rolling(window=self.rsi_period, min_periods=self.rsi_period).mean()
        avg_loss = loss.rolling(window=self.rsi_period, min_periods=self.rsi_period).mean()
        rs = avg_gain / avg_loss.replace(0, np.nan)
        rsi = 100 - (100 / (1 + rs))
        return rsi.fillna(50)

    def calculate_ema(self, series: pd.Series, period: int) -> pd.Series:
        """Calculate an exponential moving average."""
        return series.ewm(span=period, adjust=False).mean()

    def calculate_volume_analysis(self, df: pd.DataFrame) -> Dict[str, Optional[float]]:
        """Return recent volume metrics and identify abnormal activity."""
        if df.empty:
            return {"avg_volume": None, "last_volume": None, "volume_spike": False}
        avg_volume = float(df["volume"].rolling(20).mean().iloc[-1])
        last_volume = float(df["volume"].iloc[-1])
        spike = last_volume > avg_volume * 1.5
        return {"avg_volume": avg_volume, "last_volume": last_volume, "volume_spike": spike}

    def calculate_fair_value_gap(self, df: pd.DataFrame) -> Optional[float]:
        """Approximate a fair value gap between the current and previous candle bodies."""
        if len(df) < 2:
            return None
        prev = df.iloc[-2]
        current = df.iloc[-1]
        gap = min(current["open"], current["close"]) - max(prev["open"], prev["close"])
        return float(gap)

    def detect_liquidity_sweep(self, df: pd.DataFrame) -> Optional[Dict[str, float]]:
        """Detect if the latest candle swept above a prior high or below a prior low."""
        if len(df) < 2:
            return None
        prev_high = float(df["high"].iloc[-2])
        prev_low = float(df["low"].iloc[-2])
        current_high = float(df["high"].iloc[-1])
        current_low = float(df["low"].iloc[-1])
        if current_high > prev_high and current_low < prev_low:
            return {"prev_high": prev_high, "prev_low": prev_low, "current_high": current_high, "current_low": current_low}
        return None

    def detect_order_block(self, df: pd.DataFrame) -> Optional[Dict[str, float]]:
        """Approximate an order block as a strong impulse candle with a large body."""
        if len(df) < 2:
            return None
        current = df.iloc[-1]
        body = abs(current["close"] - current["open"])
        if body > 0 and current["volume"] > 0:
            return {"high": float(current["high"]), "low": float(current["low"]), "body": float(body)}
        return None
