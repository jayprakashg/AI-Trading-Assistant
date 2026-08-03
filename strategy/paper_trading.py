"""Paper-trading engine that simulates order execution and records results in the journal."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Dict, Optional

from data.trade_journal import TradeJournal
from signals.signal_models import TradeSignal


class PaperTrader:
    """Execute simulated trades and persist them to the SQLite journal."""

    def __init__(self, journal: Optional[TradeJournal] = None, balance: float = 10000.0) -> None:
        """Initialize the paper trader with a journal and account balance."""
        self.journal = journal or TradeJournal()
        self.balance = balance
        self.open_positions: Dict[str, Dict[str, object]] = {}
        self.initialize()

    def initialize(self) -> None:
        """Create the journal schema and clear any stale state."""
        self.journal.initialize()

    def on_signal(self, signal: TradeSignal, current_price: float) -> Optional[Dict[str, object]]:
        """Handle a new signal by opening or closing a simulated position."""
        if signal.symbol in self.open_positions:
            return self._close_position(signal.symbol, current_price, signal.direction)

        position = {
            "symbol": signal.symbol,
            "direction": signal.direction,
            "entry_price": float(signal.entry_price),
            "stop_loss": float(signal.stop_loss),
            "take_profit": float(signal.take_profit),
            "quantity": 1.0,
            "opened_at": datetime.now(timezone.utc).isoformat(),
            "note": signal.explanation,
        }
        self.open_positions[signal.symbol] = position
        return position

    def on_tick(self, current_price: float) -> None:
        """Update open positions and close them if stop-loss or take-profit is hit."""
        for symbol, position in list(self.open_positions.items()):
            direction = str(position["direction"])
            entry_price = float(position["entry_price"])
            if direction == "long":
                if current_price >= float(position["take_profit"]):
                    self._close_position(symbol, current_price, "take_profit")
                elif current_price <= float(position["stop_loss"]):
                    self._close_position(symbol, current_price, "stop_loss")
            elif direction == "short":
                if current_price <= float(position["take_profit"]):
                    self._close_position(symbol, current_price, "take_profit")
                elif current_price >= float(position["stop_loss"]):
                    self._close_position(symbol, current_price, "stop_loss")

    def _close_position(self, symbol: str, current_price: float, reason: str) -> Optional[Dict[str, object]]:
        """Close an open position and record it in the journal."""
        position = self.open_positions.pop(symbol, None)
        if position is None:
            return None

        direction = str(position["direction"])
        entry_price = float(position["entry_price"])
        quantity = float(position["quantity"])
        if direction == "long":
            pnl = (current_price - entry_price) * quantity
        else:
            pnl = (entry_price - current_price) * quantity

        trade = {
            "symbol": symbol,
            "direction": direction,
            "entry_price": entry_price,
            "exit_price": current_price,
            "quantity": quantity,
            "pnl": pnl,
            "status": "closed",
            "opened_at": str(position["opened_at"]),
            "closed_at": datetime.now(timezone.utc).isoformat(),
            "note": f"closed via {reason}",
        }
        self.journal.record_trade(trade)
        return trade
