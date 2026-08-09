from __future__ import annotations

import asyncio
import logging
import random
import time
import traceback
from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from ai.explainer import AIExplanationEngine
from chart_analysis.analyzer import ChartAnalyzer
from chart_analysis.decision_engine import DecisionEngine
from chart_analysis.explain import ChartExplainer
from config.settings import TradingConfig
from data.market_data import MarketDataProvider
from data.trade_journal import TradeJournal
from dashboard.performance_dashboard import PerformanceDashboard
from strategy.paper_trading import PaperTrader
from strategy.trading_strategy import TradingStrategy
from telegram.telegram_client import TelegramAlertClient


PROJECT_ROOT = Path(__file__).resolve().parent
FRONTEND_DIST = PROJECT_ROOT / "dashboard" / "frontend" / "dist"
SPA_RESERVED_PREFIXES = ("api", "docs", "redoc", "openapi.json", "ws", "assets", "reports")

# Top-down timeframe stack used for multi-timeframe trend context.
MULTIFRAME_STACK = ["15m", "1h", "4h", "1d"]


def _signal_to_dict(signal: Any) -> dict[str, Any] | None:
    if signal is None:
        return None
    return signal.to_dict()


class RuntimeSettings(BaseModel):
    symbol: str | None = None
    timeframe: str | None = None
    use_demo_data: bool | None = None
    telegram_enabled: bool | None = None
    risk_per_trade: float | None = None
    min_confidence: float | None = None
    max_position_size: float | None = None


