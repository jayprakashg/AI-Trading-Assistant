"""Data models for the Smart Chart Analysis Auto Drawing Engine.

Each drawing object is normalized into a serializable dictionary so the
frontend can render it on TradingView Lightweight Charts. Drawing objects
carry a ``kind`` discriminator that the frontend mapping layer uses to select
the correct primitive (price line, marker, box, line series, etc.).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, List, Optional


@dataclass(slots=True)
class Drawing:
    """A single normalized drawing object produced by the analysis engine.

    Attributes
    ----------
    kind:
        Discriminator used by the frontend to pick the correct primitive.
        One of: ``support``, ``resistance``, ``trend_line``, ``zone``,
        ``order_block``, ``fvg``, ``liquidity_sweep``, ``bos``, ``choch``,
        ``equal_high``, ``equal_low``, ``premium_discount``, ``swing_high``,
        ``swing_low``, ``fibonacci``, ``entry``, ``stop_loss``,
        ``take_profit``, ``session_high``, ``session_low``.
    explanation:
        AI-generated narrative describing why this drawing was detected.
    """

    kind: str
    data: dict[str, Any] = field(default_factory=dict)
    explanation: str = ""
    confidence: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        """Serialize the drawing to a JSON-friendly dictionary."""
        return {
            "kind": self.kind,
            "data": self.data,
            "explanation": self.explanation,
            "confidence": round(self.confidence, 2),
        }


@dataclass(slots=True)
class TradeSetup:
    """A high-level trade plan summary derived from the drawings."""

    direction: str = "neutral"
    entry: Optional[float] = None
    stop_loss: Optional[float] = None
    take_profits: List[float] = field(default_factory=list)
    risk_reward: Optional[float] = None
    confidence: float = 0.0
    summary: str = ""

    def to_dict(self) -> dict[str, Any]:
        """Serialize the trade setup to a JSON-friendly dictionary."""
        return {
            "direction": self.direction,
            "entry": self.entry,
            "stop_loss": self.stop_loss,
            "take_profits": self.take_profits,
            "risk_reward": self.risk_reward,
            "confidence": round(self.confidence, 2),
            "summary": self.summary,
        }


@dataclass(slots=True)
class ChartAnalysis:
    """The full result of a chart analysis run.

    Contains the list of detected drawings, a market trend summary, a
    confidence score, and an optional trade setup.
    """

    symbol: str
    timeframe: str
    drawings: List[Drawing] = field(default_factory=list)
    trend: str = "neutral"
    confidence: float = 0.0
    setup: Optional[TradeSetup] = None

    def to_dict(self) -> dict[str, Any]:
        """Serialize the full analysis to a JSON-friendly dictionary."""
        return {
            "symbol": self.symbol,
            "timeframe": self.timeframe,
            "trend": self.trend,
            "confidence": round(self.confidence, 2),
            "setup": self.setup.to_dict() if self.setup else None,
            "drawings": [d.to_dict() for d in self.drawings],
        }

    def add(self, drawing: Drawing) -> None:
        """Append a drawing to the analysis result."""
        self.drawings.append(drawing)
