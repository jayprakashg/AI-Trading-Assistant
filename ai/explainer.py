"""AI-style explanation engine that turns raw signal data into a concise trade narrative."""

from __future__ import annotations

from typing import Optional

from signals.signal_models import TradeSignal


class AIExplanationEngine:
    """Generate human-readable explanations for signals in a deterministic, non-repainting way."""

    def __init__(self) -> None:
        """Initialize the explanation engine."""
        self.template = "{direction} setup detected for {symbol} on {timeframe}. Entry at {entry_price:.2f}, stop at {stop_loss:.2f}, target at {take_profit:.2f}. Confidence is {confidence:.0%}. Explanation: {explanation}"

    def explain(self, signal: Optional[TradeSignal]) -> str:
        """Create a professional explanation for a signal."""
        if signal is None:
            return "No actionable trade signal was generated."
        return self.template.format(
            direction=signal.direction.upper(),
            symbol=signal.symbol,
            timeframe=signal.timeframe,
            entry_price=signal.entry_price,
            stop_loss=signal.stop_loss,
            take_profit=signal.take_profit,
            confidence=signal.confidence,
            explanation=signal.explanation,
        )
