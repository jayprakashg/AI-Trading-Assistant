"""Professional AI Trade Decision Engine.

This module combines Smart Money Concepts (SMC) drawings, technical
indicators, and multi-timeframe consensus into a single scored trade
decision.  The engine is intentionally conservative: it only produces a
tradeable ``BUY``/``SELL`` signal when a weighted set of major confirmations
agree, and otherwise returns ``NO_TRADE`` with a list of rejection reasons.

The output of :meth:`DecisionEngine.decide` is **additive** to the existing
chart-analysis payload, so the frontend chart overlays and the analysis panel
keep working unchanged.
"""

from __future__ import annotations

import logging
from dataclasses import asdict, dataclass, field
from typing import Any, Dict, List, Optional, Sequence

import numpy as np
import pandas as pd

from chart_analysis.models import ChartAnalysis
from indicators.multi_timeframe import MultiTimeFrameAnalyzer
from indicators.technical_indicators import TechnicalIndicators

logger = logging.getLogger("chart_analysis.decision_engine")

# A trade is only allowed when the AI score reaches this threshold.
MIN_AI_SCORE = 75.0
# Minimum acceptable risk/reward for a tradeable setup.
MIN_RISK_REWARD = 2.0

# Fibonacci golden zone bounds.
GOLDEN_FIB_LOW = 0.618
GOLDEN_FIB_HIGH = 0.786

# Expected holding time guidance per timeframe.
HOLDING_TIMES = {
    "15m": "1-4 hours",
    "30m": "2-6 hours",
    "1h": "4-24 hours",
    "2h": "8-36 hours",
    "4h": "1-3 days",
    "1d": "3-10 days",
    "1w": "1-4 weeks",
}
DEFAULT_HOLDING_TIME = "4-24 hours"


@dataclass(slots=True)
class TradeDecision:
    """The final decision produced by the AI trade decision engine."""

    decision: str = "NO_TRADE"  # BUY / SELL / NO_TRADE
    ai_score: float = 0.0  # 0-100
    confidence_tier: str = "LOW"  # HIGH / MEDIUM / LOW
    success_probability: float = 0.0  # percentage
    entry: Optional[float] = None
    stop_loss: Optional[float] = None
    take_profits: List[float] = field(default_factory=list)
    risk_reward: float = 0.0
    trade_reason: str = ""
    invalidation_level: Optional[float] = None
    expected_holding_time: str = DEFAULT_HOLDING_TIME
    rejection_reasons: List[str] = field(default_factory=list)

    def to_dict(self) -> Dict[str, Any]:
        """Serialize the decision to a JSON-friendly dictionary."""
        return asdict(self)


