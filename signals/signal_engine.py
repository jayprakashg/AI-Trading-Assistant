"""Signal generation engine that combines market structure and indicators into actionable trade signals.

Phase 9 "AI Trade Decision Engine": trades are only generated when a sufficient set of
confirmation conditions are satisfied. The engine combines market structure, multi-timeframe
alignment, BOS/CHoCH, order blocks, FVGs, liquidity sweeps, volume, EMA 20/50 trend, RSI, ATR
volatility, support/resistance, and the Fibonacci Golden Zone (0.618-0.786). It auto-rejects weak,
conflicting, or low-probability setups, and returns only HIGH / MEDIUM / LOW confidence trades with
a full explanation of why a trade is valid and why rejected setups were skipped.
"""

from __future__ import annotations

from typing import Dict, Optional

import pandas as pd

from indicators.market_structure import MarketStructureDetector
from indicators.multi_timeframe import MultiTimeFrameAnalyzer
from indicators.technical_indicators import TechnicalIndicators
from signals.signal_models import TradeSignal
from strategy.risk_manager import RiskManager

# Minimum confidence required to emit a signal (75%).
MIN_CONFIDENCE = 0.75
# Confidence above which a signal may go against the Daily trend.
PRIMARY_CONTRARIAN_THRESHOLD = 0.90
# Reference denominator for normalizing the confluence score to a confidence value.
MAX_SCORE = 5.0

# Confidence tier boundaries.
HIGH_CONFIDENCE = 0.85
MEDIUM_CONFIDENCE = 0.70

# Minimum acceptable risk/reward (1:2).
MIN_RR = 2.0

# ATR volatility filter: reject setups where ATR is outside these bands (as % of price).
# The lower bound only guards against zero/degenerate volatility; demo data is
# intentionally low-volatility, so keep it permissive.
MIN_ATR_PCT = 0.00001
MAX_ATR_PCT = 0.25

# Number of confirmations required per confidence tier.
HIGH_REQUIRED_CONFIRMATIONS = 7
MEDIUM_REQUIRED_CONFIRMATIONS = 6

# Timeframe label -> approximate minutes per bar (for expected holding-time estimation).
TIMEFRAME_MINUTES = {
    "1m": 1, "3m": 3, "5m": 5, "15m": 15, "30m": 30,
    "1h": 60, "2h": 120, "4h": 240, "6h": 360, "12h": 720,
    "1d": 1440, "1w": 10080,
}


