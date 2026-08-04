"""Application configuration and constants for the trading assistant."""

from __future__ import annotations

import os
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import List

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")


def _get_bool_env(name: str, default: bool = False) -> bool:
    """Parse a boolean environment value without raising errors."""
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _get_int_env(name: str, default: int) -> int:
    """Parse an integer environment value without raising errors."""
    value = os.getenv(name)
    if value is None:
        return default
    try:
        return int(value.strip())
    except (TypeError, ValueError):
        return default


def _get_float_env(name: str, default: float) -> float:
    """Parse a float environment value without raising errors."""
    value = os.getenv(name)
    if value is None:
        return default
    try:
        return float(value.strip())
    except (TypeError, ValueError):
        return default


def _sanitize_optional_text(value: str | None, pattern: str | None = None) -> str | None:
    """Trim and validate optional string values from environment variables."""
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if pattern is not None and not re.fullmatch(pattern, cleaned):
        return None
    return cleaned


@dataclass(slots=True)
class TradingConfig:
    """Central configuration for the trading assistant."""

    project_root: Path = field(default_factory=lambda: Path(__file__).resolve().parents[1])
    symbols: List[str] = field(default_factory=lambda: ["BTCUSDT", "ETHUSDT", "XRPUSDT", "XAUUSD"])
    timeframes: List[str] = field(default_factory=lambda: ["15m", "1h", "4h", "1d"])
    exchange: str = os.getenv("BINANCE_EXCHANGE", "binance").strip() or "binance"
    rate_limit: int = _get_int_env("BINANCE_RATE_LIMIT", 1000)
    log_level: str = os.getenv("LOG_LEVEL", "INFO").strip().upper() or "INFO"
    log_file: Path = field(default_factory=lambda: Path(__file__).resolve().parents[1] / "logs" / "trading.log")
    telegram_enabled: bool = _get_bool_env("TELEGRAM_ENABLED", False)
    telegram_chat_id: str | None = _sanitize_optional_text(os.getenv("TELEGRAM_CHAT_ID"), r"[-0-9]+")
    telegram_token: str | None = _sanitize_optional_text(os.getenv("TELEGRAM_TOKEN"), r"[A-Za-z0-9:_-]+")
    use_demo_data: bool = _get_bool_env("USE_DEMO_DATA", False)
    risk_per_trade: float = _get_float_env("RISK_PER_TRADE", 0.01)
    max_position_size: float = 0.05
    min_confidence: float = 0.75

    @property
    def data_source(self) -> str:
        """Return the active data source: 'LIVE' when using real exchange data, else 'DEMO'."""
        return "DEMO" if self.use_demo_data else "LIVE"

    def ensure_directories(self) -> None:
        """Create required directories if they do not exist."""
        for directory in [self.project_root / "logs", self.project_root / "data", self.project_root / "reports", self.project_root / "tests"]:
            directory.mkdir(parents=True, exist_ok=True)
