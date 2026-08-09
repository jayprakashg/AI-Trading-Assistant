"""Market data loading and preprocessing utilities."""

from __future__ import annotations

import hashlib
import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
from typing import Optional

import ccxt
import numpy as np
import pandas as pd

NETWORK_TIMEOUT_MS = 5000

# How often (seconds) to re-run the real Binance connectivity probe before
# allowing the global source state to change. The source is treated as sticky
# in between probes so it can only flip after a fresh connectivity test.
GLOBAL_RECHECK_INTERVAL_S = 60

# LIVE -> DEMO requires this many CONSECUTIVE fresh connectivity-probe failures.
# A single probe blip (one slow/failed request) must NOT flip the whole exchange
# to DEMO, which caused the DEMO <-> LIVE flapping at the same candle timestamp.
# DEMO -> LIVE still requires only ONE successful probe.
GLOBAL_REQUIRED_FAILS_FOR_DEMO = 2

logger = logging.getLogger("market_data")

# Persistent executor so that a timed-out network thread does not block the
# request via shutdown(wait=True). The executor is shared across calls and
# cleaned up lazily at interpreter exit.
#
# NOTE: MUST have more than one worker. The frontend polls /api/market-prices
# (live forming candle) every ~1s, and EVERY such poll runs a Binance OHLCV +
# ticker fetch through this executor. With max_workers=1 those high-frequency
# live-tick requests serialize on a single thread and STARVE the much larger
# historical request (e.g. BTCUSDT 1h limit=300 via /api/market-data), which can
# exceed the frontend's 20s axios timeout when a slow Binance tick blocks the one
# worker. A small pool lets the historical fetch run concurrently with the live
# ticks so it returns reliably within the frontend timeout.
_executor = ThreadPoolExecutor(max_workers=8, thread_name_prefix="market-data")

# ---------------------------------------------------------------------------
# EXCHANGE-WIDE GLOBAL SOURCE STATE
# ---------------------------------------------------------------------------
# LIVE/DEMO is decided ONCE for the whole exchange (all symbols + timeframes),
# never independently per timeframe. This prevents the mixed-source bug where e.g.
# BTCUSDT 15m serves DEMO (~60000) while BTCUSDT 1h serves LIVE (~65000).
#
#   _GLOBAL_SOURCE      : None (unknown) | "LIVE" | "DEMO"  -- the active source
#   _GLOBAL_PROBED_AT   : monotonic timestamp of last real connectivity probe
#   _GLOBAL_SOURCE_LOCK : protects the globals below
#
# The source only changes after a REAL connectivity probe succeeds/fails. Once
# LIVE is confirmed, all supported symbols/timeframes must use LIVE historical
# data. If a single timeframe's Binance request fails while the exchange is LIVE,
# we RETRY that timeframe from Binance instead of silently falling back to DEMO.
_GLOBAL_SOURCE: Optional[str] = None
_GLOBAL_PROBED_AT: float = 0.0
# Exchange-wide consecutive connectivity-probe failure count. Shared across ALL
# providers and protected by the same lock so the 2-consecutive-failure gate for
# LIVE -> DEMO is truly exchange-level (not per-provider). Reset to 0 on any
# successful probe.
_GLOBAL_FAIL_COUNT: int = 0
_GLOBAL_SOURCE_LOCK = threading.Lock()


