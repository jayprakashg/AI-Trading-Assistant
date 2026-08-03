"""Concrete trading strategy that wires the engine to the abstract base strategy."""

from __future__ import annotations

from typing import Dict, Optional

import pandas as pd

from signals.signal_engine import SignalEngine
from signals.signal_models import TradeSignal
from strategy.base_strategy import BaseStrategy


class TradingStrategy(BaseStrategy):
    """A concrete strategy that generates trade signals using the signal engine."""

    def __init__(self, name: str = "market_structure_momentum") -> None:
        """Initialize the strategy with its signal engine."""
        super().__init__(name)
        self.signal_engine = SignalEngine()

    def generate_signal(self, data: pd.DataFrame, symbol: str, timeframe: str) -> Optional[TradeSignal]:
        """Create a trade signal using the signal engine for the provided dataset."""
        return self.signal_engine.generate_signal(data, symbol, timeframe)

    def generate_signal_with_multiframe(self, data: pd.DataFrame, symbol: str, timeframe: str, data_by_tf: Optional[Dict[str, pd.DataFrame]] = None) -> Optional[TradeSignal]:
        """Create a trade signal while also considering higher timeframe context."""
        return self.signal_engine.generate_signal(data, symbol, timeframe, data_by_tf=data_by_tf)
