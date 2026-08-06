"""Orchestrator for the Smart Chart Analysis Auto Drawing Engine.

:class:`ChartAnalyzer` runs all detectors against an OHLCV DataFrame and
assembles the results into a :class:`chart_analysis.models.ChartAnalysis`
object. It also computes a market trend, an overall confidence score, and a
high-level trade setup (entry, stop loss, take-profit targets, risk/reward).
"""

from __future__ import annotations

import logging
import traceback
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

from chart_analysis.detector import (
    FVGDetector,
    FibonacciDetector,
    LiquidityDetector,
    SessionDetector,
    StructureDetector,
    TrendLineDetector,
    ZoneDetector,
)
from chart_analysis.models import ChartAnalysis, Drawing, TradeSetup

logger = logging.getLogger("chart_analysis.analyzer")

# Reference for risk/reward calculation.
DEFAULT_RR = 2.0


class ChartAnalyzer:
    """Run the full smart chart analysis pipeline and produce normalized drawings."""

    def __init__(self) -> None:
        """Initialize all detectors."""
        self.trend_line_detector = TrendLineDetector()
        self.zone_detector = ZoneDetector()
        self.structure_detector = StructureDetector()
        self.fvg_detector = FVGDetector()
        self.liquidity_detector = LiquidityDetector()
        self.fibonacci_detector = FibonacciDetector()
        self.session_detector = SessionDetector()

    def analyze(
        self,
        df: pd.DataFrame,
        symbol: str,
        timeframe: str,
        include_sessions: bool = True,
    ) -> ChartAnalysis:
        """Run all detectors and return a normalized :class:`ChartAnalysis`."""
        if df is None or df.empty:
            logger.info("analyze: empty df, returning neutral analysis")
            return ChartAnalysis(symbol=symbol, timeframe=timeframe, trend="neutral", confidence=0.0)

        raw: List[Dict[str, Any]] = []
        detector_steps = [
            ("trend_line", self.trend_line_detector),
            ("zone", self.zone_detector),
            ("structure", self.structure_detector),
            ("fvg", self.fvg_detector),
            ("liquidity", self.liquidity_detector),
            ("fibonacci", self.fibonacci_detector),
        ]
        if include_sessions:
            detector_steps.append(("session", self.session_detector))
        try:
            for name, detector in detector_steps:
                logger.debug("analyze[%s/%s]: running %s detector", symbol, timeframe, name)
                found = detector.detect(df)
                logger.debug("analyze[%s/%s]: %s detector found %d drawings", symbol, timeframe, name, len(found))
                raw.extend(found)
        except Exception:
            logger.error(
                "analyze[%s/%s]: exception during detector stage. Traceback:\n%s",
                symbol,
                timeframe,
                traceback.format_exc(),
            )
            raise

        # Deduplicate and hide overlapping drawings to avoid visual clutter.
        drawings = self._dedupe(raw, df)
        logger.debug("analyze[%s/%s]: dedupe produced %d drawings", symbol, timeframe, len(drawings))

        # Compute trend and confidence.
        trend = self._detect_trend(df)
        confidence = self._compute_confidence(drawings, df)
        logger.debug("analyze[%s/%s]: trend=%s confidence=%s", symbol, timeframe, trend, confidence)

        # Build a trade setup from the detected levels.
        setup = self._build_setup(drawings, df, trend)

        analysis = ChartAnalysis(
            symbol=symbol,
            timeframe=timeframe,
            trend=trend,
            confidence=confidence,
            setup=setup,
        )
        for d in drawings:
            analysis.add(Drawing(kind=d["kind"], data=d, confidence=d.get("confidence", 0.0)))
        logger.debug("analyze[%s/%s]: analysis complete with %d drawings", symbol, timeframe, len(analysis.drawings))
        return analysis

    def _detect_trend(self, df: pd.DataFrame) -> str:
        """Return 'bullish', 'bearish', or 'neutral' based on EMA alignment."""
        if df.empty or len(df) < 20:
            return "neutral"
        close = df["close"].astype(float)
        ema20 = close.ewm(span=20, adjust=False).mean()
        ema50 = close.ewm(span=50, adjust=False).mean()
        last = float(close.iloc[-1])
        e20 = float(ema20.iloc[-1])
        e50 = float(ema50.iloc[-1])
        if e20 > e50 and last > e20:
            return "bullish"
        if e20 < e50 and last < e20:
            return "bearish"
        return "neutral"

    def _compute_confidence(self, drawings: List[Dict[str, Any]], df: pd.DataFrame) -> float:
        """Compute a confidence score in [0, 1] from the number/strength of findings."""
        if not drawings:
            return 0.0
        weights = {
            "zone": 0.6,
            "fvg": 0.5,
            "bos": 0.8,
            "choch": 0.7,
            "liquidity_sweep": 0.7,
            "trend_line": 0.5,
            "fibonacci": 0.4,
            "equal_high": 0.3,
            "equal_low": 0.3,
            "swing_high": 0.2,
            "swing_low": 0.2,
        }
        score = 0.0
        for d in drawings:
            score += weights.get(d["kind"], 0.2) * d.get("strength", 0.5)
        # Cap and normalize.
        return float(min(1.0, score / 6.0))

    def _build_setup(self, drawings: List[Dict[str, Any]], df: pd.DataFrame, trend: str) -> Optional[TradeSetup]:
        """Build an entry/SL/TP trade setup from detected levels."""
        if df is None or df.empty:
            return None
        last_price = float(df["close"].iloc[-1])
        supports = [d["price"] for d in drawings if d["kind"] == "zone" and d.get("type") == "support"]
        resistances = [d["price"] for d in drawings if d["kind"] == "zone" and d.get("type") == "resistance"]

        atr = self._atr(df)
        direction = trend if trend != "neutral" else "long"

        if direction == "long":
            entry = last_price
            stop = self._nearest_support(last_price, supports, atr)
            tps = self._take_profits(entry, stop, "long")
        else:
            entry = last_price
            stop = self._nearest_resistance(last_price, resistances, atr)
            tps = self._take_profits(entry, stop, "short")

        risk = abs(entry - stop) if stop else atr
        reward = abs(tps[-1] - entry) if tps else 0.0
        rr = round(reward / risk, 2) if risk > 0 else 0.0

        summary = (
            f"{direction.capitalize()} bias. Entry {entry:.2f}, stop {stop:.2f}, "
            f"targets {', '.join(f'{t:.2f}' for t in tps)}. Risk/Reward {rr}."
        )

        return TradeSetup(
            direction=direction,
            entry=round(entry, 6),
            stop_loss=round(stop, 6) if stop else None,
            take_profits=[round(t, 6) for t in tps],
            risk_reward=rr,
            confidence=0.0,
            summary=summary,
        )

    def _dedupe(self, raw: List[Dict[str, Any]], df: pd.DataFrame) -> List[Dict[str, Any]]:
        """Remove overlapping/duplicate drawings and attach a confidence score."""
        seen: List[Dict[str, Any]] = []
        for d in raw:
            dup = False
            for existing in seen:
                if self._overlaps(d, existing):
                    dup = True
                    break
            if not dup:
                d["confidence"] = self._drawing_confidence(d)
                seen.append(d)
        # Limit the number of swing markers to reduce clutter.
        swings = [d for d in seen if d["kind"] in {"swing_high", "swing_low"}]
        others = [d for d in seen if d["kind"] not in {"swing_high", "swing_low"}]
        return others + swings[-12:]

    def _overlaps(self, a: Dict[str, Any], b: Dict[str, Any]) -> bool:
        """Return True if two zone-like drawings overlap in price."""
        if a["kind"] != b["kind"]:
            return False
        if a["kind"] == "zone":
            pa = a.get("price", 0.0)
            pb = b.get("price", 0.0)
            wa = a.get("width", 0.0)
            wb = b.get("width", 0.0)
            return abs(pa - pb) < max(wa, wb) * 0.5
        if a["kind"] == "fvg":
            return abs(a.get("top", 0) - b.get("top", 0)) < 1e-6
        return False

    def _drawing_confidence(self, d: Dict[str, Any]) -> float:
        """Return a per-drawing confidence score."""
        strength = d.get("strength", 0.5)
        touches = d.get("touch_count", 1)
        base = min(1.0, 0.3 + 0.2 * strength + 0.1 * touches)
        return round(base, 2)

    def _atr(self, df: pd.DataFrame, period: int = 14) -> float:
        """Compute the Average True Range for the dataset."""
        if df is None or df.empty or len(df) < period + 1:
            return 0.0
        high = df["high"].astype(float)
        low = df["low"].astype(float)
        close = df["close"].astype(float)
        prev_close = close.shift(1)
        tr = pd.concat([high - low, (high - prev_close).abs(), (low - prev_close).abs()], axis=1).max(axis=1)
        atr = float(tr.rolling(period).mean().iloc[-1]) if not tr.dropna().empty else 0.0
        return atr if atr > 0 else abs(float(close.iloc[-1])) * 0.01

    def _nearest_support(self, price: float, supports: List[float], atr: float) -> float:
        """Return the nearest support below price, else price - ATR."""
        below = [s for s in supports if s < price]
        if below:
            return max(below)
        return round(price - atr, 6)

    def _nearest_resistance(self, price: float, resistances: List[float], atr: float) -> float:
        """Return the nearest resistance above price, else price + ATR."""
        above = [r for r in resistances if r > price]
        if above:
            return min(above)
        return round(price + atr, 6)

    def _take_profits(self, entry: float, stop: float, direction: str) -> List[float]:
        """Return three take-profit targets (TP1/TP2/TP3) at increasing RR."""
        risk = abs(entry - stop)
        ratios = [1.0, DEFAULT_RR, DEFAULT_RR * 1.5]
        tps = []
        for ratio in ratios:
            if direction == "long":
                tps.append(round(entry + risk * ratio, 6))
            else:
                tps.append(round(entry - risk * ratio, 6))
        return tps
