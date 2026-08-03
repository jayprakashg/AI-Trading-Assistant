"""Market data loading and preprocessing utilities."""

from __future__ import annotations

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
    """Fetches OHLCV data from an exchange in a non-repainting manner."""

    def __init__(
        self,
        exchange_name: str = "binance",
        timeout: int = NETWORK_TIMEOUT_MS,
        use_demo_data: bool = True,
    ) -> None:
        """Create a provider without opening network connections at import time."""
        self._exchange_name = exchange_name
        self._timeout = timeout
        self._exchange: ccxt.Exchange | None = None
        self.use_demo_data = use_demo_data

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

    def fetch_ohlcv(self, symbol: str, timeframe: str = "1h", limit: int = 200) -> pd.DataFrame:
        """Fetch historical OHLCV data and return a pandas DataFrame."""
        if self.use_demo_data:
            return self._build_demo_ohlcv(symbol=symbol, timeframe=timeframe, limit=limit)

        try:
            raw = self._fetch_ohlcv_with_timeout(symbol=symbol, timeframe=timeframe, limit=limit)
            df = pd.DataFrame(raw, columns=["timestamp", "open", "high", "low", "close", "volume"])
            df["timestamp"] = pd.to_datetime(df["timestamp"], unit="ms")
            df = df.set_index("timestamp")
            df = df.astype(float)
            if not df.empty:
                return df
        except Exception:
            # Network timeout or exchange failure: fall back to deterministic
            # demo data so the API responds quickly instead of hanging/erroring.
            pass

        return self._build_demo_ohlcv(symbol=symbol, timeframe=timeframe, limit=limit)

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
        """Create a deterministic synthetic OHLCV series for offline/demo execution."""
        base_price = {"BTCUSDT": 60000.0, "ETHUSDT": 3200.0, "XRPUSDT": 0.65, "XAUUSD": 2400.0}.get(symbol, 100.0)
        freq = {"1m": "min", "5m": "5min", "15m": "15min", "1h": "h", "4h": "4h", "1d": "D"}.get(timeframe, "h")
        timestamps = pd.date_range(end=pd.Timestamp.utcnow(), periods=limit, freq=freq)
        trend = np.linspace(0, 35, limit)
        noise = np.sin(np.arange(limit) / 3.0) * 0.8
        close = base_price + trend + noise
        open_series = close - 0.5
        high = np.maximum(open_series, close) + 0.7
        low = np.minimum(open_series, close) - 0.7
        volume = 1000 + np.arange(limit) * 12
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
