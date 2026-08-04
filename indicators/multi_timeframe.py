"""Multi-timeframe analysis helpers that combine higher and lower timeframe views."""

from __future__ import annotations

from typing import Dict, List, Optional

import pandas as pd

# Timeframe ordering used for top-down analysis (Daily is the primary filter).
# Higher timeframes are weighted more heavily than lower timeframes.
TIMEFRAME_ORDER = ["1d", "4h", "1h", "15m"]
DAILY_WEIGHT = 0.5


class MultiTimeFrameAnalyzer:
    """Analyze trend alignment across multiple timeframes with a Daily-trend filter."""

    def __init__(self, timeframes: Optional[List[str]] = None, primary_timeframe: str = "1d") -> None:
        """Initialize the analyzer with the timeframes to inspect and the primary filter."""
        self.timeframes = timeframes or ["15m", "1h", "4h", "1d"]
        self.primary_timeframe = primary_timeframe

    def _trend_for(self, data: pd.DataFrame) -> str:
        """Return 'bullish', 'bearish', or 'neutral' for a single timeframe."""
        if data is None or data.empty or len(data) < 2:
            return "neutral"
        close = data["close"].astype(float)
        sma20 = float(close.rolling(20).mean().iloc[-1]) if len(close) >= 20 else None
        last_close = float(close.iloc[-1])
        prev_close = float(close.iloc[-2])

        if sma20 is not None:
            if last_close > sma20 and last_close > prev_close:
                return "bullish"
            if last_close < sma20 and last_close < prev_close:
                return "bearish"
        elif last_close > prev_close:
            return "bullish"
        elif last_close < prev_close:
            return "bearish"
        return "neutral"

    def analyze(self, data_by_tf: Dict[str, pd.DataFrame]) -> Dict[str, object]:
        """Return a consensus summary, weighting the Daily (primary) timeframe most heavily."""
        if not data_by_tf:
            return {"trend": "neutral", "confidence": 0.0, "message": "No timeframe data available.", "timeframes": {}}

        # Sort the provided timeframes by top-down order (Daily first).
        available = [tf for tf in TIMEFRAME_ORDER if tf in data_by_tf and not data_by_tf[tf].empty]
        if not available:
            available = [tf for tf in data_by_tf if not data_by_tf[tf].empty]

        per_tf: Dict[str, Dict[str, object]] = {}
        weighted_score = 0.0
        weight_total = 0.0

        for tf in available:
            trend = self._trend_for(data_by_tf[tf])
            per_tf[tf] = {"trend": trend}
            if tf == self.primary_timeframe:
                weight = DAILY_WEIGHT
            else:
                # Lower timeframes carry less weight.
                weight = 0.5 / max(1, TIMEFRAME_ORDER.index(tf) + 1)
            weight_total += weight
            if trend == "bullish":
                weighted_score += weight
            elif trend == "bearish":
                weighted_score -= weight

        if weight_total <= 0:
            return {"trend": "neutral", "confidence": 0.0, "message": "No timeframe data available.", "timeframes": per_tf}

        normalized = weighted_score / weight_total  # -1 .. 1
        confidence = min(1.0, abs(normalized))
        if normalized > 0.15:
            trend = "bullish"
            message = "The Daily trend aligns with higher timeframe support for bullish momentum."
        elif normalized < -0.15:
            trend = "bearish"
            message = "The Daily trend aligns with higher timeframe rejection for bearish momentum."
        else:
            trend = "neutral"
            message = "Timeframes are mixed. The Daily trend does not provide a clear directional bias."

        primary_trend = per_tf.get(self.primary_timeframe, {}).get("trend", "neutral")
        return {
            "trend": trend,
            "confidence": round(confidence, 2),
            "message": message,
            "primary_trend": primary_trend,
            "timeframes": per_tf,
        }
