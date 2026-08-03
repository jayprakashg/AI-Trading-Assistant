"""Base strategy classes and reusable logic for signal generation."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import List

import pandas as pd

from signals.signal_models import TradeSignal


class BaseStrategy(ABC):
    """Abstract base class for all trading strategies."""

    def __init__(self, name: str) -> None:
        """Store the strategy name and initialize common state."""
        self.name = name
        self.signals: List[TradeSignal] = []

    @abstractmethod
    def generate_signal(self, data: pd.DataFrame, symbol: str, timeframe: str) -> TradeSignal | None:
        """Create a trade signal from historical market data."""

    def run(self, data: pd.DataFrame, symbol: str, timeframe: str) -> TradeSignal | None:
        """Entrypoint for strategy execution."""
        signal = self.generate_signal(data, symbol, timeframe)
        if signal is not None:
            self.signals.append(signal)
        return signal
