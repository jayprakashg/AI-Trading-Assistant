"""Detectors for Smart Money Concept (SMC) and technical analysis drawings.

Each detector consumes a pandas DataFrame of OHLCV candles and returns a list
of normalized drawing dictionaries. All calculations are non-repainting: they
only use completed candles and fixed swing windows, so re-running the analysis
on the same data yields identical results.

The detectors are intentionally small and focused so future modules (Volume
Profile, VWAP, footprint, AI pattern recognition) can be added independently.
"""

from __future__ import annotations

from typing import Any, Dict, List, Tuple

import numpy as np
import pandas as pd

# Default swing lookback window (in candles) used across detectors.
SWING_LOOKBACK = 5


def _swing_points(series: pd.Series, is_high: bool, lookback: int = SWING_LOOKBACK) -> List[Tuple[int, float]]:
    """Return a list of (index, price) swing points for a series.

    A swing high/low is a local extremum within ``lookback`` candles on each side.
    """
    points: List[Tuple[int, float]] = []
    values = series.to_numpy(dtype=float)
    n = len(values)
    for idx in range(lookback, n - lookback):
        window = values[idx - lookback : idx + lookback + 1]
        current = values[idx]
        if is_high and current == np.nanmax(window) and current > 0:
            points.append((idx, float(current)))
        elif not is_high and current == np.nanmin(window) and current > 0:
            points.append((idx, float(current)))
    return points


class TrendLineDetector:
    """Detect significant trend lines from swing highs/lows."""

    def __init__(self, min_touches: int = 2, lookback: int = SWING_LOOKBACK) -> None:
        """Configure the minimum number of touches and swing lookback."""
        self.min_touches = min_touches
        self.lookback = lookback

    def detect(self, df: pd.DataFrame) -> List[Dict[str, Any]]:
        """Return trend line drawings (resistance if sloping down, support if up)."""
        if df.empty or len(df) < 2 * self.lookback + 2:
            return []
        highs = _swing_points(df["high"], is_high=True, lookback=self.lookback)
        lows = _swing_points(df["low"], is_high=False, lookback=self.lookback)
        drawings: List[Dict[str, Any]] = []
        self._emit_lines(highs, drawings, "resistance")
        self._emit_lines(lows, drawings, "support")
        return drawings

    def _emit_lines(self, points: List[Tuple[int, float]], drawings: List[Dict[str, Any]], kind: str) -> None:
        """Build trend lines connecting consecutive swing points that are aligned."""
        # Connect consecutive swing points that trend in the same direction.
        for i in range(len(points) - 1):
            x1, y1 = points[i]
            x2, y2 = points[i + 1]
            if abs(x2 - x1) < 2:
                continue
            slope = (y2 - y1) / (x2 - x1)
            if kind == "resistance" and slope > 0:
                continue
            if kind == "support" and slope < 0:
                continue
            # Only keep reasonably flat trend lines to avoid visual noise.
            depth = abs(y2 - y1) / max(1e-9, y1)
            if depth > 0.25:
                continue
            drawings.append(
                {
                    "kind": "trend_line",
                    "type": kind,
                    "start_index": int(x1),
                    "start_price": round(y1, 6),
                    "end_index": int(x2),
                    "end_price": round(y2, 6),
                    "slope": round(float(slope), 6),
                }
            )


