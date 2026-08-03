import pytest

from config.settings import TradingConfig
from telegram.telegram_client import TelegramAlertClient


def test_trading_config_falls_back_on_invalid_numeric_env(monkeypatch):
    monkeypatch.setenv("RISK_PER_TRADE", "not-a-number")
    config = TradingConfig()
    assert config.risk_per_trade == 0.01


def test_telegram_client_returns_false_when_request_fails(monkeypatch):
    class FailedResponse:
        ok = False

    def raise_error(*args, **kwargs):
        raise RuntimeError("network unavailable")

    monkeypatch.setattr("telegram.telegram_client.requests.post", raise_error)
    client = TelegramAlertClient(bot_token="token", chat_id="123")

    assert client.send_message("hello") is False
