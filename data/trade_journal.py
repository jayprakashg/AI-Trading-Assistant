"""SQLite-backed trade journal for recording paper-trading activity."""

from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional


class TradeJournal:
    """Persist trades and performance metrics to a local SQLite database."""

    def __init__(self, db_path: Optional[str] = None) -> None:
        """Initialize the journal with a database file path."""
        self.db_path = Path(db_path or Path(__file__).resolve().parents[1] / "data" / "trades.sqlite")
        self.db_path.parent.mkdir(parents=True, exist_ok=True)

    def initialize(self) -> None:
        """Create the SQLite schema if it does not already exist."""
        with sqlite3.connect(self.db_path) as connection:
            connection.execute(
                """
                CREATE TABLE IF NOT EXISTS trades (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    symbol TEXT NOT NULL,
                    direction TEXT NOT NULL,
                    entry_price REAL NOT NULL,
                    exit_price REAL,
                    quantity REAL NOT NULL,
                    pnl REAL,
                    status TEXT NOT NULL,
                    opened_at TEXT NOT NULL,
                    closed_at TEXT,
                    note TEXT
                )
                """
            )
            connection.commit()

    def record_trade(self, trade: Dict[str, Any]) -> int:
        """Insert a trade into the journal and return its primary key."""
        self.initialize()
        with sqlite3.connect(self.db_path) as connection:
            cursor = connection.execute(
                """
                INSERT INTO trades (
                    symbol, direction, entry_price, exit_price, quantity, pnl, status,
                    opened_at, closed_at, note
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    trade["symbol"],
                    trade["direction"],
                    trade["entry_price"],
                    trade.get("exit_price"),
                    trade.get("quantity", 1.0),
                    trade.get("pnl"),
                    trade.get("status", "open"),
                    trade.get("opened_at"),
                    trade.get("closed_at"),
                    trade.get("note", ""),
                ),
            )
            connection.commit()
            return int(cursor.lastrowid)

    def reset(self) -> None:
        """Clear all stored trades and reset the summary metrics."""
        self.initialize()
        with sqlite3.connect(self.db_path) as connection:
            connection.execute("DELETE FROM trades")
            connection.execute("DELETE FROM sqlite_sequence WHERE name = 'trades'")
            connection.commit()

    def get_trades(self, limit: int = 100) -> List[Dict[str, Any]]:
        """Retrieve the most recent trades from the journal."""
        self.initialize()
        with sqlite3.connect(self.db_path) as connection:
            rows = connection.execute(
                "SELECT id, symbol, direction, entry_price, exit_price, quantity, pnl, status, opened_at, closed_at, note FROM trades ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [
            {
                "id": row[0],
                "symbol": row[1],
                "direction": row[2],
                "entry_price": row[3],
                "exit_price": row[4],
                "quantity": row[5],
                "pnl": row[6],
                "status": row[7],
                "opened_at": row[8],
                "closed_at": row[9],
                "note": row[10],
            }
            for row in rows
        ]

    def get_summary(self) -> Dict[str, Any]:
        """Return aggregate performance metrics derived from the journal."""
        self.initialize()
        with sqlite3.connect(self.db_path) as connection:
            row = connection.execute(
                """
                SELECT
                    COUNT(*) AS total_trades,
                    COALESCE(SUM(pnl), 0) AS total_pnl,
                    COALESCE(AVG(pnl), 0) AS average_pnl,
                    COALESCE(MAX(pnl), 0) AS best_trade,
                    COALESCE(MIN(pnl), 0) AS worst_trade
                FROM trades
                WHERE status = 'closed'
                """
            ).fetchone()
        return {
            "total_trades": int(row[0] or 0),
            "total_pnl": float(row[1] or 0.0),
            "average_pnl": float(row[2] or 0.0),
            "best_trade": float(row[3] or 0.0),
            "worst_trade": float(row[4] or 0.0),
        }