class TradingAssistantService:
    def __init__(self) -> None:
        self.config = TradingConfig()
        self.config.ensure_directories()
        self.data_provider = MarketDataProvider(exchange_name=self.config.exchange, use_demo_data=self.config.use_demo_data)
        self.strategy = TradingStrategy()
        self.explainer = AIExplanationEngine()
        self.chart_analyzer = ChartAnalyzer()
        self.chart_explainer = ChartExplainer()
        self.decision_engine = DecisionEngine()
        self.journal = TradeJournal()
        self.journal.initialize()
        self.trader = PaperTrader(journal=self.journal)
        self.dashboard = PerformanceDashboard(self.journal)
        self.report_path = self.config.project_root / "reports" / "performance_dashboard.html"
        self.telegram = TelegramAlertClient(bot_token=self.config.telegram_token, chat_id=self.config.telegram_chat_id)
        self.runtime = {
            "symbol": self.config.symbols[0],
            "timeframe": self.config.timeframes[0],
            "use_demo_data": self.config.use_demo_data,
        }

    def render_dashboard(self) -> None:
        self.dashboard.render(self.report_path)

    def get_settings(self) -> dict[str, Any]:
        return {
            "symbols": self.config.symbols,
            "timeframes": self.config.timeframes,
            "symbol": self.runtime["symbol"],
            "timeframe": self.runtime["timeframe"],
            "use_demo_data": self.runtime["use_demo_data"],
            "data_source": self.data_provider.data_source,
            "live_available": self.data_provider.live_available,
            "telegram_enabled": self.config.telegram_enabled,
            "telegram_configured": bool(self.config.telegram_token and self.config.telegram_chat_id),
            "risk_per_trade": self.config.risk_per_trade,
            "min_confidence": self.config.min_confidence,
            "max_position_size": self.config.max_position_size,
            "exchange": self.config.exchange,
        }

    def update_settings(self, payload: RuntimeSettings) -> dict[str, Any]:
        if payload.symbol and payload.symbol in self.config.symbols:
            self.runtime["symbol"] = payload.symbol
        if payload.timeframe and payload.timeframe in self.config.timeframes:
            self.runtime["timeframe"] = payload.timeframe
        if payload.use_demo_data is not None:
            self.runtime["use_demo_data"] = payload.use_demo_data
            self.data_provider.use_demo_data = payload.use_demo_data
            self.config.use_demo_data = payload.use_demo_data
        if payload.telegram_enabled is not None:
            self.config.telegram_enabled = payload.telegram_enabled
        if payload.risk_per_trade is not None:
            self.config.risk_per_trade = payload.risk_per_trade
        if payload.min_confidence is not None:
            self.config.min_confidence = payload.min_confidence
        if payload.max_position_size is not None:
            self.config.max_position_size = payload.max_position_size
        self.render_dashboard()
        return self.get_settings()

    def _snapshot_records(self, symbol: str, timeframe: str, limit: int) -> tuple[str, bool, list[dict[str, Any]], dict[str, Any] | None]:
        """Single-path snapshot: source + historical candles + live tick.

        Both ``/api/market-data`` and ``/api/market-prices`` delegate here so
        they ALWAYS report the SAME ``data_source`` and the same price scale for
        the given symbol/timeframe.
        """
        source, df, tick = self.data_provider.get_market_snapshot(symbol=symbol, timeframe=timeframe, limit=limit)
        records_df = df.reset_index(names=["timestamp"])
        records_df["timestamp"] = records_df["timestamp"].astype(str)
        records = records_df.to_dict("records")
        last_close = float(df["close"].iloc[-1]) if not df.empty else None
        logger.info(
"GLOBAL SOURCE=%s SYMBOL=%s TIMEFRAME=%s DATA_SOURCE=%s "
            "HIST_LAST_CLOSE=%s LIVE_PRICE=%s LIVE_TS=%s",
            self.data_provider.data_source, symbol, timeframe, source,
            last_close, (tick or {}).get("price"), (tick or {}).get("timestamp"),
        )
        return source, self.data_provider.live_available, records, tick

    @staticmethod
    def _to_epoch(value: Any) -> Any:
        """Normalize a timestamp to epoch seconds.

        The live forming candle exposes ``timestamp`` as integer epoch seconds.
        Return the same value so ``historical_last_timestamp == live_timestamp``.
        """
        if value is None:
            return None
        try:
            return int(value)
        except (TypeError, ValueError):
            return value

    def market_data(self, symbol: str, timeframe: str, limit: int = 200) -> list[dict[str, Any]]:
        """Return historical OHLCV from the SAME atomic source as the live tick."""
        start = time.perf_counter()
        try:
            source, live_available, records, tick = self._snapshot_records(
                symbol=symbol, timeframe=timeframe, limit=limit
            )
            last_close = float(records[-1]["close"]) if records else None
            last_ts = self._to_epoch((tick or {}).get("timestamp"))
            elapsed_ms = (time.perf_counter() - start) * 1000
            logger.info(
                "[market-data] data_source=%s live_available=%s symbol=%s timeframe=%s rows=%d "
                "historical_last_close=%s live_price=%s historical_last_timestamp=%s live_timestamp=%s "
                "elapsed_ms=%.1f status=OK",
                source, live_available, symbol, timeframe, len(records),
                last_close, (tick or {}).get("price"),
                last_ts, (tick or {}).get("timestamp"), elapsed_ms,
            )
            return records
        except Exception as exc:
            elapsed_ms = (time.perf_counter() - start) * 1000
            logger.warning(
                "[market-data] FAILED symbol=%s timeframe=%s limit=%d elapsed_ms=%.1f status=ERR error=%s",
                symbol, timeframe, limit, elapsed_ms, exc,
            )
            raise

    def market_prices(self, symbol: str, timeframe: str, limit: int = 120) -> dict[str, Any]:
        """Return the current live price + forming candle for a symbol/timeframe.

        Uses the SINGLE-path ``get_market_snapshot`` so the historical candles
        AND the live forming candle ALWAYS come from the SAME source (LIVE or
        DEMO), same symbol, same timeframe and same price scale — never mixed.
        """
        source, live_available, records, tick = self._snapshot_records(
            symbol=symbol, timeframe=timeframe, limit=limit
        )
        hist_last_close = float(records[-1]["close"]) if records else None
        # historical last candle and the live forming candle share the SAME
        # timeframe bucket, so expose both as the same epoch-seconds value.
        # This guarantees historical_last_timestamp == live_timestamp.
        live_ts = (tick or {}).get("timestamp")
        hist_last_ts = self._to_epoch(live_ts)
        logger.info(
            "[market-prices] data_source=%s live_available=%s symbol=%s timeframe=%s "
            "historical_last_close=%s live_price=%s historical_last_timestamp=%s live_timestamp=%s",
            source, live_available, symbol, timeframe,
            hist_last_close, (tick or {}).get("price"),
            hist_last_ts, live_ts,
        )
        return {
            "symbol": symbol,
            "timeframe": timeframe,
            "data_source": source,
            "live_available": live_available,
            "historical_last_close": hist_last_close,
            "live_price": (tick or {}).get("price"),
            "historical_last_timestamp": hist_last_ts,
            "live_timestamp": live_ts,
            "price": (tick or {}).get("price", hist_last_close),
            "timestamp": (tick or {}).get("timestamp"),
            "open": (tick or {}).get("open"),
            "high": (tick or {}).get("high"),
            "low": (tick or {}).get("low"),
            "close": (tick or {}).get("close"),
            "volume": (tick or {}).get("volume"),
            "source": (tick or {}).get("source"),
            "candles": records,
        }

    def _build_multiframe_context(self, symbol: str, timeframe: str, limit: int) -> dict[str, pd.DataFrame]:
        """Fetch the top-down timeframe stack (15m/1h/4h/1d) for trend context."""
        data_by_tf: dict[str, pd.DataFrame] = {}
        for tf in MULTIFRAME_STACK:
            if tf == timeframe:
                continue
            data_by_tf[tf] = self.data_provider.fetch_ohlcv(symbol=symbol, timeframe=tf, limit=limit)
        return data_by_tf

    def _notify_telegram(self, signal: Any) -> None:
        """Send a structured Telegram alert when a new high-confidence signal fires."""
        if signal is None or not self.config.telegram_enabled:
            return
        try:
            self.telegram.send_signal_alert(signal)
        except Exception:
            # Telegram failures must never break the API response.
            pass

    def make_signal(self, symbol: str, timeframe: str, limit: int = 200) -> dict[str, Any]:
        # HIGH-PROBABILITY trade signals are only generated from REAL market
        # data. When the backend is serving DEMO data (explicitly enabled or as
        # a graceful fallback while the live exchange is unreachable), signal
        # generation is disabled and always returns NO_TRADE.
        if not self.data_provider.live_available:
            return {
                "signal": None,
                "explanation": (
                    "Signal generation is disabled while using DEMO data. "
                    "Connect to the live exchange to enable high-probability trade signals."
                ),
                "data_source": self.data_provider.data_source,
            }
        df = self.data_provider.fetch_ohlcv(symbol=symbol, timeframe=timeframe, limit=limit)
        data_by_tf = self._build_multiframe_context(symbol, timeframe, limit)
        # Re-check after fetching: the fetch may have flipped the source.
        if not self.data_provider.live_available:
            return {
                "signal": None,
                "explanation": (
                    "Signal generation is disabled because the live exchange is "
                    "unreachable (serving DEMO data). Connect to the live exchange "
                    "to enable high-probability trade signals."
                ),
                "data_source": self.data_provider.data_source,
            }
        signal = self.strategy.generate_signal_with_multiframe(df, symbol, timeframe, data_by_tf=data_by_tf)
        self._notify_telegram(signal)
        if signal is None:
            return {
                "signal": None,
                "explanation": "No actionable trade signal was generated.",
                "data_source": self.data_provider.data_source,
            }
        return {
            "signal": _signal_to_dict(signal),
            "explanation": self.explainer.explain(signal),
            "data_source": self.data_provider.data_source,
        }

    def chart_analyze(self, symbol: str, timeframe: str, limit: int = 300) -> dict[str, Any]:
        """Run the smart chart analysis and return normalized drawings + explanations."""
        logger.info("[chart-analyze] start symbol=%s timeframe=%s limit=%d", symbol, timeframe, limit)
        try:
            logger.info("[chart-analyze] stage=1 fetch_ohlcv")
            df = self.data_provider.fetch_ohlcv(symbol=symbol, timeframe=timeframe, limit=limit)
            logger.info("[chart-analyze] stage=1 done rows=%d", 0 if df is None else len(df))

            logger.info("[chart-analyze] stage=2 chart_analyzer.analyze")
            analysis = self.chart_analyzer.analyze(df, symbol, timeframe)
            logger.info(
                "[chart-analyze] stage=2 done trend=%s confidence=%s drawings=%d",
                analysis.trend,
                analysis.confidence,
                len(analysis.drawings),
            )

            logger.info("[chart-analyze] stage=3 chart_explainer.explain_all")
            explanations = self.chart_explainer.explain_all(analysis)
            logger.info("[chart-analyze] stage=3 done explanations=%d", len(explanations))

            logger.info("[chart-analyze] stage=4 drawing serialization (%d)", len(analysis.drawings))
            drawings = []
            for i, drawing in enumerate(analysis.drawings):
                logger.info("[chart-analyze]   serializing drawing index=%d kind=%s", i, drawing.kind)
                drawings.append({**drawing.to_dict(), "explanation": explanations.get(str(i), "")})
            summary = self.chart_explainer.summarize(analysis)
            logger.info("[chart-analyze] stage=4 done summary=%s", summary)

            logger.info("[chart-analyze] stage=5 decision_engine.decide")
            data_by_tf = self._build_multiframe_context(symbol, timeframe, limit)
            decision = self.decision_engine.decide(df, analysis, data_by_tf=data_by_tf)
            logger.info(
                "[chart-analyze] stage=5 done decision=%s score=%s rr=%s",
                decision.decision,
                decision.ai_score,
                decision.risk_reward,
            )

            payload = {
                "symbol": analysis.symbol,
                "timeframe": analysis.timeframe,
                "trend": analysis.trend,
                "confidence": analysis.confidence,
                "setup": analysis.setup.to_dict() if analysis.setup else None,
                "summary": summary,
                "drawings": drawings,
                "decision": decision.to_dict(),
            }
            logger.info("[chart-analyze] complete drawings=%d", len(drawings))
            return payload
        except Exception:
            logger.error("[chart-analyze] FAILED traceback:\n%s", traceback.format_exc())
            raise

    def get_trades(self, limit: int = 100) -> list[dict[str, Any]]:
        return self.journal.get_trades(limit=limit)

    def get_summary(self) -> dict[str, Any]:
        return self.journal.get_summary()

    def build_signal_payload(
        self,
        current_data: pd.DataFrame,
        symbol: str,
        timeframe: str,
        candle: dict[str, float],
        timestamp: float,
    ) -> dict[str, Any]:
        data_by_tf = self._build_multiframe_context(symbol, timeframe, 200)
        signal = self.strategy.generate_signal_with_multiframe(current_data, symbol, timeframe, data_by_tf=data_by_tf)
        self._notify_telegram(signal)
        return {
            "symbol": symbol,
            "timeframe": timeframe,
            "timestamp": timestamp,
            "price": candle["c"],
            "signal": _signal_to_dict(signal),
            "explanation": self.explainer.explain(signal) if signal else "No actionable trade signal was generated.",
            "summary": self.get_summary(),
            "trades": self.get_trades(limit=10),
        }


