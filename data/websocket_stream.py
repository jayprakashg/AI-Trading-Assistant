"""Live Binance WebSocket stream helpers for real-time market data."""

from __future__ import annotations

import json
import re
import time
from threading import Thread
from typing import Callable, Optional


class BinanceWebSocketStream:
    """Connect to Binance kline WebSockets and stream candle updates."""

    def __init__(self, symbol: str, timeframe: str = "1h", callback: Optional[Callable[[dict], None]] = None) -> None:
        """Initialize the stream with the target symbol and timeframe."""
        symbol_clean = (symbol or "").strip().upper()
        timeframe_clean = (timeframe or "").strip().lower()
        if not re.fullmatch(r"[A-Za-z0-9._-]+", symbol_clean) or not re.fullmatch(r"[A-Za-z0-9]+", timeframe_clean):
            self.symbol = "btcusdt"
            self.timeframe = "1h"
        else:
            self.symbol = symbol_clean.lower()
            self.timeframe = timeframe_clean
        self.callback = callback
        self.url = f"wss://stream.binance.com:9443/ws/{self.symbol}@kline_{self.timeframe}"
        self._thread: Optional[Thread] = None

    def stream_for(self, duration_seconds: int = 15, use_demo_fallback: bool = True) -> list[dict]:
        """Stream data for a fixed duration, falling back to simulated candles if WebSocket setup fails."""
        candles: list[dict] = []
        if use_demo_fallback:
            try:
                import websocket  # type: ignore
            except Exception:
                websocket = None

            if websocket is None:
                return self._emit_demo_candles(duration_seconds, candles)

            try:
                self._thread = Thread(target=self._run_websocket, args=(duration_seconds,), daemon=True)
                self._thread.start()
                self._thread.join(timeout=duration_seconds + 2)
            except Exception:
                return self._emit_demo_candles(duration_seconds, candles)
            return candles

        return self._emit_demo_candles(duration_seconds, candles)

    def _run_websocket(self, duration_seconds: int) -> None:
        """Run the Binance WebSocket in a thread and forward updates to the callback."""
        try:
            import websocket  # type: ignore
        except Exception:
            return

        def on_message(ws, message: str) -> None:
            try:
                payload = json.loads(message)
            except json.JSONDecodeError:
                return
            kline = payload.get("k")
            if kline and self.callback is not None:
                self.callback(kline)

        def on_error(ws, error: Exception) -> None:
            if self.callback is not None:
                self.callback({"error": str(error)})

        ws = websocket.WebSocketApp(self.url, on_message=on_message, on_error=on_error)
        ws.run_forever(ping_interval=30, ping_timeout=10)

    def _emit_demo_candles(self, duration_seconds: int, candles: list[dict]) -> list[dict]:
        """Generate a deterministic set of synthetic candles when live streaming is unavailable."""
        for index in range(max(1, duration_seconds // 2)):
            candle = {
                "t": int(time.time() * 1000) + index * 60000,
                "o": 100.0 + index,
                "h": 101.0 + index,
                "l": 99.0 + index,
                "c": 100.5 + index,
                "v": 1200 + index * 10,
            }
            candles.append(candle)
            if self.callback is not None:
                self.callback(candle)
            time.sleep(0.1)
        return candles
