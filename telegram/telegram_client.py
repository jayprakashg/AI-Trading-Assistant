"""Telegram client for sending structured alerts about new trade signals."""

from __future__ import annotations

from typing import Optional

import requests

from signals.signal_models import TradeSignal


class TelegramAlertClient:
    """Send structured trade-signal alerts to a Telegram chat."""

    def __init__(self, bot_token: Optional[str] = None, chat_id: Optional[str] = None) -> None:
        """Initialize the client with optional credentials."""
        self.bot_token = bot_token.strip() if isinstance(bot_token, str) and bot_token.strip() else None
        self.chat_id = chat_id.strip() if isinstance(chat_id, str) and chat_id.strip() else None

    def send_message(self, message: str) -> bool:
        """Send a text message to the configured Telegram chat."""
        if not self.bot_token or not self.chat_id:
            return False

        cleaned_message = "".join(ch for ch in str(message) if ch.isprintable() and ch not in "\r\n")
        if not cleaned_message.strip():
            return False
        if len(cleaned_message) > 4096:
            cleaned_message = cleaned_message[:4093] + "..."

        url = f"https://api.telegram.org/bot{self.bot_token}/sendMessage"
        payload = {"chat_id": self.chat_id, "text": cleaned_message, "parse_mode": "HTML"}
        try:
            response = requests.post(url, data=payload, timeout=5)
            return bool(response.ok)
        except (requests.RequestException, TimeoutError, ValueError, RuntimeError):
            return False

    def format_signal_alert(self, signal: TradeSignal) -> str:
        """Build a structured HTML alert message for a trade signal."""
        direction = signal.direction.upper()
        emoji = "🟢" if direction == "LONG" else ("🔴" if direction == "SHORT" else "⚪")
        lines = [
            f"<b>{emoji} {direction} SIGNAL</b>",
            f"<b>{signal.symbol}</b> · {signal.timeframe}",
            "",
            f"Entry: <code>{signal.entry_price:.2f}</code>",
            f"Stop Loss: <code>{signal.stop_loss:.2f}</code>",
            f"Take Profit: <code>{signal.take_profit:.2f}</code>",
            f"Risk/Reward: <code>{signal.risk_reward:.2f}</code>",
            f"Confidence: <code>{signal.confidence:.0%}</code>",
        ]
        if signal.signal_reason:
            lines.append("")
            lines.append(f"Reason: {signal.signal_reason}")
        if signal.explanation:
            lines.append("")
            lines.append(f"<i>{signal.explanation}</i>")
        return "\n".join(lines)

    def send_signal_alert(self, signal: TradeSignal) -> bool:
        """Send a structured signal alert to the configured Telegram chat."""
        if signal is None:
            return False
        return self.send_message(self.format_signal_alert(signal))
