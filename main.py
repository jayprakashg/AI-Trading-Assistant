"""Entry point for the AI Trading Assistant."""

from __future__ import annotations

import argparse
import sys
from typing import Optional

import pandas as pd

from ai.explainer import AIExplanationEngine
from config.settings import TradingConfig
from data.market_data import MarketDataProvider
from data.trade_journal import TradeJournal
from data.websocket_stream import BinanceWebSocketStream
from dashboard.performance_dashboard import PerformanceDashboard
from logs.logger import TradingLogger
from signals.signal_models import TradeSignal
from strategy.paper_trading import PaperTrader
from strategy.trading_strategy import TradingStrategy
from telegram.telegram_client import TelegramAlertClient


class TradingAssistant:
    """High-level orchestrator for market data, signals, alerts, paper trading, and reporting."""

    def __init__(self, config: Optional[TradingConfig] = None) -> None:
        """Initialize the assistant with configuration and supporting services."""
        self.config = config or TradingConfig()
        self.config.ensure_directories()
        self.logger = TradingLogger(log_file=self.config.log_file, level=self.config.log_level)
        self.data_provider = MarketDataProvider(exchange_name=self.config.exchange, use_demo_data=self.config.use_demo_data)
        self.strategy = TradingStrategy()
        self.explainer = AIExplanationEngine()
        self.telegram_client = TelegramAlertClient(self.config.telegram_token, self.config.telegram_chat_id)
        self.journal = TradeJournal()
        self.paper_trader = PaperTrader(journal=self.journal)
        self.dashboard = PerformanceDashboard(self.journal)
        self._history: list[dict] = []

    def run(self, symbol: str, timeframe: str = "1h", mode: str = "paper", duration_seconds: int = 10) -> Optional[TradeSignal]:
        """Run the assistant in demo, paper-trading, or live-streaming mode."""
        self.logger.info(f"Analyzing {symbol} on {timeframe} in {mode} mode")
        historical_data = self.data_provider.fetch_ohlcv(symbol=symbol, timeframe=timeframe, limit=120)
        self._history = historical_data.reset_index().to_dict("records")
        self._history = [
            {
                "open": float(item["open"]),
                "high": float(item["high"]),
                "low": float(item["low"]),
                "close": float(item["close"]),
                "volume": float(item["volume"]),
            }
            for item in self._history
        ]

        def on_kline(kline: dict) -> None:
            self._history.append(
                {
                    "open": float(kline.get("o", 0.0)),
                    "high": float(kline.get("h", 0.0)),
                    "low": float(kline.get("l", 0.0)),
                    "close": float(kline.get("c", 0.0)),
                    "volume": float(kline.get("v", 0.0)),
                }
            )
            frame = pd.DataFrame(self._history)
            signal = self.strategy.generate_signal(frame, symbol, timeframe)
            if signal is None:
                return
            self.logger.info(self.explainer.explain(signal))
            if self.config.telegram_enabled:
                self.telegram_client.send_message(self.explainer.explain(signal))
            self.paper_trader.on_signal(signal, current_price=signal.entry_price)
            self.paper_trader.on_tick(signal.entry_price)

        if mode in {"paper", "live"}:
            stream = BinanceWebSocketStream(symbol=symbol, timeframe=timeframe, callback=on_kline)
            stream.stream_for(duration_seconds=duration_seconds, use_demo_fallback=self.config.use_demo_data)
        else:
            frame = pd.DataFrame(self._history)
            signal = self.strategy.generate_signal(frame, symbol, timeframe)
            if signal is None:
                self.logger.info(f"No signal generated for {symbol}.")
                return None
            self.logger.info(self.explainer.explain(signal))
            self.paper_trader.on_signal(signal, current_price=signal.entry_price)

        report_path = self.config.project_root / "reports" / "performance_dashboard.html"
        self.dashboard.render(report_path)
        self.logger.info(f"Performance dashboard written to {report_path}")
        return None


def parse_args() -> argparse.Namespace:
    """Parse command line arguments for the assistant."""
    parser = argparse.ArgumentParser(description="Run the AI Trading Assistant")
    parser.add_argument("--symbol", default="BTCUSDT", help="Ticker to analyze")
    parser.add_argument("--timeframe", default="1h", help="Timeframe to analyze")
    parser.add_argument("--mode", choices=["demo", "paper", "live"], default="paper", help="Execution mode")
    parser.add_argument("--duration", type=int, default=10, help="Seconds to stream live data when using paper/live")
    parser.add_argument("--version", action="version", version="AI Trading Assistant v1.0.0")
    return parser.parse_args()


def main() -> None:
    """Entry point with graceful error handling for production runs."""
    args = parse_args()
    assistant: Optional[TradingAssistant] = None
    try:
        assistant = TradingAssistant()
        assistant.run(args.symbol, args.timeframe, mode=args.mode, duration_seconds=args.duration)
    except KeyboardInterrupt:
        raise SystemExit(130) from None
    except Exception as exc:  # pragma: no cover - defensive runtime guard
        if assistant is not None:
            assistant.logger.exception("Assistant execution failed")
        else:
            print(f"Assistant execution failed: {exc}", file=sys.stderr)
        raise SystemExit(1) from exc


if __name__ == "__main__":
    main()
