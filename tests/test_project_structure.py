"""Smoke tests for the project skeleton."""

from config.settings import TradingConfig
from data.market_data import MarketDataProvider
from signals.signal_models import TradeSignal
from strategy.base_strategy import BaseStrategy


def test_config_defaults() -> None:
    """Ensure the default config exposes the expected symbols."""
    config = TradingConfig()
    assert "BTCUSDT" in config.symbols
    assert "XAUUSD" in config.symbols


def test_signal_model_serialization() -> None:
    """Ensure a trade signal can be converted to a dictionary."""
    signal = TradeSignal(
        symbol="BTCUSDT",
        timeframe="1h",
        direction="long",
        entry_price=100.0,
        stop_loss=95.0,
        take_profit=110.0,
        risk_reward=2.0,
        confidence=0.72,
        explanation="Trend aligned with higher timeframe structure.",
    )
    data = signal.to_dict()
    assert data["direction"] == "long"
    assert data["confidence"] == 0.72


def test_market_data_provider_initialization() -> None:
    """Ensure the market data provider initializes without errors."""
    provider = MarketDataProvider(exchange_name="binance")
    assert provider.exchange is not None
