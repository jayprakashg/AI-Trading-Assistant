"""Telegram client for sending structured alerts about new trade signals."""

from __future__ import annotations

from typing import Optional

import requests


class TelegramAlertClient:
    """Send alerts to a Telegram chat when a signal is generated."""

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
