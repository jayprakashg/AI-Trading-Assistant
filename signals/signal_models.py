"""Data classes that represent a trading signal and its explanation."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional


@dataclass(slots=True)
class TradeSignal:
    """Represents a non-repainting trade signal with rationale.

    The model is backward-compatible: all original fields are preserved and
    the new Phase-9 fields (confidence tier, holding time, invalidation level,
    rejection reasons, structure summary) default to safe empty/neutral values
    so existing consumers (PaperTrader, Telegram, WebSocket, /api/signal) keep
    working without modification.
    """

    symbol: str
    timeframe: str
    direction: str
    entry_price: float
    stop_loss: float
    take_profit: float
    risk_reward: float
    confidence: float
    explanation: str
    signal_reason: str = ""
    created_at: Optional[str] = None
    metadata: dict = field(default_factory=dict)
    # --- Phase 9 AI Decision Engine fields (backward-compatible) ---
    confidence_label: str = "LOW"  # HIGH | MEDIUM | LOW
    holding_time: str = ""
    invalidation_level: Optional[float] = None
    rejected_reasons: list = field(default_factory=list)
    structure_summary: str = ""

    def to_dict(self) -> dict:
        """Convert the signal to a dictionary for serialization."""
        data = {
            "symbol": self.symbol,
            "timeframe": self.timeframe,
            "direction": self.direction,
            "entry_price": self.entry_price,
            "stop_loss": self.stop_loss,
            "take_profit": self.take_profit,
            "risk_reward": self.risk_reward,
            "confidence": self.confidence,
            "explanation": self.explanation,
            "signal_reason": self.signal_reason,
            "metadata": self.metadata,
        }
        # Phase 9 additions (additive, non-breaking).
        data["confidence_label"] = self.confidence_label
        data["holding_time"] = self.holding_time
        data["invalidation_level"] = self.invalidation_level
        data["rejected_reasons"] = self.rejected_reasons
        data["structure_summary"] = self.structure_summary
        return data