class ZoneDetector:
    """Detect support/resistance zones and supply/demand zones from clustering."""

    def __init__(self, tolerance: float = 0.01, lookback: int = SWING_LOOKBACK) -> None:
        """Configure clustering tolerance (fraction of price) and swing window."""
        self.tolerance = tolerance
        self.lookback = lookback

    def detect(self, df: pd.DataFrame) -> List[Dict[str, Any]]:
        """Return support/resistance zones plus supply/demand zones."""
        if df.empty or len(df) < 2 * self.lookback + 2:
            return []
        highs = sorted(_swing_points(df["high"], True, self.lookback), key=lambda p: p[1], reverse=True)
        lows = sorted(_swing_points(df["low"], False, self.lookback), key=lambda p: p[1])
        drawings: List[Dict[str, Any]] = []

        drawings.extend(self._cluster(highs, "resistance"))
        drawings.extend(self._cluster(lows, "support"))
        drawings.extend(self._supply_demand(df))
        return drawings

    def _cluster(self, points: List[Tuple[int, float]], kind: str) -> List[Dict[str, Any]]:
        """Cluster swing points into horizontal support/resistance zones."""
        drawings: List[Dict[str, Any]] = []
        used = [False] * len(points)
        for i in range(len(points)):
            if used[i]:
                continue
            cluster = [points[i]]
            used[i] = True
            for j in range(i + 1, len(points)):
                if used[j]:
                    continue
                if abs(points[j][1] - points[i][1]) / max(1e-9, points[i][1]) <= self.tolerance:
                    cluster.append(points[j])
                    used[j] = True
            if len(cluster) < 2:
                continue
            zone_price = float(np.mean([p[1] for p in cluster]))
            zone_width = float(np.std([p[1] for p in cluster])) or zone_price * 0.002
            touched = len(cluster)
            strength = min(1.0, touched / 4.0)
            drawings.append(
                {
                    "kind": "zone",
                    "type": kind,
                    "price": round(zone_price, 6),
                    "width": round(zone_width, 6),
                    "strength": strength,
                    "touch_count": touched,
                    "indices": [p[0] for p in cluster],
                }
            )
        return drawings

    def _supply_demand(self, df: pd.DataFrame) -> List[Dict[str, Any]]:
        """Identify supply (resistance) and demand (support) zones from strong impulse candles."""
        drawings: List[Dict[str, Any]] = []
        if len(df) < 3:
            return drawings
        for idx in range(2, len(df) - 1):
            body = abs(float(df["close"].iloc[idx]) - float(df["open"].iloc[idx]))
            range_ = float(df["high"].iloc[idx]) - float(df["low"].iloc[idx])
            if range_ <= 0:
                continue
            body_ratio = body / range_
            vol_ratio = float(df["volume"].iloc[idx]) / max(1e-9, float(df["volume"].iloc[idx - 1]))
            if body_ratio < 0.6 or vol_ratio < 1.5:
                continue
            direction = "demand" if float(df["close"].iloc[idx]) > float(df["open"].iloc[idx]) else "supply"
            drawings.append(
                {
                    "kind": "zone",
                    "type": direction,
                    "price": round(float(df["high"].iloc[idx] + df["low"].iloc[idx]) / 2, 6),
                    "width": round(float(df["high"].iloc[idx] - df["low"].iloc[idx]), 6),
                    "strength": min(1.0, body_ratio),
                    "touch_count": 1,
                    "indices": [int(idx)],
                }
            )
        return drawings


