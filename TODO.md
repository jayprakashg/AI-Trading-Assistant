# Implementation TODO

## Analysis Button Visual Overlay

- [x] 1. `chartDrawings.js`: Replace generic ENTRY square marker with directional BUY/SELL arrow marker (green BUY / red SELL) using the v5 `createSeriesMarkers` + local markers array.
- [x] 2. `AnalysisPanel.jsx`: Add BUY/SELL signal badge derived from `setup.direction`.
- [x] 3. `AnalysisPanel.jsx`: Add Trade Reason (from `setup.summary`).
- [x] 4. `AnalysisPanel.jsx`: Add Invalidation Level (from `setup.stop_loss`).
- [x] 5. Verify: run frontend build + backend tests (no regressions).

## Phase 9 - Professional AI Trade Decision Engine

- [x] 1. `chart_analysis/decision_engine.py`: New modular `DecisionEngine` + `TradeDecision` that scores (0-100) a setup from 9 weighted confirmations: HTF consensus, EMA20/50 trend, BOS/CHoCH structure, order blocks/zones, FVGs, liquidity sweeps, RSI, volume, and Fibonacci golden zone (0.618-0.786).
- [x] 2. Only emits BUY/SELL when AI score >= 75 and all major confirmations align; otherwise returns NO_TRADE with rejection reasons.
- [x] 3. Returns: decision, ai_score, confidence_tier (HIGH/MEDIUM/LOW), success_probability, entry, stop_loss, take_profits, risk_reward (min 1:2), trade_reason, invalidation_level, expected_holding_time, rejection_reasons.
- [x] 4. `webapp.py`: Instantiate `DecisionEngine` and add a `decision` payload key to `/api/chart-analysis` (additive; existing keys/APIs/WebSocket unchanged).
- [x] 5. `chart_analysis/__init__.py`: Export `DecisionEngine` and `TradeDecision`.
- [x] 6. Verified: `py_compile` passes for `webapp.py` and `decision_engine.py`; engine produces correct NO_TRADE + rejection reasons and valid trade plans with R:R >= 1:2.
