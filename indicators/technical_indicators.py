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

    def calculate_atr(self, df: pd.DataFrame, period: int = 14) -> pd.Series:
        """Calculate the Average True Range (Wilder smoothing) for volatility."""
        if df.empty or "high" not in df or "low" not in df or "close" not in df:
            return pd.Series(dtype=float)
        high = df["high"].astype(float)
        low = df["low"].astype(float)
        close = df["close"].astype(float)
        prev_close = close.shift(1)
        tr = pd.concat(
            [
                high - low,
                (high - prev_close).abs(),
                (low - prev_close).abs(),
            ],
            axis=1,
        ).max(axis=1)
        atr = tr.ewm(alpha=1.0 / period, adjust=False).mean()
        return atr

    def calculate_volume_analysis(self, df: pd.DataFrame) -> Dict[str, Optional[float]]:
        """Return recent volume metrics and identify abnormal activity."""
        if df.empty:
            return {"avg_volume": None, "last_volume": None, "volume_spike": False, "volume_confirmation": 0.0}
        avg_volume = float(df["volume"].rolling(20).mean().iloc[-1])
        last_volume = float(df["volume"].iloc[-1])
        spike = last_volume > avg_volume * 1.5
        return {"avg_volume": avg_volume, "last_volume": last_volume, "volume_spike": spike}

    def calculate_volume_confirmation(self, df: pd.DataFrame) -> Dict[str, Optional[float]]:
        """Score whether recent volume confirms the prevailing price direction."""
        if df.empty or len(df) < 3:
            return {"confirmation": 0.0, "direction_agree": False, "volume_spike": False}

        close = df["close"].astype(float)
        volume = df["volume"].astype(float)
        avg_volume = float(volume.tail(20).mean())
        last_volume = float(volume.iloc[-1])
        spike = last_volume > avg_volume * 1.5

        recent_change = close.iloc[-1] - close.iloc[-3]
        direction_agree = (recent_change > 0 and last_volume > volume.iloc[-2]) or (
            recent_change < 0 and last_volume > volume.iloc[-2]
        )

        if spike and direction_agree:
            confirmation = 1.0
        elif spike or direction_agree:
            confirmation = 0.6
        else:
            confirmation = 0.2
        return {"confirmation": confirmation, "direction_agree": direction_agree, "volume_spike": spike}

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
