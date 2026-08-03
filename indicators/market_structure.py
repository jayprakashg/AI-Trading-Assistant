"""Market structure detection utilities for swing highs/lows, BOS, CHOCH, and support/resistance."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Optional

import numpy as np
import pandas as pd


@dataclass(slots=True)
class MarketStructureResult:
    """Structured result for market structure analysis."""

    swing_highs: List[float] = field(default_factory=list)
    swing_lows: List[float] = field(default_factory=list)
    higher_high: bool = False
    higher_low: bool = False
    lower_high: bool = False
    lower_low: bool = False
    bos: bool = False
    choch: bool = False
    support: Optional[float] = None
    resistance: Optional[float] = None
    explanation: str = ""


class MarketStructureDetector:
    """Detects swing-based market structure without repainting."""

    def __init__(self, lookback: int = 5) -> None:
        """Store the swing lookback horizon."""
        self.lookback = lookback

    def detect(self, df: pd.DataFrame) -> MarketStructureResult:
        """Analyze the latest completed candle and return structure details."""
        if df.empty:
            return MarketStructureResult(explanation="No data available.")

        closes = df["close"].astype(float)
        highs = df["high"].astype(float)
        lows = df["low"].astype(float)

        swing_highs = self._swing_points(highs, is_high=True)
        swing_lows = self._swing_points(lows, is_high=False)

        result = MarketStructureResult(
            swing_highs=swing_highs[-self.lookback :],
            swing_lows=swing_lows[-self.lookback :],
        )

        if len(result.swing_highs) >= 2 and len(result.swing_lows) >= 2:
            last_high = result.swing_highs[-1]
            prev_high = result.swing_highs[-2]
            last_low = result.swing_lows[-1]
            prev_low = result.swing_lows[-2]

            result.higher_high = last_high > prev_high
            result.higher_low = last_low > prev_low
            result.lower_high = last_high < prev_high
            result.lower_low = last_low < prev_low

            result.bos = self._is_bos(highs, lows, last_high, prev_high, last_low, prev_low)
            result.choch = self._is_choch(highs, lows, last_high, prev_high, last_low, prev_low)

            result.support = float(np.nanmedian(lows.tail(5)))
            result.resistance = float(np.nanmedian(highs.tail(5)))

        result.explanation = self._build_explanation(result)
        return result

    def _swing_points(self, series: pd.Series, is_high: bool) -> List[float]:
        """Extract swing highs or swing lows from a price series."""
        points: List[float] = []
        for idx in range(2, len(series) - 1):
            current = series.iloc[idx]
            prev = series.iloc[idx - 1]
            nxt = series.iloc[idx + 1]
            if is_high:
                if current >= prev and current >= nxt:
                    points.append(float(current))
            else:
                if current <= prev and current <= nxt:
                    points.append(float(current))
        return points

    def _is_bos(self, highs: pd.Series, lows: pd.Series, last_high: float, prev_high: float, last_low: float, prev_low: float) -> bool:
        """Approximate a break of structure when the last swing breaks the previous swing direction."""
        return (last_high > prev_high and last_low > prev_low) or (last_high < prev_high and last_low < prev_low)

    def _is_choch(self, highs: pd.Series, lows: pd.Series, last_high: float, prev_high: float, last_low: float, prev_low: float) -> bool:
        """Approximate a change of character when the swing direction flips."""
        return (last_high < prev_high and last_low > prev_low) or (last_high > prev_high and last_low < prev_low)

    def _build_explanation(self, result: MarketStructureResult) -> str:
        """Translate the signal state into a human-readable explanation."""
        parts: List[str] = []
        if result.higher_high and result.higher_low:
            parts.append("The market is forming higher highs and higher lows, indicating bullish structure.")
        elif result.lower_high and result.lower_low:
            parts.append("The market is forming lower highs and lower lows, indicating bearish structure.")
        else:
            parts.append("The market is in a mixed or transitional structure.")
        if result.bos:
            parts.append("A break of structure was detected.")
        if result.choch:
            parts.append("A change of character was detected.")
        if result.support is not None:
            parts.append(f"Support is near {result.support:.2f} and resistance near {result.resistance:.2f}.")
        return " ".join(parts)
