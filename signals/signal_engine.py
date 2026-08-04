"""Signal generation engine that combines market structure and indicators into actionable trade signals."""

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


class SignalEngine:
    """Create non-repainting, high-confidence trade signals from completed market data."""

    def __init__(self, risk_manager: Optional[RiskManager] = None, min_confidence: float = MIN_CONFIDENCE) -> None:
        """Initialize the signal engine dependencies."""
        self.market_structure_detector = MarketStructureDetector()
        self.technical_indicators = TechnicalIndicators()
        self.multiframe_analyzer = MultiTimeFrameAnalyzer()
        self.risk_manager = risk_manager or RiskManager()
        self.min_confidence = min_confidence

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
            # Strong/momentum RSI: still supports the trend direction.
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
        """Generate a high-confidence trade signal from the latest completed candle."""
        if df.empty or len(df) < 50:
            return None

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
            factors = confluence["bullish_factors"]
        else:
            direction = "short"
            score = bearish_score
            factors = confluence["bearish_factors"]

        # Daily trend filter: do not trade against the Daily trend unless confidence > 90%.
        if primary_trend == "bearish" and direction == "long":
            confidence = self._confidence_from_score(score, MAX_SCORE)
            if confidence <= PRIMARY_CONTRARIAN_THRESHOLD:
                return None
        elif primary_trend == "bullish" and direction == "short":
            confidence = self._confidence_from_score(score, MAX_SCORE)
            if confidence <= PRIMARY_CONTRARIAN_THRESHOLD:
                return None

        confidence = self._confidence_from_score(score, MAX_SCORE)

        # Only generate high-confidence signals (>= 75%).
        if confidence < self.min_confidence:
            return None

        # Build entry / stop / target.
        entry_price = current_close
        stop_loss = self.risk_manager.calculate_atr_stop_loss(entry_price, direction, current_atr)
        take_profit = self.risk_manager.calculate_take_profit(entry_price, stop_loss, direction)
        risk_reward = self.risk_manager.calculate_risk_reward(entry_price, stop_loss, take_profit)

        # Round entry to two decimals for readability.
        entry_price = round(entry_price, 2)

        signal_reason = self._build_signal_reason(direction, factors, primary_trend, mtf)
        explanation_parts = self._build_explanation(direction, factors, primary_trend, mtf, current_rsi, current_atr)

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
                "rsi": current_rsi,
                "ema20": current_ema20,
                "ema50": current_ema50,
                "atr": current_atr,
                "structure": structure.explanation,
                "primary_trend": primary_trend,
                "mtf_confidence": mtf.get("confidence"),
                "bullish_score": round(bullish_score, 2),
                "bearish_score": round(bearish_score, 2),
            },
        )
        return signal

    def _build_signal_reason(self, direction: str, factors: list[str], primary_trend: str, mtf: dict) -> str:
        """Compose a concise, human-readable reason for the signal."""
        parts: list[str] = []
        parts.append(f"{direction.upper()} setup")
        if primary_trend != "neutral":
            parts.append(f"Daily trend {primary_trend}")
        if factors:
            parts.append("via " + "; ".join(factors))
        return " ".join(parts)

    def _build_explanation(self, direction: str, factors: list[str], primary_trend: str, mtf: dict, rsi: float, atr: float) -> list[str]:
        """Build a detailed explanation of the signal."""
        parts: list[str] = []
        parts.append(f"A {direction} setup is present with strong confluence.")
        if primary_trend != "neutral":
            parts.append(f"The Daily trend is {primary_trend}.")
        if factors:
            parts.append("Supporting factors: " + "; ".join(factors) + ".")
        parts.append(f"RSI is {rsi:.1f} and ATR is {atr:.2f}.")
        return parts
