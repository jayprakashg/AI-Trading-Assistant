"""AI-style explanation generator for chart analysis drawings.

:class:`ChartExplainer` produces a human-readable narrative for every detected
drawing, mirroring the deterministic, template-based style already used by
:class:`ai.explainer.AIExplanationEngine`. It also generates a top-level
summary of the overall analysis.
"""

from __future__ import annotations

from typing import Any, Dict, List

from chart_analysis.models import ChartAnalysis, Drawing


def _as_dict(drawing: Any) -> Dict[str, Any]:
    """Normalize a :class:`Drawing` or plain dict into a plain dict."""
    if isinstance(drawing, Drawing):
        return drawing.data
    if isinstance(drawing, dict):
        return drawing
    return {}


class ChartExplainer:
    """Generate per-drawing and overall explanations for a chart analysis."""

    def explain_drawing(self, drawing: Any, symbol: str) -> str:
        """Return an explanation for a single drawing object."""
        payload = _as_dict(drawing)
        kind = payload.get("kind", "")
        handler = getattr(self, f"_explain_{kind}", None)
        if handler is not None:
            return handler(payload, symbol)
        return self._explain_generic(payload, symbol)

    def explain_all(self, analysis: ChartAnalysis) -> Dict[str, str]:
        """Return a mapping of drawing index -> explanation."""
        return {str(i): self.explain_drawing(d, analysis.symbol) for i, d in enumerate(analysis.drawings)}

    def summarize(self, analysis: ChartAnalysis) -> str:
        """Return a concise overall summary of the analysis."""
        n = len(analysis.drawings)
        parts: List[str] = []
        parts.append(f"{analysis.symbol} on {analysis.timeframe} shows a {analysis.trend} bias.")
        parts.append(f"Detected {n} significant drawing{'s' if n != 1 else ''}.")
        if analysis.setup:
            parts.append(analysis.setup.summary)
        return " ".join(parts)

    # --- Per-kind handlers -------------------------------------------------

    def _explain_zone(self, drawing: Dict[str, Any], symbol: str) -> str:
        zone_type = drawing.get("type", "level")
        price = drawing.get("price", 0.0)
        touches = drawing.get("touch_count", 1)
        strength = drawing.get("strength", 0.0)
        label = {
            "support": "support",
            "resistance": "resistance",
            "demand": "demand zone",
            "supply": "supply zone",
        }.get(zone_type, "price zone")
        return (
            f"A {label} has formed near {price:.2f} on {symbol}, tested {touches} time(s) "
            f"with {strength:.0%} strength. Price is likely to react at this level."
        )

    def _explain_trend_line(self, drawing: Dict[str, Any], symbol: str) -> str:
        line_type = drawing.get("type", "trend")
        start_price = drawing.get("start_price", 0.0)
        end_price = drawing.get("end_price", 0.0)
        direction = {0: "flat", 1: "rising", -1: "falling"}.get(
            (1 if end_price > start_price else -1 if end_price < start_price else 0), "flat"
        )
        return (
            f"A {direction} {line_type} trend line connects the swing points "
            f"from {start_price:.2f} to {end_price:.2f} on {symbol}, acting as dynamic "
            f"{line_type}."
        )

    def _explain_swing_high(self, drawing: Dict[str, Any], symbol: str) -> str:
        return f"A swing high was marked at {drawing.get('price', 0.0):.2f} on {symbol}, a local price top."

    def _explain_swing_low(self, drawing: Dict[str, Any], symbol: str) -> str:
        return f"A swing low was marked at {drawing.get('price', 0.0):.2f} on {symbol}, a local price bottom."

    def _explain_bos(self, drawing: Dict[str, Any], symbol: str) -> str:
        direction = drawing.get("direction", "neutral")
        side = "upside breakout" if direction == "bullish" else "downside breakout"
        return (
            f"A Break of Structure (BOS) toward the {direction} was detected on {symbol}. "
            f"This {side} signals continuation of the prevailing trend."
        )

    def _explain_choch(self, drawing: Dict[str, Any], symbol: str) -> str:
        direction = drawing.get("direction", "neutral")
        return (
            f"A Change of Character (CHOCH) favoring {direction} price action was detected on {symbol}, "
            f"suggesting a potential shift in market structure."
        )

    def _explain_fvg(self, drawing: Dict[str, Any], symbol: str) -> str:
        direction = drawing.get("direction", "bullish")
        top = drawing.get("top", 0.0)
        bottom = drawing.get("bottom", 0.0)
        label = "bullish fair value gap" if direction == "bullish" else "bearish fair value gap"
        return (
            f"A {label} (FVG) was detected between {bottom:.2f} and {top:.2f} on {symbol}. "
            f"Price frequently retraces into these imbalances before continuing."
        )

    def _explain_liquidity_sweep(self, drawing: Dict[str, Any], symbol: str) -> str:
        direction = drawing.get("direction", "bullish")
        level = drawing.get("swept_level", 0.0)
        wick = drawing.get("wick", 0.0)
        action = "swept above prior highs (liquidity grab)" if direction == "bearish" else "swept below prior lows (liquidity grab)"
        return (
            f"Liquidity was {action} on {symbol}, wicking to {wick:.2f} against {level:.2f}. "
            f"This often precedes a reversal back into range."
        )

    def _explain_equal_high(self, drawing: Dict[str, Any], symbol: str) -> str:
        return f"Equal highs were detected at {drawing.get('price', 0.0):.2f} on {symbol}, a magnet for liquidity."

    def _explain_equal_low(self, drawing: Dict[str, Any], symbol: str) -> str:
        return f"Equal lows were detected at {drawing.get('price', 0.0):.2f} on {symbol}, a magnet for liquidity."

    def _explain_fibonacci(self, drawing: Dict[str, Any], symbol: str) -> str:
        golden = drawing.get("golden_zone", [0.0, 0.0])
        return (
            f"Fibonacci retracement anchored from {drawing.get('low', 0.0):.2f} to "
            f"{drawing.get('high', 0.0):.2f} on {symbol}. The golden zone "
            f"({golden[0]:.2f}–{golden[1]:.2f}) is a high-probability reversal area."
        )

    def _explain_session_high(self, drawing: Dict[str, Any], symbol: str) -> str:
        return f"Session high reached at {drawing.get('price', 0.0):.2f} on {symbol}."

    def _explain_session_low(self, drawing: Dict[str, Any], symbol: str) -> str:
        return f"Session low reached at {drawing.get('price', 0.0):.2f} on {symbol}."

    def _explain_generic(self, drawing: Dict[str, Any], symbol: str) -> str:
        return f"Detected {drawing.get('kind', 'level')} on {symbol} near {drawing.get('price', 0.0):.2f}."
