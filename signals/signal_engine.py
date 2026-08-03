"""Signal generation engine that combines market structure and indicators into actionable trade signals."""

from __future__ import annotations

from typing import Dict, Optional

import pandas as pd

from indicators.market_structure import MarketStructureDetector
from indicators.multi_timeframe import MultiTimeFrameAnalyzer
from indicators.technical_indicators import TechnicalIndicators
from signals.signal_models import TradeSignal
from strategy.risk_manager import RiskManager


class SignalEngine:
    """Create non-repainting trade signals from completed market data."""

    def __init__(self, risk_manager: Optional[RiskManager] = None) -> None:
        """Initialize the signal engine dependencies."""
        self.market_structure_detector = MarketStructureDetector()
        self.technical_indicators = TechnicalIndicators()
        self.multiframe_analyzer = MultiTimeFrameAnalyzer()
        self.risk_manager = risk_manager or RiskManager()

    def generate_signal(self, df: pd.DataFrame, symbol: str, timeframe: str, data_by_tf: Optional[Dict[str, pd.DataFrame]] = None) -> Optional[TradeSignal]:
        """Generate a trade signal from the latest completed candle."""
        if df.empty:
            return None

        structure = self.market_structure_detector.detect(df)
        rsi_series = self.technical_indicators.calculate_rsi(df["close"])
        ema20 = self.technical_indicators.calculate_ema(df["close"], 20)
        ema50 = self.technical_indicators.calculate_ema(df["close"], 50)
        volume_metrics = self.technical_indicators.calculate_volume_analysis(df)
        fair_value_gap = self.technical_indicators.calculate_fair_value_gap(df)
        liquidity_sweep = self.technical_indicators.detect_liquidity_sweep(df)
        order_block = self.technical_indicators.detect_order_block(df)

        current_close = float(df["close"].iloc[-1])
        current_rsi = float(rsi_series.iloc[-1])
        current_ema20 = float(ema20.iloc[-1])
        current_ema50 = float(ema50.iloc[-1])

        direction = "neutral"
        confidence = 0.5
        explanation_parts: list[str] = []

        bullish_bias = (structure.higher_high or structure.higher_low or current_close > current_ema20) and current_ema20 > current_ema50
        bearish_bias = (structure.lower_high or structure.lower_low or current_close < current_ema20) and current_ema20 < current_ema50

        if bullish_bias:
            direction = "long"
            confidence = 0.8
            explanation_parts.append("The market is showing bullish momentum, with price above the 20 EMA and the 20 EMA above the 50 EMA.")
        elif bearish_bias:
            direction = "short"
            confidence = 0.8
            explanation_parts.append("The market is showing bearish momentum, with price below the 20 EMA and the 20 EMA below the 50 EMA.")
        else:
            explanation_parts.append("The market remains mixed and the setup is not strong enough for a trade.")

        if volume_metrics["volume_spike"]:
            explanation_parts.append("Volume is expanding, which supports conviction.")
        if fair_value_gap is not None and fair_value_gap > 0:
            explanation_parts.append("A fair value gap is present and may act as a target zone.")
        if liquidity_sweep is not None:
            explanation_parts.append("Recent price action likely swept liquidity before reversing.")
        if order_block is not None:
            explanation_parts.append("A strong impulse candle suggests an order block may be forming.")
        if data_by_tf:
            mtf = self.multiframe_analyzer.analyze(data_by_tf)
            if mtf["trend"] != "neutral":
                explanation_parts.append(mtf["message"])  # type: ignore[arg-type]
                confidence = min(0.95, confidence + float(mtf["confidence"]))

        if direction == "neutral":
            return None

        entry_price = current_close
        stop_loss = self.risk_manager.calculate_stop_loss(df, direction)
        take_profit = self.risk_manager.calculate_take_profit(entry_price, stop_loss, direction)
        risk_reward = self.risk_manager.calculate_risk_reward(entry_price, stop_loss, take_profit)
        signal = TradeSignal(
            symbol=symbol,
            timeframe=timeframe,
            direction=direction,
            entry_price=entry_price,
            stop_loss=stop_loss,
            take_profit=take_profit,
            risk_reward=risk_reward,
            confidence=round(confidence, 2),
            explanation=" ".join(explanation_parts),
            metadata={
                "rsi": current_rsi,
                "ema20": current_ema20,
                "ema50": current_ema50,
                "structure": structure.explanation,
            },
        )
        return signal
