"""Simple backtesting harness for evaluating the trading strategy over historical data."""

from __future__ import annotations

from typing import List, Optional

import pandas as pd

from signals.signal_models import TradeSignal
from strategy.trading_strategy import TradingStrategy


class BacktestEngine:
    """Run a simple walk-forward style backtest over historical OHLCV data."""

    def __init__(self) -> None:
        """Initialize the engine with the concrete strategy."""
        self.strategy = TradingStrategy()

    def run(self, data: pd.DataFrame, symbol: str = "BTCUSDT", timeframe: str = "1h") -> List[TradeSignal]:
        """Generate a signal for each completed bar and collect the results."""
        signals: List[TradeSignal] = []
        for idx in range(100, len(data)):
            chunk = data.iloc[:idx]
            signal = self.strategy.generate_signal(chunk, symbol, timeframe)
            if signal is not None:
                signals.append(signal)
        return signals