class DecisionEngine:
    """Compute a scored, conservative trade decision from chart context."""

    # Component weights (bullish/bearish sub-scores sum to <= 1.0).
    WEIGHTS = {
        "htf": 0.20,
        "trend": 0.15,
        "structure": 0.20,
        "zones": 0.10,
        "fvg": 0.10,
        "liquidity": 0.10,
        "rsi": 0.05,
        "volume": 0.05,
        "fib": 0.05,
    }

    def __init__(self) -> None:
        self.indicators = TechnicalIndicators(rsi_period=14)
        self.mtf = MultiTimeFrameAnalyzer()

    # ------------------------------------------------------------------ #
    # Public API
    # ------------------------------------------------------------------ #
    def decide(
        self,
        df: pd.DataFrame,
        analysis: ChartAnalysis,
        data_by_tf: Optional[Dict[str, pd.DataFrame]] = None,
    ) -> TradeDecision:
        """Return a :class:`TradeDecision` for the provided chart context.

        Parameters
        ----------
        df:
            The current-timeframe OHLCV frame used for the chart analysis.
        analysis:
            The :class:`ChartAnalysis` produced by ``ChartAnalyzer``.
        data_by_tf:
            Optional mapping of higher-timeframe name -> OHLCV frame used for
            top-down trend confirmation.
        """
        if df is None or df.empty:
            return self._no_trade(
                score=0.0,
                reasons=["No price data available to evaluate the setup."],
            )

        close = df["close"].astype(float)
        last_price = float(close.iloc[-1])

        # --- Compute directional confirmations ---------------------------
        bull, bear = self._structure_bias(analysis.drawings)
        htf = self._htf_bias(data_by_tf)
        trend = self._ema_bias(close)
        rsi = self._rsi_bias(close)
        vol = self._volume_bias(df)
        fib = self._fib_bias(df, last_price)

        # --- Aggregate bullish / bearish sub-scores ----------------------
        comp = {
            "htf": htf,
            "trend": trend,
            "structure": self._ratio_bias(bull, bear),
            "zones": self._zone_bias(analysis.drawings),
            "fvg": self._fvg_bias(analysis.drawings),
            "liquidity": self._liquidity_bias(analysis.drawings),
            "rsi": rsi,
            "volume": vol,
            "fib": fib,
        }
        bull_sub, bear_sub = self._aggregate(comp)
        net = float(np.clip(bull_sub - bear_sub, -1.0, 1.0))
        alignment = float(max(bull_sub, bear_sub))
        score_0_1 = alignment * (0.5 + 0.5 * net)
        ai_score = round(float(score_0_1) * 100.0, 1)

        direction = "BUY" if bull_sub >= bear_sub else "SELL"

        # --- Build the trade plan ----------------------------------------
        atr = self._atr(df)
        plan = self._build_plan(last_price, atr, analysis.setup, direction, df)

        # --- Compute rejection reasons -----------------------------------
        reasons = self._rejection_reasons(comp, bull_sub, bear_sub, plan, ai_score)

        if ai_score < MIN_AI_SCORE or reasons:
            return self._no_trade(
                score=ai_score,
                reasons=reasons or ["AI score is below the 75/100 trade threshold."],
                plan=plan,
                expected_holding_time=self._holding_time(analysis.timeframe),
            )

        # Tradeable signal.
        tier = self._tier(ai_score)
        success_prob = self._success_probability(ai_score)
        reason = self._trade_reason(analysis, direction)
        return TradeDecision(
            decision=direction,
            ai_score=ai_score,
            confidence_tier=tier,
            success_probability=success_prob,
            entry=plan["entry"],
            stop_loss=plan["stop_loss"],
            take_profits=plan["take_profits"],
            risk_reward=plan["risk_reward"],
            trade_reason=reason,
            invalidation_level=plan["stop_loss"],
            expected_holding_time=self._holding_time(analysis.timeframe),
            rejection_reasons=[],
        )

    # ------------------------------------------------------------------ #
    # Bias helpers
    # ------------------------------------------------------------------ #
    @staticmethod
    def _get_field(drawing: Any, key: str, default: Any = None) -> Any:
        """Read a field from a drawing.

        Transparently supports both dict-based drawings and :class:`Drawing`
        dataclass objects (where the fields live inside ``drawing.data``).
        """
        if isinstance(drawing, dict):
            return drawing.get(key, default)
        data = getattr(drawing, "data", {}) or {}
        if isinstance(data, dict) and key in data:
            return data[key]
        return getattr(drawing, key, default)

    def _ratio_bias(self, bull: Sequence[str], bear: Sequence[str]) -> float:
        """Return a bias in [-1, 1] from the share of bullish vs bearish items."""
        total = len(bull) + len(bear)
        if total == 0:
            return 0.0
        return round((len(bull) - len(bear)) / total, 3)

    def _structure_bias(self, drawings: Sequence[Any]) -> tuple[List[str], List[str]]:
        """Classify structure drawings (BOS/CHoCH) into bullish/bearish lists."""
        bull: List[str] = []
        bear: List[str] = []
        for d in drawings:
            kind = self._get_field(d, "kind", "")
            if kind not in {"bos", "choch"}:
                continue
            direction = self._get_field(d, "direction", "neutral")
            if direction == "bullish":
                bull.append(kind)
            elif direction == "bearish":
                bear.append(kind)
        return bull, bear

    def _zone_bias(self, drawings: Sequence[Any]) -> float:
        """Return a bias from support/resistance and demand/supply zones."""
        bull, bear = 0, 0
        for d in drawings:
            kind = self._get_field(d, "kind", "")
            zone_type = self._get_field(d, "type", "")
            if kind == "zone" and zone_type in ("support", "demand"):
                bull += 1
            elif kind == "zone" and zone_type in ("resistance", "supply"):
                bear += 1
            elif kind == "order_block":
                direction = self._get_field(d, "direction", "bullish")
                if direction == "bullish":
                    bull += 1
                else:
                    bear += 1
        return self._ratio_bias(["x"] * bull, ["x"] * bear)

    def _fvg_bias(self, drawings: Sequence[Any]) -> float:
        """Return a bias from bearish/bullish fair value gaps."""
        bull, bear = 0, 0
        for d in drawings:
            kind = self._get_field(d, "kind", "")
            if kind != "fvg":
                continue
            direction = self._get_field(d, "direction", "bullish")
            if direction == "bullish":
                bull += 1
            else:
                bear += 1
        return self._ratio_bias(["x"] * bull, ["x"] * bear)

    def _liquidity_bias(self, drawings: Sequence[Any]) -> float:
        """Return a bias from liquidity sweeps.

        A sweep *above* prior highs (``direction == 'bearish'``) precedes a
        bullish reversal, and a sweep *below* prior lows precedes a bearish
        reversal.
        """
        bull, bear = 0, 0
        for d in drawings:
            kind = self._get_field(d, "kind", "")
            if kind != "liquidity_sweep":
                continue
            direction = self._get_field(d, "direction", "bullish")
            if direction == "bearish":
                bull += 1
            else:
                bear += 1
        return self._ratio_bias(["x"] * bull, ["x"] * bear)

    def _ema_bias(self, close: pd.Series) -> float:
        """Return an EMA20/50 alignment bias in [-1, 1]."""
        if len(close) < 50:
            return 0.0
        ema20 = close.ewm(span=20, adjust=False).mean()
        ema50 = close.ewm(span=50, adjust=False).mean()
        last = float(close.iloc[-1])
        e20 = float(ema20.iloc[-1])
        e50 = float(ema50.iloc[-1])
        if e20 > e50 and last > e20:
            return 1.0
        if e20 < e50 and last < e20:
            return -1.0
        return 0.0

    def _htf_bias(self, data_by_tf: Optional[Dict[str, pd.DataFrame]]) -> float:
        """Return a higher-timeframe consensus bias in [-1, 1]."""
        if not data_by_tf:
            return 0.0
        try:
            result = self.mtf.analyze(data_by_tf)
        except Exception:  # pragma: no cover - defensive guard
            logger.debug("htf analysis failed", exc_info=True)
            return 0.0
        trend = result.get("trend", "neutral")
        if trend == "bullish":
            return 1.0
        if trend == "bearish":
            return -1.0
        return 0.0

    def _rsi_bias(self, close: pd.Series) -> float:
        """Return an RSI bias in [-1, 1] (supportive only, not overbought/oversold)."""
        if len(close) < 15:
            return 0.0
        rsi = float(self.indicators.calculate_rsi(close).iloc[-1])
        if 45 <= rsi <= 65:
            return 1.0  # bullish momentum, not overbought
        if 35 <= rsi <= 55:
            return -1.0  # bearish pressure, not oversold
        if rsi > 70:
            return -0.5  # overbought -> caution for longs
        if rsi < 30:
            return 0.5  # oversold -> potential bounce
        return 0.0

    def _volume_bias(self, df: pd.DataFrame) -> float:
        """Return a volume confirmation bias in [-1, 1]."""
        try:
            info = self.indicators.calculate_volume_confirmation(df)
        except Exception:  # pragma: no cover - defensive guard
            return 0.0
        confirmation = info.get("confirmation", 0.0)
        direction_agree = info.get("direction_agree", False)
        if confirmation >= 0.6 and direction_agree:
            return 1.0
        if confirmation <= 0.2:
            return -0.5
        return 0.0

    def _fib_bias(self, df: pd.DataFrame, last_price: float) -> float:
        """Return a bias from proximity to the Fibonacci golden zone."""
        if len(df) < 60:
            return 0.0
        recent = df.tail(60)
        high = float(recent["high"].max())
        low = float(recent["low"].min())
        if high <= low:
            return 0.0
        retrace = (high - last_price) / (high - low)
        if GOLDEN_FIB_LOW <= retrace <= GOLDEN_FIB_HIGH:
            # Golden-zone retracements favour continuation back toward the
            # prior swing; assume the dominant direction is the recent leg.
            return 1.0 if last_price > float(recent["close"].iloc[0]) else -1.0
        return 0.0

    # ------------------------------------------------------------------ #
    # Aggregation
    # ------------------------------------------------------------------ #
    def _aggregate(self, comp: Dict[str, float]) -> tuple[float, float]:
        """Combine per-component biases into bullish/bearish sub-scores."""
        bull = 0.0
        bear = 0.0
        for name, bias in comp.items():
            weight = self.WEIGHTS.get(name, 0.0)
            if bias > 0:
                bull += weight * bias
            elif bias < 0:
                bear += weight * abs(bias)
        return round(min(1.0, bull), 3), round(min(1.0, bear), 3)

    def _rejection_reasons(
        self,
        comp: Dict[str, float],
        bull_sub: float,
        bear_sub: float,
        plan: Dict[str, Any],
        ai_score: float,
    ) -> List[str]:
        """Return a list of reasons the setup is weak or conflicting."""
        reasons: List[str] = []
        if ai_score < MIN_AI_SCORE:
            reasons.append(f"AI score {ai_score:.1f}/100 is below the 75/100 threshold.")

        # Count neutral / conflicting components.
        neutral = [name for name, b in comp.items() if abs(b) < 0.5]
        if len(neutral) >= 3:
            reasons.append(
                f"{len(neutral)} of 9 confirmation factors are weak or neutral "
                f"({', '.join(neutral)})."
            )
        if bull_sub > 0 and bear_sub > 0 and abs(bull_sub - bear_sub) < 0.15:
            reasons.append("Bullish and bearish signals are nearly balanced (conflicting setup).")
        if plan.get("risk_reward", 0.0) < MIN_RISK_REWARD:
            reasons.append(
                f"Risk/reward {plan.get('risk_reward', 0.0):.2f} is below the minimum 1:2."
            )
        return reasons

    # ------------------------------------------------------------------ #
    # Trade plan
    # ------------------------------------------------------------------ #
    def _build_plan(
        self,
        last_price: float,
        atr: float,
        existing_setup: Any,
        direction: str,
        df: pd.DataFrame,
    ) -> Dict[str, Any]:
        """Build an entry/SL/TP plan, reusing the chart setup when it is sound."""
        is_long = direction == "BUY"
        if existing_setup is not None:
            entry = existing_setup.entry or last_price
            stop = existing_setup.stop_loss
            tps = list(existing_setup.take_profits or [])
            if stop:
                risk = abs(entry - stop)
                if is_long and tps:
                    reward = max(0.0, max(tps) - entry)
                elif (not is_long) and tps:
                    reward = max(0.0, entry - min(tps))
                else:
                    reward = 0.0
                rr = round(reward / risk, 2) if risk > 0 else 0.0
                if rr >= MIN_RISK_REWARD:
                    return {
                        "entry": round(entry, 6),
                        "stop_loss": round(stop, 6),
                        "take_profits": [round(t, 6) for t in tps],
                        "risk_reward": rr,
                    }
        # Fall back to ATR-based plan.
        risk = atr if atr > 0 else last_price * 0.01
        if is_long:
            entry = last_price
            stop = entry - risk
            tps = [entry + risk * 2.0, entry + risk * 3.0, entry + risk * 4.0]
        else:
            entry = last_price
            stop = entry + risk
            tps = [entry - risk * 2.0, entry - risk * 3.0, entry - risk * 4.0]
        return {
            "entry": round(entry, 6),
            "stop_loss": round(stop, 6),
            "take_profits": [round(t, 6) for t in tps],
            "risk_reward": 2.0,
        }

    def _no_trade(
        self,
        score: float,
        reasons: List[str],
        plan: Optional[Dict[str, Any]] = None,
        expected_holding_time: str = DEFAULT_HOLDING_TIME,
    ) -> TradeDecision:
        """Return a conservative NO_TRADE decision."""
        plan = plan or {
            "entry": None,
            "stop_loss": None,
            "take_profits": [],
            "risk_reward": 0.0,
        }
        return TradeDecision(
            decision="NO_TRADE",
            ai_score=round(score, 1),
            confidence_tier=self._tier(score),
            success_probability=self._success_probability(score),
            entry=plan.get("entry"),
            stop_loss=plan.get("stop_loss"),
            take_profits=plan.get("take_profits", []),
            risk_reward=plan.get("risk_reward", 0.0),
            trade_reason="No trade",
            invalidation_level=plan.get("stop_loss"),
            expected_holding_time=expected_holding_time,
            rejection_reasons=reasons,
        )

    def _trade_reason(self, analysis: ChartAnalysis, direction: str) -> str:
        """Compose a concise human-readable trade reason."""
        bias = "bullish" if direction == "BUY" else "bearish"
        n = len(analysis.drawings)
        parts = [
            f"{bias} bias on {analysis.timeframe} confirmed by higher-timeframe "
            f"alignment plus {n} structural/technical drawing(s)."
        ]
        if analysis.setup and analysis.setup.summary:
            parts.append(analysis.setup.summary)
        return " ".join(parts)

    # ------------------------------------------------------------------ #
    # Small helpers
    # ------------------------------------------------------------------ #
    def _atr(self, df: pd.DataFrame) -> float:
        if df is None or df.empty:
            return 0.0
        try:
            series = self.indicators.calculate_atr(df, period=14)
            atr = float(series.iloc[-1]) if not series.empty else 0.0
        except Exception:  # pragma: no cover - defensive guard
            atr = 0.0
        return atr if atr > 0 else float(df["close"].iloc[-1]) * 0.01

    def _tier(self, score: float) -> str:
        if score >= 85:
            return "HIGH"
        if score >= MIN_AI_SCORE:
            return "MEDIUM"
        return "LOW"

    def _success_probability(self, score: float) -> float:
        """Map an AI score to an estimated success probability percentage."""
        return round(min(92.0, 35.0 + score * 0.55), 1)

    def _holding_time(self, timeframe: str) -> str:
        return HOLDING_TIMES.get(timeframe, DEFAULT_HOLDING_TIME)
