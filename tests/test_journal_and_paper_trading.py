"""Tests for the SQLite trade journal and paper trading flow."""

import os
import sqlite3
import tempfile

from data.trade_journal import TradeJournal
from strategy.paper_trading import PaperTrader
from signals.signal_models import TradeSignal


def test_trade_journal_persists_entries(tmp_path) -> None:
    """The journal should create a database and store a trade record."""
    db_path = tmp_path / "trades.sqlite"
    journal = TradeJournal(str(db_path))
    journal.initialize()
    journal.record_trade(
        {
            "symbol": "BTCUSDT",
            "direction": "long",
            "entry_price": 100.0,
            "exit_price": 110.0,
            "quantity": 0.5,
            "pnl": 5.0,
            "status": "closed",
            "opened_at": "2026-01-01T00:00:00",
            "closed_at": "2026-01-01T01:00:00",
            "note": "test trade",
        }
    )
    summary = journal.get_summary()
    assert summary["total_trades"] == 1
    assert summary["total_pnl"] == 5.0


def test_trade_journal_reset_clears_all_entries(tmp_path) -> None:
    """Resetting the journal should clear stored trades and zero the summary metrics."""
    journal = TradeJournal(str(tmp_path / "trades.sqlite"))
    journal.record_trade(
        {
            "symbol": "BTCUSDT",
            "direction": "long",
            "entry_price": 100.0,
            "exit_price": 110.0,
            "quantity": 0.5,
            "pnl": 5.0,
            "status": "closed",
            "opened_at": "2026-01-01T00:00:00",
            "closed_at": "2026-01-01T01:00:00",
            "note": "test trade",
        }
    )

    journal.reset()

    assert journal.get_trades(limit=10) == []
    assert journal.get_summary() == {
        "total_trades": 0,
        "total_pnl": 0.0,
        "average_pnl": 0.0,
        "best_trade": 0.0,
        "worst_trade": 0.0,
    }


def test_paper_trader_handles_signal_and_closes_position(tmp_path) -> None:
    """The paper trader should open and close a position from signals."""
    journal = TradeJournal(str(tmp_path / "trades.sqlite"))
    trader = PaperTrader(journal=journal)
    trader.initialize()
    signal = TradeSignal(
        symbol="BTCUSDT",
        timeframe="1h",
        direction="long",
        entry_price=100.0,
        stop_loss=95.0,
        take_profit=110.0,
        risk_reward=2.0,
        confidence=0.8,
        explanation="test",
    )
    trader.on_signal(signal, current_price=100.0)
    assert trader.open_positions["BTCUSDT"]["direction"] == "long"
    trader.on_signal(
        TradeSignal(
            symbol="BTCUSDT",
            timeframe="1h",
            direction="short",
            entry_price=100.0,
            stop_loss=105.0,
            take_profit=90.0,
            risk_reward=2.0,
            confidence=0.8,
            explanation="close",
        ),
        current_price=100.0,
    )
    assert trader.open_positions == {}
