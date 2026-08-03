"""Multi-timeframe analysis helpers that combine higher and lower timeframe views."""

from __future__ import annotations

from typing import Dict, List, Optional

import pandas as pd


class MultiTimeFrameAnalyzer:
    """Analyze trend alignment across multiple timeframes."""

    def __init__(self, timeframes: Optional[List[str]] = None) -> None:
        """Initialize the analyzer with the timeframes to inspect."""
        self.timeframes = timeframes or ["1h", "4h", "1d"]

    def analyze(self, data_by_tf: Dict[str, pd.DataFrame]) -> Dict[str, object]:
        """Return a consensus summary for the available timeframes."""
        if not data_by_tf:
            return {"trend": "neutral", "confidence": 0.0, "message": "No timeframe data available."}

        trends: List[str] = []
        for timeframe, data in data_by_tf.items():
            if data.empty:
                continue
            close = data["close"].astype(float)
            trend = "bullish" if close.iloc[-1] > close.iloc[-2] else "bearish"
            trends.append(trend)

        bullish_count = sum(1 for t in trends if t == "bullish")
        bearish_count = sum(1 for t in trends if t == "bearish")
        if bullish_count > bearish_count:
            return {"trend": "bullish", "confidence": round(bullish_count / max(1, len(trends)), 2), "message": "Higher timeframes agree on bullish momentum."}
        if bearish_count > bullish_count:
            return {"trend": "bearish", "confidence": round(bearish_count / max(1, len(trends)), 2), "message": "Higher timeframes agree on bearish momentum."}
        return {"trend": "neutral", "confidence": 0.5, "message": "Timeframes are mixed and require caution."}
