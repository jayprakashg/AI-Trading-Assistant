"""Market data loading and preprocessing utilities."""

from __future__ import annotations

import hashlib
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
from typing import Optional

import ccxt
import numpy as np
import pandas as pd

NETWORK_TIMEOUT_MS = 5000

# Persistent executor so that a timed-out network thread does not block the
# request via shutdown(wait=True). The executor is shared across calls and
# cleaned up lazily at interpreter exit.
_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="market-data")


class MarketDataProvider:
    """Fetches OHLCV data from an exchange in a non-repainting manner.

    By default the provider connects to the real exchange (LIVE mode). Demo
    data is only used when ``use_demo_data=True`` is explicitly enabled. Symbols
    that are not actually listed on the live exchange (e.g. XAUUSD on Binance)
    fall back to deterministic demo data so every configured symbol remains
    available. When in LIVE mode and a supported symbol's exchange is
    unreachable, an error is raised rather than silently returning synthetic
    candles.
    """

    def __init__(
        self,
        exchange_name: str = "binance",
        timeout: int = NETWORK_TIMEOUT_MS,
        use_demo_data: bool = False,
    ) -> None:
        """Create a provider without opening network connections at import time."""
        self._exchange_name = exchange_name
        self._timeout = timeout
        self._exchange: ccxt.Exchange | None = None
        self._markets: dict | None = None
        self.use_demo_data = use_demo_data

    @property
    def data_source(self) -> str:
        """Return the active data source: 'LIVE' or 'DEMO'."""
        return "DEMO" if self.use_demo_data else "LIVE"

    @property
    def exchange(self) -> ccxt.Exchange:
        """Lazily instantiate the exchange client on first use."""
        if self._exchange is None:
            exchange_class = getattr(ccxt, self._exchange_name)
            self._exchange = exchange_class(
                {
                    "rateLimit": 1000,
                    "timeout": self._timeout,
                    "enableRateLimit": True,
                }
            )
        return self._exchange

    def _is_market_supported(self, symbol: str) -> bool:
        """Return True if the requested symbol is listed on the live exchange.

        Some configured symbols (e.g. XAUUSD on Binance) are not real trading
        pairs. Detecting this up front lets us gracefully fall back to demo
        data instead of failing the whole request with an unhandled exchange
        error (which surfaced as HTTP 500 for XAUUSD). The market list is cached
        so the network lookup happens at most once.
        """
        try:
            if self._markets is None:
                self._markets = self.exchange.load_markets()
            return symbol in self._markets
        except Exception:
            # If we cannot determine support (e.g. offline), assume the symbol
            # is supported and let the actual fetch surface any real error.
            return True

    def fetch_ohlcv(self, symbol: str, timeframe: str = "1h", limit: int = 200) -> pd.DataFrame:
        """Fetch historical OHLCV data and return a pandas DataFrame.

        In LIVE mode (``use_demo_data=False``) real exchange data is fetched.
        Symbols that are not listed on the live exchange (e.g. XAUUSD on
        Binance) fall back to deterministic demo data so all configured symbols
        remain available. If the exchange is unreachable for a supported symbol,
        an exception is raised so the caller can surface a clear error.
        """
        if self.use_demo_data or not self._is_market_supported(symbol):
            return self._build_demo_ohlcv(symbol=symbol, timeframe=timeframe, limit=limit)

        raw = self._fetch_ohlcv_with_timeout(symbol=symbol, timeframe=timeframe, limit=limit)
        df = pd.DataFrame(raw, columns=["timestamp", "open", "high", "low", "close", "volume"])
        df["timestamp"] = pd.to_datetime(df["timestamp"], unit="ms")
        df = df.set_index("timestamp")
        df = df.astype(float)
        if df.empty:
            raise RuntimeError(f"No market data returned for {symbol} on {timeframe}.")
        return df

    def _fetch_ohlcv_with_timeout(self, symbol: str, timeframe: str, limit: int) -> list:
        """Run the ccxt request in a worker thread with a hard timeout."""
        timeout_seconds = self._timeout / 1000
        future = _executor.submit(
            self.exchange.fetch_ohlcv,
            symbol=symbol,
            timeframe=timeframe,
            limit=limit,
        )
        try:
            return future.result(timeout=timeout_seconds)
        except FuturesTimeoutError as exc:
            raise TimeoutError(
                f"Binance request timed out after {self._timeout}ms"
            ) from exc

    def _build_demo_ohlcv(self, symbol: str, timeframe: str, limit: int) -> pd.DataFrame:
        """Create a deterministic synthetic OHLCV series for offline/demo execution.

        The data is generated deterministically per (symbol, timeframe) so that
        higher timeframes (1d, 4h) show a clear primary trend while lower timeframes
        (1h, 15m) contain aligned pullbacks. This gives the signal engine realistic
        multi-timeframe confluence to evaluate.
        """
        base_price = {"BTCUSDT": 60000.0, "ETHUSDT": 3200.0, "XRPUSDT": 0.65, "XAUUSD": 2400.0}.get(symbol, 100.0)
        freq = {"1m": "min", "5m": "5min", "15m": "15min", "1h": "h", "4h": "4h", "1d": "D"}.get(timeframe, "h")
        timestamps = pd.date_range(end=pd.Timestamp.utcnow(), periods=limit, freq=freq)

        # Deterministic per symbol+timeframe seed so data is stable across calls.
        seed = int(hashlib.md5(f"{symbol}:{timeframe}".encode()).hexdigest()[:8], 16)
        rng = np.random.default_rng(seed)

        # Higher timeframes carry a stronger, clearer trend.
        trend_strength = {"1d": 0.18, "4h": 0.12, "1h": 0.08, "15m": 0.05}.get(timeframe, 0.06)
        direction = 1 if rng.random() > 0.35 else -1

        t = np.arange(limit)
        # A gentle mean-reverting trend plus a directional drift.
        cycle = np.sin(t / 6.0) * 2.0
        drift = direction * trend_strength * t
        noise = rng.normal(0, 0.4, limit)
        close = base_price + drift + cycle + noise

        # Volume that rises with the trend and expands on strength.
        volume = 800 + np.abs(noise) * 40 + t * 6

        open_series = close - 0.4
        high = np.maximum(open_series, close) + 0.6
        low = np.minimum(open_series, close) - 0.6
        data = pd.DataFrame(
            {
                "open": open_series,
                "high": high,
                "low": low,
                "close": close,
                "volume": volume,
            },
            index=timestamps,
        )
        return data

    def save_to_csv(self, df: pd.DataFrame, path: str) -> None:
        """Persist a DataFrame to disk for offline analysis."""
        df.to_csv(path)

    def load_from_csv(self, path: str) -> pd.DataFrame:
        """Load a CSV file as a DataFrame."""
        return pd.read_csv(path, index_col=0, parse_dates=True)