class StructureDetector:
    """Detect BOS, CHOCH, equal highs/lows, and swing highs/lows."""

    def __init__(self, lookback: int = SWING_LOOKBACK) -> None:
        """Configure the swing window."""
        self.lookback = lookback

    def detect(self, df: pd.DataFrame) -> List[Dict[str, Any]]:
        """Return structure drawings (swings, BOS, CHOCH, equal H/L)."""
        if df.empty or len(df) < 2 * self.lookback + 2:
            return []
        highs = _swing_points(df["high"], True, self.lookback)
        lows = _swing_points(df["low"], False, self.lookback)
        drawings: List[Dict[str, Any]] = []

        # Swing highs/lows.
        for i, (idx, price) in enumerate(highs):
            drawings.append(
                {"kind": "swing_high", "index": int(idx), "price": round(price, 6), "label": f"SH{i + 1}"}
            )
        for i, (idx, price) in enumerate(lows):
            drawings.append(
                {"kind": "swing_low", "index": int(idx), "price": round(price, 6), "label": f"SL{i + 1}"}
            )

        # Equal highs / equal lows.
        drawings.extend(self._equal_levels(highs, "equal_high"))
        drawings.extend(self._equal_levels(lows, "equal_low"))

        # BOS / CHOCH from last two swing pairs.
        if len(highs) >= 2 and len(lows) >= 2:
            last_h1, last_h2 = highs[-1][1], highs[-2][1]
            last_l1, last_l2 = lows[-1][1], lows[-2][1]
            idx_h1, idx_l1 = highs[-1][0], lows[-1][0]
            if last_h1 > last_h2 and last_l1 > last_l2:
                drawings.append(
                    {
                        "kind": "bos",
                        "direction": "bullish",
                        "index": max(int(idx_h1), int(idx_l1)),
                        "price": round(last_h1, 6),
                        "prev_high": round(last_h2, 6),
                        "prev_low": round(last_l2, 6),
                    }
                )
            elif last_h1 < last_h2 and last_l1 < last_l2:
                drawings.append(
                    {
                        "kind": "bos",
                        "direction": "bearish",
                        "index": max(int(idx_h1), int(idx_l1)),
                        "price": round(last_h1, 6),
                        "prev_high": round(last_h2, 6),
                        "prev_low": round(last_l2, 6),
                    }
                )
            if last_h1 < last_h2 and last_l1 > last_l2:
                drawings.append(
                    {
                        "kind": "choch",
                        "direction": "bullish",
                        "index": max(int(idx_h1), int(idx_l1)),
                        "price": round(last_h1, 6),
                    }
                )
            elif last_h1 > last_h2 and last_l1 < last_l2:
                drawings.append(
                    {
                        "kind": "choch",
                        "direction": "bearish",
                        "index": max(int(idx_h1), int(idx_l1)),
                        "price": round(last_h1, 6),
                    }
                )

        return drawings

    def _equal_levels(self, points: List[Tuple[int, float]], kind: str) -> List[Dict[str, Any]]:
        """Detect repeated swing levels (equal highs/lows)."""
        drawings: List[Dict[str, Any]] = []
        tolerance = 0.005
        for i in range(len(points)):
            for j in range(i + 1, len(points)):
                if abs(points[i][1] - points[j][1]) / max(1e-9, points[i][1]) <= tolerance:
                    drawings.append(
                        {
                            "kind": kind,
                            "price": round(points[i][1], 6),
                            "index_a": int(points[i][0]),
                            "index_b": int(points[j][0]),
                        }
                    )
        return drawings


class FVGDetector:
    """Detect Fair Value Gaps between consecutive candles."""

    def __init__(self, min_gap_ratio: float = 0.001) -> None:
        """Configure the minimum gap (fraction of price) to report."""
        self.min_gap_ratio = min_gap_ratio

    def detect(self, df: pd.DataFrame) -> List[Dict[str, Any]]:
        """Return bullish/bearish Fair Value Gap drawings."""
        if len(df) < 3:
            return []
        drawings: List[Dict[str, Any]] = []
        for idx in range(1, len(df) - 1):
            prev = df.iloc[idx - 1]
            nxt = df.iloc[idx + 1]
            curr = df.iloc[idx]
            prev_high = float(prev["high"])
            nxt_low = float(nxt["low"])
            prev_low = float(prev["low"])
            nxt_high = float(nxt["high"])
            reference = max(1e-9, abs(float(curr["close"])))

            # Bullish FVG: gap between prev high and next low.
            if prev_high < nxt_low and (nxt_low - prev_high) / reference >= self.min_gap_ratio:
                drawings.append(
                    {
                        "kind": "fvg",
                        "direction": "bullish",
                        "index": int(idx),
                        "top": round(nxt_low, 6),
                        "bottom": round(prev_high, 6),
                    }
                )
            # Bearish FVG: gap between prev low and next high.
            if prev_low > nxt_high and (prev_low - nxt_high) / reference >= self.min_gap_ratio:
                drawings.append(
                    {
                        "kind": "fvg",
                        "direction": "bearish",
                        "index": int(idx),
                        "top": round(prev_low, 6),
                        "bottom": round(nxt_high, 6),
                    }
                )
        return drawings