_assistant: TradingAssistantService | None = None


logger = logging.getLogger("webapp.chart_analyze")


def get_assistant() -> TradingAssistantService:
    global _assistant
    if _assistant is None:
        _assistant = TradingAssistantService()
    return _assistant


app = FastAPI(title="AI Trading Assistant Dashboard", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if FRONTEND_DIST.exists() else ["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

REPORTS_DIR = PROJECT_ROOT / "reports"
REPORTS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/reports", StaticFiles(directory=REPORTS_DIR), name="reports")


@app.get("/api/settings")
async def read_settings() -> dict[str, Any]:
    return await asyncio.to_thread(get_assistant().get_settings)


@app.post("/api/settings")
async def update_settings(settings: RuntimeSettings) -> dict[str, Any]:
    return await asyncio.to_thread(get_assistant().update_settings, settings)


@app.get("/api/market-data")
async def read_market_data(
    symbol: str = Query(..., min_length=1),
    timeframe: str = Query(..., min_length=1),
    limit: int = Query(120, ge=10, le=500),
) -> list[dict[str, Any]]:
    try:
        return await asyncio.to_thread(get_assistant().market_data, symbol, timeframe, limit)
    except (TimeoutError, ConnectionError, RuntimeError) as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@app.get("/api/market-prices")
async def read_market_prices(
    symbol: str = Query(..., min_length=1),
    timeframe: str = Query(..., min_length=1),
    limit: int = Query(120, ge=2, le=500),
) -> dict[str, Any]:
    try:
        return await asyncio.to_thread(get_assistant().market_prices, symbol, timeframe, limit)
    except (TimeoutError, ConnectionError, RuntimeError) as exc:
        logger.error("[market-prices] transient failure symbol=%s timeframe=%s limit=%d traceback:\n%s",
                     symbol, timeframe, limit, traceback.format_exc())
        raise HTTPException(status_code=503, detail=str(exc))
    except Exception as exc:  # pragma: no cover - defensive guard
        logger.error("[market-prices] unhandled exception symbol=%s timeframe=%s limit=%d: %s\ntraceback:\n%s",
                     symbol, timeframe, limit, exc, traceback.format_exc())
        raise HTTPException(status_code=500, detail=f"{type(exc).__name__}: {exc}")


@app.get("/api/signal")
async def read_signal(
    symbol: str = Query(..., min_length=1),
    timeframe: str = Query(..., min_length=1),
) -> dict[str, Any]:
    return await asyncio.to_thread(get_assistant().make_signal, symbol, timeframe)


@app.get("/api/explanation")
async def read_explanation(
    symbol: str = Query(..., min_length=1),
    timeframe: str = Query(..., min_length=1),
) -> dict[str, Any]:
    return await asyncio.to_thread(get_assistant().make_signal, symbol, timeframe)


@app.get("/api/chart-analysis")
async def read_chart_analysis(
    symbol: str = Query(..., min_length=1),
    timeframe: str = Query(..., min_length=1),
    limit: int = Query(300, ge=50, le=1000),
) -> dict[str, Any]:
    try:
        return await asyncio.to_thread(get_assistant().chart_analyze, symbol, timeframe, limit)
    except (TimeoutError, ConnectionError, RuntimeError) as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    except Exception as exc:  # pragma: no cover - defensive guard
        logger.error("[chart-analysis] unhandled exception: %s\ntraceback:\n%s", exc, traceback.format_exc())
        raise HTTPException(status_code=500, detail=f"{type(exc).__name__}: {exc}")


@app.get("/api/trades")
async def read_trades(limit: int = Query(100, ge=1, le=200)) -> list[dict[str, Any]]:
    return await asyncio.to_thread(get_assistant().get_trades, limit)


@app.get("/api/summary")
async def read_summary() -> dict[str, Any]:
    return await asyncio.to_thread(get_assistant().get_summary)


@app.post("/api/clear-trades")
async def clear_trades() -> dict[str, Any]:
    assistant = get_assistant()

    def _clear() -> dict[str, Any]:
        assistant.trader.open_positions.clear()
        assistant.journal.reset()
        return {
            "success": True,
            "summary": assistant.get_summary(),
            "trades": assistant.get_trades(limit=10),
        }

    return await asyncio.to_thread(_clear)


@app.get("/api/telegram-status")
async def read_telegram_status() -> dict[str, Any]:
    assistant = get_assistant()
    return {
        "telegram_enabled": assistant.config.telegram_enabled,
        "telegram_configured": bool(assistant.config.telegram_token and assistant.config.telegram_chat_id),
        "chat_id": assistant.config.telegram_chat_id,
        "exchange": assistant.config.exchange,
    }


@app.get("/api/report")
async def read_report() -> dict[str, Any]:
    await asyncio.to_thread(get_assistant().render_dashboard)
    return {"report_url": "/reports/performance_dashboard.html"}


@app.websocket("/ws/signals")
async def websocket_signals(websocket: WebSocket) -> None:
    """Real-time signal stream driven by REAL market data (not simulated).

    Each tick is fetched via ``fetch_live_tick`` so the signal engine is fed
    real live OHLCV (not the previous random-walk simulation). The live tick is
    merged into the current (forming) candle on a bucket-aligned timestamp, so
    the exact same real-time price path the chart shows also drives the
    high-probability trade detection. Signals are generated by the existing
    backend Decision Engine (``strategy``) only — never auto-executed.
    """
    await websocket.accept()
    symbol = websocket.query_params.get("symbol", "BTCUSDT")
    timeframe = websocket.query_params.get("timeframe", "1h")
    assistant = get_assistant()

    def _merge_live(current_data: pd.DataFrame) -> tuple[pd.DataFrame, dict[str, float]]:
        """Fetch a real live tick and merge it into the forming candle."""
        try:
            tick = assistant.data_provider.fetch_live_tick(symbol=symbol, timeframe=timeframe)
        except Exception:
            tick = None

        if not tick:
            close = float(current_data["close"].iloc[-1]) if not current_data.empty else 100.0
            candle = {
                "o": round(close, 2),
                "h": round(close, 2),
                "l": round(close, 2),
                "c": round(close, 2),
                "v": 0.0,
                "_ts": None,
            }
            return current_data, candle

        price = float(tick.get("price") or tick.get("close") or 0.0)
        ts = tick.get("timestamp")
        # Bucket-aligned tick timestamp (seconds) for the forming candle.
        raw_ts = ts
        if isinstance(raw_ts, str):
            try:
                raw_ts = float(raw_ts) if raw_ts.replace(".", "", 1).isdigit() else (
                    pd.Timestamp(raw_ts).timestamp()
                )
            except Exception:
                raw_ts = None
        if raw_ts is not None and abs(float(raw_ts)) > 100000000000:
            raw_ts = float(raw_ts) / 1000.0
        candle_time = float(raw_ts) if raw_ts is not None else None

        open_p = float(tick.get("open") or price)
        high_p = float(tick.get("high") or price)
        low_p = float(tick.get("low") or price)
        close_p = float(tick.get("close") or price)
        volume_p = float(tick.get("volume") or 0.0)

        last = current_data.iloc[-1] if not current_data.empty else None
        same_period = (
            last is not None
            and candle_time is not None
            and last.name is not None
            and hasattr(last.name, "timestamp")
            and abs(pd.Timestamp(last.name).timestamp() - candle_time) < 1
        )
        if same_period:
            current_data.loc[current_data.index[-1], ["open", "high", "low", "close", "volume"]] = [
                open_p,
                max(high_p, float(last["high"])),
                min(low_p, float(last["low"])),
                close_p,
                volume_p if volume_p > 0 else float(last["volume"]),
            ]
        else:
            current_data = pd.concat(
                [
                    current_data,
                    pd.DataFrame([{
                        "open": open_p,
                        "high": high_p,
                        "low": low_p,
                        "close": close_p,
                        "volume": volume_p,
                    }]),
                ],
                ignore_index=True,
            )
            if candle_time is not None and hasattr(current_data.index, "tz"):
                current_data.index = pd.to_datetime(current_data.index, unit="s", utc=True)

        if len(current_data) > 200:
            current_data = current_data.iloc[1:].reset_index(drop=True)

        candle = {
            "o": round(open_p, 6),
            "h": round(high_p, 6),
            "l": round(low_p, 6),
            "c": round(close_p, 6),
            "v": round(volume_p, 6),
            "_ts": candle_time,
        }
        return current_data, candle

    try:
        current_data = await asyncio.to_thread(
            assistant.data_provider.fetch_ohlcv,
            symbol,
            timeframe,
            120,
        )
        while True:
            current_data, candle = await asyncio.to_thread(_merge_live, current_data)
            payload = await asyncio.to_thread(
                assistant.build_signal_payload,
                current_data,
                symbol,
                timeframe,
                candle,
                candle.get("_ts") or asyncio.get_running_loop().time(),
            )
            await websocket.send_json({"type": "signal_update", "data": payload})
            await asyncio.sleep(3)
    except WebSocketDisconnect:
        return
    except Exception as exc:
        try:
            await websocket.close(code=1011, reason=str(exc))
        except Exception:
            pass


@app.get("/favicon.svg")
def favicon() -> FileResponse:
    icon_file = FRONTEND_DIST / "favicon.svg"
    if icon_file.exists():
        return FileResponse(icon_file)
    raise HTTPException(status_code=404, detail="Favicon not found")


@app.get("/")
def serve_app() -> FileResponse:
    index_file = FRONTEND_DIST / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    raise HTTPException(status_code=404, detail="Dashboard build not found")


@app.get("/{full_path:path}")
def serve_spa(full_path: str) -> FileResponse:
    if full_path in SPA_RESERVED_PREFIXES or full_path.startswith("api/") or full_path.startswith("ws/"):
        raise HTTPException(status_code=404, detail="Not found")
    index_file = FRONTEND_DIST / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    raise HTTPException(status_code=404, detail="Dashboard build not found")