class MarketDataProvider:
    """Fetches OHLCV data from an exchange in a non-repainting manner.

    The provider prefers the real exchange (LIVE mode). When the live exchange
    is unreachable (network down / timeout) it gracefully falls back to a
    deterministic demo series so the API never returns 5xx just because the
    exchange is offline. The runtime-active source is always exposed via
    ``data_source`` / ``live_available`` so callers (and the UI) can clearly
    distinguish real market data from demo fallback.

    Consistency guarantee (bug-fix): historical OHLCV and the live forming candle
    are resolved from the SAME exchange-wide source in a single call
    (``get_market_snapshot``). LIVE/DEMO is decided once for the WHOLE exchange
    (all symbols + timeframes), never independently per timeframe. This prevents
    the mixed-source bug where e.g. BTCUSDT 15m serves DEMO (~60000) while
    BTCUSDT 1h serves LIVE (~65000). When Binance is unreachable, ALL symbols and
    timeframes use the DEMO series.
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
        self._markets_failed: bool = False
        self.use_demo_data = use_demo_data
        # Tracks whether the most recent fetch served LIVE exchange data.
        # True = serving LIVE data. False = serving DEMO data.
        self._live_ok: bool | None = None

    @property
    def data_source(self) -> str:
        """Return the ACTIVE data source: 'LIVE' or 'DEMO'.

        This reflects the runtime state, not just the configured flag.
        """
        if self._live_ok:
            return "LIVE"
        return "DEMO"

    @property
    def live_available(self) -> bool:
        """Return True when real exchange data is currently being served."""
        return bool(self._live_ok)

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

    @staticmethod
    def _normalize_market_symbol(symbol: str) -> str:
        """Normalize a configured symbol (e.g. ``BTCUSDT``) to the format used
        as the key in ``load_markets()`` (e.g. ``BTC/USDT``).

        ccxt returns market keys in the ``BASE/QUOTE`` form (e.g. ``BTC/USDT``),
        while this project's configured symbols omit the slash (``BTCUSDT``).
        This helper tries the raw symbol first (some exchanges return keys in
        the same form), then the slash-normalized form, so the support check
        matches real live markets.
        """
        if symbol in (None, ""):
            return ""
        clean = symbol.strip().upper()
        if "/" in clean:
            return clean
        # Insert a slash before the quote currency. Binance quote currencies
        # are typically USDT/USDC/BTC/ETH/BNB/TRY/EUR etc.
        for quote in ("USDT", "USDC", "BTC", "ETH", "BNB", "TRY", "EUR", "BUSD"):
            idx = clean.find(quote)
            if idx > 0:
                return f"{clean[:idx]}/{clean[idx:]}"
        return clean

    def _is_market_supported(self, symbol: str) -> bool:
        """Return True if the requested symbol is listed on the live exchange.

        Some configured symbols (e.g. XAUUSD on Binance) are not real trading
        pairs. The market list is cached so the network lookup happens at most
        once. If the market list cannot be loaded (e.g. offline) we assume the
        symbol is supported and let the actual fetch decide.
        """
        try:
            if self._markets is None and not self._markets_failed:
                try:
                    self._markets = self.exchange.load_markets()
                    self._markets_failed = False
                except Exception:
                    self._markets_failed = True
            if self._markets is None:
                return True
            normalized = self._normalize_market_symbol(symbol)
            return bool(normalized and normalized in self._markets)
        except Exception:
            return True

    def _fetch_ohlcv_live(self, symbol: str, timeframe: str, limit: int) -> pd.DataFrame:
        """Fetch REAL exchange OHLCV and return a bucket-aligned DataFrame.

        Timestamps are re-aligned to the timeframe bucket
        (``floor(ts / span) * span``) so the historical series ends exactly on
        the current forming-candle bucket (matching ``fetch_live_tick``). Raises
        on any failure so the caller can decide to fall back to DEMO.
        """
        ccxt_symbol = self._normalize_market_symbol(symbol) or symbol
        raw = self._fetch_ohlcv_with_timeout(symbol=ccxt_symbol, timeframe=timeframe, limit=limit)
        df = pd.DataFrame(raw, columns=["timestamp", "open", "high", "low", "close", "volume"])
        span = self._timeframe_seconds(timeframe)
        # Bucket-align every timestamp to the timeframe (Unix seconds).
        ts_sec = (df["timestamp"].astype("int64") // 1000).apply(lambda t: (t // span) * span)
        df["timestamp"] = pd.to_datetime(ts_sec, unit="s", utc=True)
        df = df.set_index("timestamp")
        df = df.astype(float)
        if df.empty:
            raise RuntimeError(f"No market data returned for {symbol} on {timeframe}.")
        return df

    def _build_live_tick_from_df(self, df: pd.DataFrame, symbol: str, timeframe: str, price: float) -> dict:
        """Build the live forming candle from the same historical df + ticker price.

        The open/high/low/volume are taken from the LAST candle of ``df`` so
        the live candle continues naturally from the historical series — no
        impossible price jump (e.g. 59968 -> 65000). The live close is the
        exchange ticker price; high/low are expanded to include it.
        """
        last = df.iloc[-1] if not df.empty else None
        if last is None:
            base_open = base_high = base_low = base_vol = price
        else:
            base_open = float(last["open"])
            base_high = float(last["high"])
            base_low = float(last["low"])
            base_vol = float(last["volume"])
        span = self._timeframe_seconds(timeframe)
        now = int(pd.Timestamp.utcnow().timestamp())
        bucket = (now // span) * span
        return {
            "symbol": symbol,
            "timeframe": timeframe,
            "price": round(price, 6),
            "timestamp": bucket,
            "open": round(base_open, 6),
            "high": round(max(base_high, price), 6),
            "low": round(min(base_low, price), 6),
            "close": round(price, 6),
            "volume": round(base_vol, 6),
            "source": "ticker",
        }

    def _fetch_live_price(self, symbol: str) -> tuple[float, int]:
        """Fetch the real live ticker price + timestamp for a symbol.

        Returns ``(price, tick_seconds)`` or raises on failure/timeout.
        """
        ccxt_symbol = self._normalize_market_symbol(symbol) or symbol
        ticker = self._fetch_ticker_with_timeout(ccxt_symbol)
        tick_ms = int(ticker.get("timestamp") or 0)
        price = float(ticker.get("last") or ticker.get("close") or 0.0)
        if price <= 0 or tick_ms <= 0:
            raise RuntimeError(f"Invalid live ticker for {symbol}: price={price} ts={tick_ms}")
        return price, tick_ms // 1000

    def _probe_binance_connectivity(self) -> bool:
        """Run a REAL connectivity test against the exchange.

        A lightweight but real request (fetching the BTC/USDT ticker) is used so
        the result reflects true network reachability, not a cached flag. Returns
        True when the exchange is reachable, False otherwise.

        A longer, dedicated timeout is used for the probe than for regular data
        fetches so a slow-but-reachable Binance is not misclassified as DEMO.
        """
        try:
            # Use the normalized ccxt symbol form for the probe.
            ccxt_symbol = self._normalize_market_symbol("BTCUSDT") or "BTC/USDT"
            ticker = self._fetch_ticker_with_timeout(ccxt_symbol, timeout_ms=self._timeout * 3)
            price = float(ticker.get("last") or ticker.get("close") or 0.0)
            return price > 0
        except Exception as exc:
            logger.warning("[market-data] Connectivity probe FAILED: %s", exc)
            return False

    def _set_global_source(self, source: str) -> None:
        """Set the exchange-wide global source and mirror it on this provider."""
        global _GLOBAL_SOURCE, _GLOBAL_PROBED_AT
        with _GLOBAL_SOURCE_LOCK:
            _GLOBAL_SOURCE = source
            _GLOBAL_PROBED_AT = time.monotonic()
        self._live_ok = source == "LIVE"
        logger.info("GLOBAL SOURCE=%s", source)

    def _resolve_global_source(self, force_probe: bool = False) -> str:
        """Return the exchange-wide LIVE/DEMO source.

        The source is sticky: it only changes after a fresh real connectivity
        probe (at most every ``GLOBAL_RECHECK_INTERVAL_S`` seconds). Once LIVE is
        confirmed by a successful probe, every symbol/timeframe shares LIVE.
        Only after a probe FAILS does the whole exchange flip to DEMO (and after
        a successful re-probe, back to LIVE).

        ``force_probe=True`` forces a fresh real connectivity probe even when the
        recheck interval has not elapsed. This is used when a LIVE data fetch
        failed. Only a genuine probe failure may flip LIVE -> DEMO; a single
        timeframe blip is retried from Binance instead.

        The 2-consecutive-failure gate for LIVE -> DEMO is enforced on the
        exchange-wide ``_GLOBAL_FAIL_COUNT`` (shared across providers, protected
        by the lock). ``_GLOBAL_PROBED_AT`` is updated in EVERY branch that runs
        a probe (including "stay LIVE") so consecutive failures are spaced across
        ``GLOBAL_RECHECK_INTERVAL_S`` and never counted back-to-back within one
        second by concurrent pollers.
        """
        if self.use_demo_data:
            return "DEMO"

        global _GLOBAL_SOURCE, _GLOBAL_PROBED_AT, _GLOBAL_FAIL_COUNT
        with _GLOBAL_SOURCE_LOCK:
            now = time.monotonic()
            if not force_probe and _GLOBAL_SOURCE is not None and (now - _GLOBAL_PROBED_AT) < GLOBAL_RECHECK_INTERVAL_S:
                return _GLOBAL_SOURCE
            current_source = _GLOBAL_SOURCE

        # Need a fresh real connectivity probe to (re)set the global source.
        reachable = self._probe_binance_connectivity()
        with _GLOBAL_SOURCE_LOCK:
            if reachable:
                # A successful probe wins immediately: LIVE, and reset the
                # exchange-wide consecutive-failure count.
                _GLOBAL_FAIL_COUNT = 0
                new_source = "LIVE"
            else:
                _GLOBAL_FAIL_COUNT += 1
                fails = _GLOBAL_FAIL_COUNT
                # Only flip LIVE -> DEMO after a few CONSECUTIVE probe failures so
                # a single transient blip does not flip the whole exchange to DEMO.
                if current_source == "LIVE" and fails < GLOBAL_REQUIRED_FAILS_FOR_DEMO:
                    logger.warning(
                        "[market-data] Live probe failed %d/%d times; staying LIVE.",
                        fails, GLOBAL_REQUIRED_FAILS_FOR_DEMO,
                    )
                    # Record that a probe ran (even though we stay LIVE) so the
                    # next probe is spaced across the recheck interval.
                    _GLOBAL_PROBED_AT = now
                    return "LIVE"
                new_source = "DEMO"

            if _GLOBAL_SOURCE != new_source:
                logger.info("GLOBAL SOURCE change: %s -> %s", _GLOBAL_SOURCE, new_source)
            _GLOBAL_SOURCE = new_source
            _GLOBAL_PROBED_AT = now
        self._live_ok = new_source == "LIVE"
        return new_source

    def _fetch_live_pair(self, symbol: str, timeframe: str, limit: int) -> tuple[pd.DataFrame, dict]:
        """Fetch REAL OHLCV + live ticker, retrying the timeframe on transient failure.

        Raises if the exchange is genuinely unreachable. While the exchange-wide
        source is LIVE, a single timeframe's Binance request failure must NOT
        silently fall back to DEMO (mixed-source bug). We retry the fetch a few
        times and raise on persistent failure; deciding whether to flip the whole
        exchange to DEMO is left to ``get_market_snapshot`` (which runs a fresh
        connectivity probe and enforces the 2-consecutive-failure gate).
        """
        last_exc: Exception | None = None
        for attempt in range(1, 4):
            try:
                if not self._is_market_supported(symbol):
                    raise RuntimeError(f"Symbol {symbol} not supported on live exchange")
                df = self._fetch_ohlcv_live(symbol=symbol, timeframe=timeframe, limit=limit)
                price, _ = self._fetch_live_price(symbol)
                live_tick = self._build_live_tick_from_df(df, symbol, timeframe, price)
                return df, live_tick
            except (TimeoutError, ConnectionError, RuntimeError, Exception) as exc:
                last_exc = exc
                logger.warning(
                    "[market-data] LIVE fetch attempt %d/3 failed for %s/%s (%s). Retrying Binance...",
                    attempt, symbol, timeframe, exc,
                )
                # Give the network a moment before retrying.
                time.sleep(0.3 * attempt)

        # All retries failed. Raise so the caller (get_market_snapshot) can run a
        # fresh connectivity probe to decide whether the WHOLE exchange is down
        # (-> DEMO for everything) or if this is just a single timeframe blip.
        raise TimeoutError(
            f"Binance fetch failed after retries for {symbol}/{timeframe}: {last_exc}"
        )

    def get_market_snapshot(
        self, symbol: str, timeframe: str = "1h", limit: int = 200
    ) -> tuple[str, pd.DataFrame, dict]:
        """Return (source, df, live_tick) resolved from the EXCHANGE-WIDE source.

        LIVE/DEMO is decided ONCE for the whole exchange (all symbols + timeframes),
        never independently per timeframe. This is the single source-resolution
        entry point from which BOTH the historical df and the live forming tick
        originate.

          - Global DEMO  -> historical + live both use the deterministic demo series.
          - Global LIVE  -> always fetch REAL Binance data. A single timeframe's
                            Binance failure is RETRIED (never silently DEMO). Only a
                            failed connectivity probe flips the whole exchange to DEMO.

        Returns a tuple: (source, df, live_tick).
        """
        global_source = self._resolve_global_source()

        if global_source == "DEMO":
            self._live_ok = False
            df = self._build_demo_ohlcv(symbol=symbol, timeframe=timeframe, limit=limit)
            live_tick = self._build_demo_live_tick_from_df(df, symbol, timeframe)
            self._log_snapshot("DEMO", symbol, timeframe, df, live_tick)
            return "DEMO", df, live_tick

        # Global source is LIVE.
        # A symbol that is not listed on the live exchange (e.g. XAUUSD on
        # Binance) is served DEMO for THAT SYMBOL ONLY, WITHOUT flipping the
        # exchange-wide global source. This keeps reachable symbols (BTCUSDT,
        # ETHUSDT, XRPUSDT) LIVE even after an unsupported symbol is requested.
        if not self._is_market_supported(symbol):
            logger.info(
                "[market-data] %s not listed on live exchange; serving DEMO for %s only (global stays %s).",
                symbol, symbol, global_source,
            )
            self._live_ok = False
            df = self._build_demo_ohlcv(symbol=symbol, timeframe=timeframe, limit=limit)
            live_tick = self._build_demo_live_tick_from_df(df, symbol, timeframe)
            self._log_snapshot("DEMO", symbol, timeframe, df, live_tick)
            return "DEMO", df, live_tick

        try:
            df, live_tick = self._fetch_live_pair(symbol, timeframe, limit)
            self._live_ok = True
            self._log_snapshot("LIVE", symbol, timeframe, df, live_tick)
            return "LIVE", df, live_tick
        except Exception as exc:
            # A timeframe fetch failed while the exchange-wide source is LIVE.
            # A single timeframe failure must NEVER silently return DEMO (mixed-
            # source bug). Force a fresh connectivity probe: only a genuine
            # Binance probe failure (>= GLOBAL_REQUIRED_FAILS_FOR_DEMO
            # consecutive) flips the whole exchange to DEMO. If the exchange is
            # still reachable, keep GLOBAL_SOURCE=LIVE and raise so the caller
            # retries from Binance rather than serving DEMO OHLC mixed with LIVE.
            probed_source = self._resolve_global_source(force_probe=True)
            if probed_source == "LIVE":
                logger.warning(
                    "[market-data] %s/%s fetch failed but exchange is LIVE; "
                    "retrying Binance (no DEMO fallback while LIVE).",
                    symbol, timeframe,
                )
                raise TimeoutError(
                    f"Binance reachable but {symbol}/{timeframe} fetch failed after retries: {exc}"
                )
            # Genuine exchange-wide connectivity failure -> whole exchange to DEMO.
            logger.warning(
                "[market-data] Exchange-wide LIVE failure for %s/%s (%s). Flipping ALL timeframes to DEMO.",
                symbol, timeframe, exc,
            )
            self._live_ok = False
            df = self._build_demo_ohlcv(symbol=symbol, timeframe=timeframe, limit=limit)
            live_tick = self._build_demo_live_tick_from_df(df, symbol, timeframe)
            self._log_snapshot("DEMO", symbol, timeframe, df, live_tick)
            return "DEMO", df, live_tick

    def _log_snapshot(self, source: str, symbol: str, timeframe: str, df: pd.DataFrame, live_tick: dict) -> None:
        """Emit the required source/log fields for a market snapshot."""
        last_close = float(df["close"].iloc[-1]) if not df.empty else None
        last_ts = str(df.index[-1]) if not df.empty else None
        logger.info(
            "GLOBAL SOURCE=%s SYMBOL=%s TIMEFRAME=%s DATA_SOURCE=%s "
            "HIST_LAST_CLOSE=%s HIST_LAST_TS=%s LIVE_PRICE=%s LIVE_TS=%s",
            self._resolve_global_source(), symbol, timeframe, source,
            last_close, last_ts,
            (live_tick or {}).get("price"), (live_tick or {}).get("timestamp"),
        )

    def fetch_ohlcv(self, symbol: str, timeframe: str = "1h", limit: int = 200) -> pd.DataFrame:
        """Fetch historical OHLCV data and return a pandas DataFrame.

        Uses the shared source resolution (``get_market_snapshot``) so the
        historical series is always consistent with ``fetch_live_tick``.
        """
        _source, df, _tick = self.get_market_snapshot(symbol=symbol, timeframe=timeframe, limit=limit)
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

    def _fetch_ticker_with_timeout(self, symbol: str, timeout_ms: int | None = None) -> dict:
        """Run the ccxt ticker request in a worker thread with a hard timeout.

        ``timeout_ms`` overrides the default provider timeout (used by the
        connectivity probe so a slow-but-reachable Binance is correctly detected
        as LIVE rather than misclassified as DEMO).
        """
        effective_ms = timeout_ms if timeout_ms else self._timeout
        timeout_seconds = effective_ms / 1000
        future = _executor.submit(self.exchange.fetch_ticker, symbol)
        try:
            return future.result(timeout=timeout_seconds)
        except FuturesTimeoutError as exc:
            raise TimeoutError(
                f"Binance ticker request timed out after {effective_ms}ms"
            ) from exc

    @staticmethod
    def _timeframe_seconds(timeframe: str) -> int:
        """Return the candle-bucket duration in seconds for a timeframe."""
        tf = (timeframe or "").strip().lower()
        if tf.endswith("m"):
            return int(tf[:-1]) * 60
        if tf.endswith("h"):
            return int(tf[:-1]) * 3600
        if tf.endswith("d"):
            return int(tf[:-1]) * 86400
        if tf.endswith("w"):
            return int(tf[:-1]) * 604800
        return 3600

    def fetch_live_tick(self, symbol: str, timeframe: str = "1h") -> dict:
        """Return the current forming candle for a symbol/timeframe.

        Uses the shared source resolution (``get_market_snapshot``) so the live
        candle and historical series always come from the SAME source. In LIVE
        mode the live close is the real exchange ticker price, and open/high/low
        come from the same historical df (no price jump). In DEMO mode the
        forming candle continues naturally from the demo historical series.
        """
        _source, _df, tick = self.get_market_snapshot(symbol=symbol, timeframe=timeframe, limit=2)
        return tick

    def _build_demo_live_tick_from_df(self, df: pd.DataFrame, symbol: str, timeframe: str) -> dict:
        """Build a deterministic LIVE-FORMING demo candle from the SAME demo df.

        The candle's close/high/low move over time so the forming candle
        visibly updates every poll. The move is deterministic (seeded by
        symbol+timeframe+current bucket) so it is NOT random data. A new candle
        is produced whenever a new timeframe bucket starts. Because ``df`` is
        the same series returned as the historical candles, the live close
        always continues from the last historical close (no jump).
        """
        last = df.iloc[-1] if not df.empty else None
        bucket_span = self._timeframe_seconds(timeframe)
        now = int(pd.Timestamp.utcnow().timestamp())
        bucket = now // bucket_span * bucket_span

        if last is None:
            base_open = base_close = base_high = base_low = 100.0
            base_vol = 0.0
        else:
            base_open = float(last["open"])
            base_close = float(last["close"])
            base_high = float(last["high"])
            base_low = float(last["low"])
            base_vol = float(last["volume"])

        # Deterministic intra-bucket progression (0..1) based on time within the
        # current bucket + a stable seed per symbol/timeframe.
        progress = (now - bucket) / bucket_span  # 0..1 within this candle
        seed = int(hashlib.md5(f"{symbol}:{timeframe}:{bucket}".encode()).hexdigest()[:8], 16)
        rng = np.random.default_rng(seed)
        direction = 1 if rng.random() > 0.35 else -1
        amplitude = max(base_close * 0.001, 0.01)
        # A smooth deterministic wiggle as the candle forms (small relative move).
        wiggle = direction * amplitude * np.sin(progress * np.pi)

        close = float(base_close) + float(wiggle)
        open_p = base_open
        high = max(base_high, close)
        low = min(base_low, close)
        # Volume grows as the bucket progresses.
        volume = base_vol * (0.5 + progress)

        return {
            "symbol": symbol,
            "timeframe": timeframe,
            "price": round(close, 6),
            "timestamp": bucket,
            "open": round(open_p, 6),
            "high": round(high, 6),
            "low": round(low, 6),
            "close": round(close, 6),
            "volume": round(volume, 6),
            "source": "demo",
        }

    def _build_demo_ohlcv(self, symbol: str, timeframe: str, limit: int) -> pd.DataFrame:
        """Create a deterministic synthetic OHLCV series for offline/demo execution.

        The data is generated deterministically per (symbol, timeframe) so that
        higher timeframes (1d, 4h) show a clear primary trend while lower
        timeframes (1h, 15m) contain aligned pullbacks. This gives the signal
        engine realistic multi-timeframe confluence to evaluate.

        Consistency guarantees (bug-fix):
        1. A FIXED-LENGTH master series is generated once per (symbol, timeframe)
           and the requested ``limit`` is taken as the TAIL of that master series.
           This makes the LAST candle's open/high/low/close/volume IDENTICAL
           regardless of ``limit``, so ``fetch_ohlcv(limit=300)`` (historical)
           and ``_build_demo_live_tick_from_df`` (limit=2) always agree on the
           same current close — no impossible price jump between historical and live.
        2. Timestamps are BUCKET-ALIGNED to the timeframe (e.g. 15m candles open
           on :00/:15/:30/:45, 1h on the hour, 1d at UTC midnight). The last
           timestamp equals the current forming-bucket open time, matching the
           live tick bucket so historical and live align exactly.
        """
        base_price = {"BTCUSDT": 60000.0, "ETHUSDT": 3200.0, "XRPUSDT": 0.65, "XAUUSD": 2400.0}.get(symbol, 100.0)
        span_seconds = self._timeframe_seconds(timeframe)

        # Fixed master length so the last point is identical for any `limit`.
        MASTER = 500
        n_candles = max(limit, MASTER)

        # Deterministic per symbol+timeframe seed so data is stable across calls.
        seed = int(hashlib.md5(f"{symbol}:{timeframe}".encode()).hexdigest()[:8], 16)
        rng = np.random.default_rng(seed)

        # Higher timeframes carry a stronger, clearer trend.
        trend_strength = {"1d": 0.18, "4h": 0.12, "1h": 0.08, "15m": 0.05}.get(timeframe, 0.06)
        direction = 1 if rng.random() > 0.35 else -1

        t = np.arange(n_candles)
        # A gentle mean-reverting trend plus a directional drift.
        cycle = np.sin(t / 6.0) * 2.0
        drift = direction * trend_strength * t
        noise = rng.normal(0, 0.4, n_candles)
        close = base_price + drift + cycle + noise

        # Volume that rises with the trend and expands on strength.
        volume = 800 + np.abs(noise) * 40 + t * 6

        # A realistic open uses the previous candle's close (random-walk gap).
        open_series = np.empty(n_candles)
        open_series[0] = base_price + drift[0] + cycle[0] + noise[0] - 0.4
        open_series[1:] = close[:-1]
        high = np.maximum(open_series, close) + 0.6
        low = np.minimum(open_series, close) - 0.6

        # Bucket-aligned timestamps ending at the current forming-bucket open.
        now = int(pd.Timestamp.utcnow().timestamp())
        bucket_end = (now // span_seconds) * span_seconds
        start_ts = bucket_end - (n_candles - 1) * span_seconds
        timestamps = pd.to_datetime(
            np.arange(n_candles) * span_seconds + start_ts,
            unit="s",
            utc=True,
        )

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
        # Return the last `limit` candles (the tail of the master series), so
        # the current close is always consistent across any requested limit.
        return data.tail(limit)

    def save_to_csv(self, df: pd.DataFrame, path: str) -> None:
        """Persist a DataFrame to disk for offline analysis."""
        df.to_csv(path)

    def load_from_csv(self, path: str) -> pd.DataFrame:
        """Load a CSV file as a DataFrame."""
        return pd.read_csv(path, index_col=0, parse_dates=True)