class LiquidityDetector:
    """Detect liquidity sweeps / grabs around prior swing levels."""

    def __init__(self, lookback: int = SWING_LOOKBACK, threshold: float = 0.001) -> None:
        """Configure swing window and sweep threshold."""
        self.lookback = lookback
        self.threshold = threshold

    def detect(self, df: pd.DataFrame) -> List[Dict[str, Any]]:
        """Return liquidity sweep drawings at the latest candle(s)."""
        if len(df) < 2 * self.lookback + 2:
            return []
        highs = _swing_points(df["high"], True, self.lookback)
        lows = _swing_points(df["low"], False, self.lookback)
        drawings: List[Dict[str, Any]] = []
        last_high = float(df["high"].iloc[-1])
        last_low = float(df["low"].iloc[-1])
        last_index = len(df) - 1
        reference = max(1e-9, float(df["close"].iloc[-1]))

        if highs:
            recent_high = max(p for (i, p) in highs if i < len(df) - 1)
            if last_high > recent_high and (last_high - recent_high) / reference >= self.threshold:
                drawings.append(
                    {
                        "kind": "liquidity_sweep",
                        "direction": "bearish",
                        "index": last_index,
                        "swept_level": round(recent_high, 6),
                        "wick": round(last_high, 6),
                    }
                )
        if lows:
            recent_low = min(p for (i, p) in lows if i < len(df) - 1)
            if last_low < recent_low and (recent_low - last_low) / reference >= self.threshold:
                drawings.append(
                    {
                        "kind": "liquidity_sweep",
                        "direction": "bullish",
                        "index": last_index,
                        "swept_level": round(recent_low, 6),
                        "wick": round(last_low, 6),
                    }
                )
        return drawings


class FibonacciDetector:
    """Build a Fibonacci retracement (golden zone) from the latest swing range."""

    LEVELS = [0.0, 0.236, 0.382, 0.5, 0.618, 0.786, 1.0]

    def __init__(self, lookback: int = SWING_LOOKBACK) -> None:
        """Configure the swing window used to anchor the retracement."""
        self.lookback = lookback

    def detect(self, df: pd.DataFrame) -> List[Dict[str, Any]]:
        """Return a Fibonacci retracement drawing if a clear range exists."""
        if len(df) < 2 * self.lookback + 2:
            return []
        highs = _swing_points(df["high"], True, self.lookback)
        lows = _swing_points(df["low"], False, self.lookback)
        if not highs or not lows:
            return []
        high = max(p for (_, p) in highs)
        low = min(p for (_, p) in lows)
        if high <= low:
            return []
        levels = [round(high - (high - low) * ratio, 6) for ratio in self.LEVELS]
        return [
            {
                "kind": "fibonacci",
                "high": round(high, 6),
                "low": round(low, 6),
                "levels": levels,
                "golden_zone": [round(high - (high - low) * 0.618, 6), round(high - (high - low) * 0.382, 6)],
            }
        ]


class SessionDetector:
    """Detect session high/low (optional)."""

    def detect(self, df: pd.DataFrame, session_bars: int = 0) -> List[Dict[str, Any]]:
        """Return session high/low drawings for the last N bars (default: whole set)."""
        if df.empty:
            return []
        bars = session_bars if session_bars > 0 else len(df)
        window = df.tail(bars)
        if window.empty:
            return []
        high_index = int(np.argmax(window["high"].to_numpy()))
        low_index = int(np.argmin(window["low"].to_numpy()))
        # Use the positional offset within the window. When the window is the
        # whole DataFrame (session_bars=0) this equals the candle position in
        # the full dataset. We intentionally avoid converting the DatetimeIndex
        # label (a Timestamp) to int, which would raise a TypeError.
        return [
            {"kind": "session_high", "price": round(float(window["high"].max()), 6), "index": high_index},
            {"kind": "session_low", "price": round(float(window["low"].min()), 6), "index": low_index},
        ]