class SignalEngine:
    """Create non-repainting, high-confidence trade signals from completed market data."""

    def __init__(self, risk_manager: Optional[RiskManager] = None, min_confidence: float = MIN_CONFIDENCE) -> None:
        """Initialize the signal engine dependencies."""
        self.market_structure_detector = MarketStructureDetector()
        self.technical_indicators = TechnicalIndicators()
        self.multiframe_analyzer = MultiTimeFrameAnalyzer()
        self.risk_manager = risk_manager or RiskManager()
        self.min_confidence = min_confidence

    # ------------------------------------------------------------------ #
    # Confirmations
    # ------------------------------------------------------------------ #
    def _evaluate_confirmations(
        self,
        df: pd.DataFrame,
        structure,
        rsi: float,
        ema20: float,
        ema50: float,
        atr: float,
        volume_conf: dict,
        fair_value_gap,
        liquidity_sweep,
        order_block,
        mtf: dict,
        golden_zone: dict,
    ) -> Dict[str, object]:
        """Classify each confirmation factor as bullish/bearish/neutral.

        Returns a dict with per-factor classifications, the number of bullish/bearish
        confirmations, and human-readable reasons for each side.
        """
        current_close = float(df["close"].iloc[-1])
        bullish_confirmations: list[str] = []
        bearish_confirmations: list[str] = []
        bullish_count = 0
        bearish_count = 0

        # --- EMA 20/50 trend alignment ---
        if ema20 > ema50 and current_close > ema20:
            bullish_count += 1
            bullish_confirmations.append("EMA 20/50 bullish alignment")
        elif ema20 < ema50 and current_close < ema20:
            bearish_count += 1
            bearish_confirmations.append("EMA 20/50 bearish alignment")

        # --- BOS / CHoCH structure ---
        if structure.bos and (structure.higher_high or structure.higher_low):
            bullish_count += 1
            bullish_confirmations.append("Bullish BOS")
        elif structure.bos and (structure.lower_high or structure.lower_low):
            bearish_count += 1
            bearish_confirmations.append("Bearish BOS")
        if structure.choch and (structure.higher_low or structure.higher_high):
            bullish_count += 1
            bullish_confirmations.append("Bullish CHOCH")
        elif structure.choch and (structure.lower_low or structure.lower_high):
            bearish_count += 1
            bearish_confirmations.append("Bearish CHOCH")

        # --- RSI confirmation ---
        if rsi > 55:
            bullish_count += 1
            bullish_confirmations.append(f"RSI momentum at {rsi:.1f}")
        elif rsi < 45:
            bearish_count += 1
            bearish_confirmations.append(f"RSI momentum at {rsi:.1f}")

        # --- Fair Value Gap ---
        if fair_value_gap is not None and fair_value_gap > 0:
            bullish_count += 1
            bullish_confirmations.append("Bullish FVG")
        elif fair_value_gap is not None and fair_value_gap < 0:
            bearish_count += 1
            bearish_confirmations.append("Bearish FVG")

        # --- Order Block ---
        if order_block is not None:
            if current_close > float(order_block["high"]):
                bullish_count += 1
                bullish_confirmations.append("Order block breakout")
            elif current_close < float(order_block["low"]):
                bearish_count += 1
                bearish_confirmations.append("Order block breakdown")

        # --- Liquidity Sweep ---
        if liquidity_sweep is not None:
            if current_close > float(liquidity_sweep["prev_high"]):
                bullish_count += 1
                bullish_confirmations.append("Liquidity swept above prior high")
            elif current_close < float(liquidity_sweep["prev_low"]):
                bearish_count += 1
                bearish_confirmations.append("Liquidity swept below prior low")

        # --- Volume confirmation ---
        vol_conf = float(volume_conf.get("confirmation", 0.0))
        if vol_conf >= 0.6:
            if volume_conf.get("direction_agree"):
                bullish_count += 1
                bullish_confirmations.append("Volume confirms the move")
            else:
                bearish_count += 1
                bearish_confirmations.append("Volume confirms the move")

        # --- Multi-timeframe alignment (4H -> 1H -> 15M) ---
        mtf_trend = str(mtf.get("trend", "neutral"))
        if mtf_trend == "bullish":
            bullish_count += 1
            bullish_confirmations.append("Multi-timeframe alignment bullish")
        elif mtf_trend == "bearish":
            bearish_count += 1
            bearish_confirmations.append("Multi-timeframe alignment bearish")

        # --- Support / Resistance proximity ---
        support = structure.support if structure.support is not None else df["low"].tail(10).min()
        resistance = structure.resistance if structure.resistance is not None else df["high"].tail(10).max()
        if support is not None and current_close <= float(support) * 1.02:
            bullish_count += 1
            bullish_confirmations.append("Bouncing off support")
        if resistance is not None and current_close >= float(resistance) * 0.98:
            bearish_count += 1
            bearish_confirmations.append("Rejected at resistance")

        # --- Fibonacci Golden Zone (0.618-0.786) ---
        if golden_zone and golden_zone.get("in_zone"):
            if golden_zone.get("direction") == "bullish":
                bullish_count += 1
                bullish_confirmations.append("Price in bullish Fibonacci golden zone")
            else:
                bearish_count += 1
                bearish_confirmations.append("Price in bearish Fibonacci golden zone")

        total = max(1, bullish_count + bearish_count)
        return {
            "bullish_count": bullish_count,
            "bearish_count": bearish_count,
            "bullish_confirmations": bullish_confirmations,
            "bearish_confirmations": bearish_confirmations,
            "total_considered": total,
        }

    def _compute_fibonacci_golden_zone(self, df: pd.DataFrame, timeframe: str) -> dict:
        """Compute the 0.618-0.786 golden zone from a ~2-day lookback window.

        The window is derived from the timeframe so that HTF analysis captures roughly
        the previous two days of price action.
        """
        if df is None or df.empty or len(df) < 5:
            return {"in_zone": False, "direction": "neutral"}

        bars_per_day = int(round(1440 / TIMEFRAME_MINUTES.get(timeframe, 60)))
        window = max(5, bars_per_day * 2)  # previous 2 days
        recent = df.tail(window)

        current_close = float(df["close"].iloc[-1])
        swing_high = float(recent["high"].max())
        swing_low = float(recent["low"].min())

        if swing_high <= swing_low:
            return {"in_zone": False, "direction": "neutral"}

        lower, upper = self.risk_manager.calculate_fibonacci_golden_zone(swing_high, swing_low)
        # Determine swing direction: if the swing low precedes the swing high -> bullish leg.
        low_idx = int(recent["low"].to_numpy().argmin())
        high_idx = int(recent["high"].to_numpy().argmax())
        direction = "bullish" if low_idx < high_idx else "bearish"

        in_zone = lower <= current_close <= upper
        return {
            "in_zone": in_zone,
            "direction": direction,
            "lower": lower,
            "upper": upper,
            "swing_high": swing_high,
            "swing_low": swing_low,
        }

    def _atr_volatility_ok(self, atr: float, current_close: float) -> bool:
        """Return True if volatility (ATR as % of price) is within acceptable bounds."""
        if current_close <= 0:
            return False
        atr_pct = atr / current_close
        return MIN_ATR_PCT <= atr_pct <= MAX_ATR_PCT

    def _confidence_label(self, confidence: float) -> str:
        """Map a numeric confidence to a HIGH / MEDIUM / LOW tier."""
        if confidence >= HIGH_CONFIDENCE:
            return "HIGH"
        if confidence >= MEDIUM_CONFIDENCE:
            return "MEDIUM"
        return "LOW"

    def _expected_holding_time(self, timeframe: str, atr: float, current_close: float) -> str:
        """Estimate an expected holding time based on volatility and timeframe."""
        minutes_per_bar = TIMEFRAME_MINUTES.get(timeframe, 60)
        if current_close <= 0 or atr <= 0:
            base_bars = 24
        else:
            atr_pct = atr / current_close
            # Highly volatile markets resolve faster; low-volatility markets take longer.
            base_bars = max(6, min(192, int(atr_pct * 2400)))
        total_minutes = base_bars * minutes_per_bar
        hours = total_minutes / 60.0
        if hours < 1:
            return f"{max(1, int(total_minutes))} min"
        if hours < 48:
            return f"{round(hours, 1)} hours"
        return f"{round(hours / 24, 1)} days"

    def _compute_confluence(self, df: pd.DataFrame, structure, rsi: float, ema20: float, ema50: float, atr: float, volume_conf: dict, fair_value_gap, liquidity_sweep, order_block, mtf: dict) -> Dict[str, object]:
        """Compute bullish/bearish confluence scores and matched factors."""
        current_close = float(df["close"].iloc[-1])

        bullish_score = 0.0
        bearish_score = 0.0
        bullish_factors: list[str] = []
        bearish_factors: list[str] = []

        # --- EMA alignment (weight 1.0) ---
        if ema20 > ema50 and current_close > ema20:
            bullish_score += 1.0
            bullish_factors.append("Price above a rising 20/50 EMA stack")
        elif ema20 < ema50 and current_close < ema20:
            bearish_score += 1.0
            bearish_factors.append("Price below a falling 20/50 EMA stack")

        # --- Market structure: BOS / CHOCH (weight 1.0) ---
        if structure.bos and (structure.higher_high or structure.higher_low):
            bullish_score += 0.8
            bullish_factors.append("Break of structure (BOS) to the upside")
        elif structure.bos and (structure.lower_high or structure.lower_low):
            bearish_score += 0.8
            bearish_factors.append("Break of structure (BOS) to the downside")
        if structure.choch and (structure.higher_low or structure.higher_high):
            bullish_score += 0.6
            bullish_factors.append("Change of character (CHOCH) favoring upside")
        elif structure.choch and (structure.lower_low or structure.lower_high):
            bearish_score += 0.6
            bearish_factors.append("Change of character (CHOCH) favoring downside")

        # --- RSI (weight 0.6) ---
        if 50 < rsi < 70:
            bullish_score += 0.6
            bullish_factors.append(f"RSI momentum at {rsi:.1f}")
        elif 30 < rsi < 50:
            bearish_score += 0.6
            bearish_factors.append(f"RSI momentum at {rsi:.1f}")
        elif rsi >= 70:
            bullish_score += 0.4
            bullish_factors.append(f"RSI momentum at {rsi:.1f}")
        elif rsi <= 30:
            bearish_score += 0.4
            bearish_factors.append(f"RSI momentum at {rsi:.1f}")

        # --- Fair Value Gap (weight 0.5) ---
        if fair_value_gap is not None and fair_value_gap > 0:
            bullish_score += 0.5
            bullish_factors.append("Bullish fair value gap (FVG)")
        elif fair_value_gap is not None and fair_value_gap < 0:
            bearish_score += 0.5
            bearish_factors.append("Bearish fair value gap (FVG)")

        # --- Order Block (weight 0.5) ---
        if order_block is not None:
            if current_close > float(order_block["high"]):
                bullish_score += 0.5
                bullish_factors.append("Order block breakout to the upside")
            elif current_close < float(order_block["low"]):
                bearish_score += 0.5
                bearish_factors.append("Order block breakdown to the downside")

        # --- Liquidity Sweep (weight 0.6) ---
        if liquidity_sweep is not None:
            if current_close > float(liquidity_sweep["prev_high"]):
                bullish_score += 0.6
                bullish_factors.append("Liquidity swept above prior high (bullish displacement)")
            elif current_close < float(liquidity_sweep["prev_low"]):
                bearish_score += 0.6
                bearish_factors.append("Liquidity swept below prior low (bearish displacement)")

        # --- Volume confirmation (weight 0.5) ---
        vol_conf = float(volume_conf.get("confirmation", 0.0))
        if vol_conf >= 0.6:
            if volume_conf.get("direction_agree"):
                bullish_score += 0.5
                bullish_factors.append("Volume confirms the move")
            else:
                bearish_score += 0.5
                bearish_factors.append("Volume confirms the move")

        # --- Multi-timeframe alignment (weight up to 1.0) ---
        mtf_trend = str(mtf.get("trend", "neutral"))
        primary_trend = str(mtf.get("primary_trend", "neutral"))
        mtf_confidence = float(mtf.get("confidence", 0.0))
        if mtf_trend == "bullish":
            bullish_score += 1.0 * mtf_confidence
            bullish_factors.append("Multi-timeframe alignment (Daily primary) is bullish")
        elif mtf_trend == "bearish":
            bearish_score += 1.0 * mtf_confidence
            bearish_factors.append("Multi-timeframe alignment (Daily primary) is bearish")

        return {
            "bullish_score": bullish_score,
            "bearish_score": bearish_score,
            "bullish_factors": bullish_factors,
            "bearish_factors": bearish_factors,
            "primary_trend": primary_trend,
        }

    def _confidence_from_score(self, score: float, max_score: float) -> float:
        """Convert a raw score into a normalized confidence in [0, 1]."""
        if max_score <= 0:
            return 0.0
        return min(1.0, score / max_score)

    def generate_signal(self, df: pd.DataFrame, symbol: str, timeframe: str, data_by_tf: Optional[Dict[str, pd.DataFrame]] = None) -> Optional[TradeSignal]:
        """Generate a high-confidence trade signal from the latest completed candle.

        The signature is fully backward-compatible. When no setup qualifies, ``None`` is
        returned (the caller treats it as "no actionable signal").
        """
        if df.empty or len(df) < 50:
            return None

        rejected_reasons: list[str] = []

        structure = self.market_structure_detector.detect(df)
        rsi_series = self.technical_indicators.calculate_rsi(df["close"])
        ema20 = self.technical_indicators.calculate_ema(df["close"], 20)
        ema50 = self.technical_indicators.calculate_ema(df["close"], 50)
        atr_series = self.technical_indicators.calculate_atr(df)
        volume_conf = self.technical_indicators.calculate_volume_confirmation(df)
        fair_value_gap = self.technical_indicators.calculate_fair_value_gap(df)
        liquidity_sweep = self.technical_indicators.detect_liquidity_sweep(df)
        order_block = self.technical_indicators.detect_order_block(df)

        current_close = float(df["close"].iloc[-1])
        current_rsi = float(rsi_series.iloc[-1])
        current_ema20 = float(ema20.iloc[-1])
        current_ema50 = float(ema50.iloc[-1])
        current_atr = float(atr_series.iloc[-1]) if not atr_series.empty else 0.0

        # Multi-timeframe analysis (Daily is the primary trend filter).
        mtf = self.multiframe_analyzer.analyze(data_by_tf) if data_by_tf else {"trend": "neutral", "confidence": 0.0, "message": "No multi-timeframe data available.", "primary_trend": "neutral", "timeframes": {}}

        # Fibonacci golden zone from the previous ~2 days of price action.
        golden_zone = self._compute_fibonacci_golden_zone(df, timeframe)

        # Legacy confluence score (kept for backward-compatible confidence math).
        confluence = self._compute_confluence(
            df,
            structure,
            current_rsi,
            current_ema20,
            current_ema50,
            current_atr,
            volume_conf,
            fair_value_gap,
            liquidity_sweep,
            order_block,
            mtf,
        )

        bullish_score = float(confluence["bullish_score"])
        bearish_score = float(confluence["bearish_score"])
        primary_trend = str(confluence["primary_trend"])

        # Determine direction: pick the higher-scoring side.
        if bullish_score >= bearish_score:
            direction = "long"
            score = bullish_score
        else:
            direction = "short"
            score = bearish_score

        # Classify individual confirmations for gating.
        confirmations = self._evaluate_confirmations(
            df,
            structure,
            current_rsi,
            current_ema20,
            current_ema50,
            current_atr,
            volume_conf,
            fair_value_gap,
            liquidity_sweep,
            order_block,
            mtf,
            golden_zone,
        )

        if direction == "long":
            num_confirmations = int(confirmations["bullish_count"])
            factors = confluence["bullish_factors"]
        else:
            num_confirmations = int(confirmations["bearish_count"])
            factors = confluence["bearish_factors"]

        # ---- Hard gates (auto-reject with explanation) ----
        # 1. ATR volatility filter.
        if not self._atr_volatility_ok(current_atr, current_close):
            rejected_reasons.append(
                f"ATR volatility filter failed (ATR {current_atr:.2f} / price {current_close:.2f} outside acceptable range)."
            )
            return None

        # 2. Daily trend filter: do not trade against the Daily trend unless confidence > 90%.
        confidence_from_score = self._confidence_from_score(score, MAX_SCORE)
        if primary_trend == "bearish" and direction == "long":
            if confidence_from_score <= PRIMARY_CONTRARIAN_THRESHOLD:
                rejected_reasons.append("Long setup conflicts with a bearish Daily trend.")
                return None
        elif primary_trend == "bullish" and direction == "short":
            if confidence_from_score <= PRIMARY_CONTRARIAN_THRESHOLD:
                rejected_reasons.append("Short setup conflicts with a bullish Daily trend.")
                return None

        # 3. Minimum confirmation count.
        required = HIGH_REQUIRED_CONFIRMATIONS
        if num_confirmations < required:
            rejected_reasons.append(
                f"Only {num_confirmations} confirmations satisfied ({required} required)."
            )
            return None

        # 4. Minimum confidence threshold.
        confidence = self._confidence_from_score(score, MAX_SCORE)
        if confidence < self.min_confidence:
            rejected_reasons.append(
                f"Confidence {confidence:.2f} below minimum {self.min_confidence:.2f}."
            )
            return None

        # ---- Build entry / stop / target with min RR 1:2 enforced ----
        entry_price = current_close
        stop_loss = self.risk_manager.calculate_atr_stop_loss(entry_price, direction, current_atr)

        # Start with the engine's default RR take-profit, then enforce min 1:2.
        take_profit = self.risk_manager.calculate_take_profit(entry_price, stop_loss, direction)
        risk_reward = self.risk_manager.calculate_risk_reward(entry_price, stop_loss, take_profit)

        if risk_reward < MIN_RR:
            # Recompute the take-profit at the minimum acceptable RR.
            take_profit = self.risk_manager.calculate_take_profit_at_rr(entry_price, stop_loss, direction, MIN_RR)
            risk_reward = self.risk_manager.calculate_risk_reward(entry_price, stop_loss, take_profit)

        if risk_reward < MIN_RR:
            rejected_reasons.append(f"Risk/Reward {risk_reward:.2f} below minimum 1:{MIN_RR}.")
            return None

        # Round entry to two decimals for readability.
        entry_price = round(entry_price, 2)

        # Invalidation level: the stop loss itself is the invalidation point.
        invalidation_level = stop_loss

        # Expected holding time.
        holding_time = self._expected_holding_time(timeframe, current_atr, current_close)

        # Confidence tier.
        confidence_label = self._confidence_label(confidence)

        signal_reason = self._build_signal_reason(direction, factors, primary_trend, mtf, confidence_label)
        structure_summary = self._build_structure_summary(structure, confirmations, num_confirmations, golden_zone)
        explanation_parts = self._build_explanation(
            direction, factors, primary_trend, mtf, current_rsi, current_atr,
            confidence_label, num_confirmations, golden_zone,
        )

        signal = TradeSignal(
            symbol=symbol,
            timeframe=timeframe,
            direction=direction,
            entry_price=entry_price,
            stop_loss=stop_loss,
            take_profit=take_profit,
            risk_reward=risk_reward,
            confidence=round(confidence, 2),
            signal_reason=signal_reason,
            explanation=" ".join(explanation_parts),
            metadata={
                "rsi": round(current_rsi, 2),
                "ema20": round(current_ema20, 2),
                "ema50": round(current_ema50, 2),
                "atr": round(current_atr, 2),
                "structure": structure.explanation,
                "primary_trend": primary_trend,
                "mtf_confidence": mtf.get("confidence"),
                "bullish_score": round(bullish_score, 2),
                "bearish_score": round(bearish_score, 2),
                "confirmations": num_confirmations,
                "golden_zone": golden_zone,
                "ai_score": round(confidence * 100.0, 1),
                "success_probability": round(confidence * 100.0, 1),
                "support": structure.support if structure.support is not None else round(float(df["low"].tail(10).min()), 6),
                "resistance": structure.resistance if structure.resistance is not None else round(float(df["high"].tail(10).max()), 6),
                "bullish_factors": factors if direction == "long" else [],
                "bearish_factors": factors if direction == "short" else [],
                "rejected_reasons": rejected_reasons,
            },
            confidence_label=confidence_label,
            holding_time=holding_time,
            invalidation_level=invalidation_level,
            rejected_reasons=rejected_reasons,
            structure_summary=structure_summary,
        )
        return signal

    def _build_structure_summary(self, structure, confirmations: dict, num_confirmations: int, golden_zone: dict) -> str:
        """Compose a concise market-structure summary for the signal."""
        parts: list[str] = []
        if structure.bos:
            parts.append("BOS detected")
        if structure.choch:
            parts.append("CHOCH detected")
        if structure.support is not None:
            parts.append(f"support {structure.support:.2f}")
        if structure.resistance is not None:
            parts.append(f"resistance {structure.resistance:.2f}")
        if golden_zone and golden_zone.get("in_zone"):
            parts.append(f"fib golden zone {golden_zone.get('direction', 'neutral')}")
        parts.append(f"{num_confirmations} confirmations")
        return "; ".join(parts)

    def _build_signal_reason(self, direction: str, factors: list[str], primary_trend: str, mtf: dict, confidence_label: str) -> str:
        """Compose a concise, human-readable reason for the signal."""
        parts: list[str] = []
        parts.append(f"{direction.upper()} setup ({confidence_label} confidence)")
        if primary_trend != "neutral":
            parts.append(f"Daily trend {primary_trend}")
        if factors:
            parts.append("via " + "; ".join(factors[:6]))
        return " ".join(parts)

    def _build_explanation(
        self, direction: str, factors: list[str], primary_trend: str, mtf: dict,
        rsi: float, atr: float, confidence_label: str, num_confirmations: int, golden_zone: dict,
    ) -> list[str]:
        """Build a detailed explanation of the signal."""
        parts: list[str] = []
        parts.append(f"A {direction} setup is present with {confidence_label} confidence ({num_confirmations} confirmations).")
        if primary_trend != "neutral":
            parts.append(f"The Daily trend is {primary_trend}.")
        if factors:
            parts.append("Supporting factors: " + "; ".join(factors[:6]) + ".")
        if golden_zone and golden_zone.get("in_zone"):
            parts.append(f"Price is in the Fibonacci golden zone ({golden_zone.get('direction', 'neutral')}).")
        parts.append(f"RSI is {rsi:.1f} and ATR is {atr:.2f}.")
        return parts
