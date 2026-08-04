# Phase 6 - AI Trading Engine Upgrade

## Goals
- Add EMA, RSI, ATR, Volume confirmation.
- Add BOS, CHOCH, FVG, Order Blocks, Liquidity Sweep.
- Add Multi-Timeframe Analysis (15m, 1h, 4h, 1D/Daily).
- Use Daily timeframe as the primary trend filter.
- Generate only high-confidence signals (>=75%).
- Add Entry, Stop Loss, Take Profit, Risk/Reward, Confidence, and Signal Reason.
- Improve Risk Management and Telegram alerts.
- Keep the current UI, API, and WebSocket compatible.
- Run all tests, fix failures, then commit.

## Steps
- [x] 1. Add ATR + volume confirmation to `indicators/technical_indicators.py`
- [x] 2. Add `signal_reason` field to `signals/signal_models.py`
- [x] 3. Add Daily-primary multi-timeframe weighting to `indicators/multi_timeframe.py`
- [x] 4. Add ATR-based risk management to `strategy/risk_manager.py`
- [x] 5. Rewrite `signals/signal_engine.py` with confluence scoring + >=75% confidence threshold
- [x] 6. Update `config/settings.py` timeframes + min_confidence default
- [x] 7. Improve Telegram structured alerts in `telegram/telegram_client.py`
- [x] 8. Update `webapp.py` to pass multi-TF context (15m/1h/4h/1d)
- [x] 9. Add/update tests for new features
- [x] 10. Run full test suite, fix failures
- [x] 11. Commit: "Phase 6 - AI Trading Engine Upgrade"

## Notes
- All 24 tests pass.
- The engine now supports LIVE data by default (configurable via `USE_DEMO_DATA`).
- API performance tests force demo mode to stay deterministic and fast.
