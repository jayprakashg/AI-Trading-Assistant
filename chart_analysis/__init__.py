"""Smart Chart Analysis & Auto Drawing Engine.

This package detects Smart Money Concept (SMC) and technical analysis levels
from OHLCV data and returns them as normalized, serializable drawing objects
that the frontend renders as overlays on TradingView Lightweight Charts.

The package is intentionally modular and extensible. Each detector in
:mod:`chart_analysis.detector` is responsible for one family of drawings, and
:class:`chart_analysis.analyzer.ChartAnalyzer` orchestrates them into a single
:class:`chart_analysis.models.ChartAnalysis` result.
"""

from __future__ import annotations

from chart_analysis.analyzer import ChartAnalyzer
from chart_analysis.decision_engine import DecisionEngine, TradeDecision
from chart_analysis.explain import ChartExplainer
from chart_analysis.models import ChartAnalysis

__all__ = ["ChartAnalyzer", "ChartExplainer", "ChartAnalysis", "DecisionEngine", "TradeDecision"]
