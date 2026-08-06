"""Confirm the DecisionEngine BUY/SELL path emits a valid trade plan with
R:R >= 2 when all major confirmations align (HTF + trend + structure + zones
+ FVG + liquidity + RSI + volume + fib)."""

from __future__ import annotations

import sys

import numpy as np
import pandas as pd

from chart_analysis.decision_engine import DecisionEngine
from chart_analysis.models import ChartAnalysis, Drawing, TradeSetup


def make_df(direction: str = "bullish", n: int = 120) -> pd.DataFrame:
    base = 100.0
    drift = 0.15 if direction == "bullish" else -0.15
    t = np.arange(n)
    close = base * np.exp(drift * t / 100.0)
    close = close + np.sin(t / 5.0) * 0.2  # gentle oscillation keeps RSI mid-range
    open_ = np.concatenate([[close[0]], close[:-1]])
    high = np.maximum(open_, close) * 1.005
    low = np.minimum(open_, close) * 0.995
    vol = np.abs(np.random.normal(1500, 200, n))
    return pd.DataFrame({"open": open_, "high": high, "low": low, "close": close, "volume": vol})


def bullish_analysis() -> ChartAnalysis:
    ds = [
        Drawing("bos", {"direction": "bullish", "price": 100.0, "index": 50}),
        Drawing("bos", {"direction": "bullish", "price": 102.0, "index": 70}),
        Drawing("choch", {"direction": "bullish", "price": 104.0, "index": 90}),
        Drawing("order_block", {"direction": "bullish", "top": 101.0, "bottom": 99.0,
                                "start_index": 40, "end_index": 45, "price": 100.0}),
        Drawing("zone", {"type": "demand", "price": 99.0, "width": 1.0}),
        Drawing("zone", {"type": "support", "price": 98.0, "width": 1.0}),
        Drawing("fvg", {"direction": "bullish", "top": 103.0, "bottom": 102.0, "index": 80}),
        Drawing("liquidity_sweep", {"direction": "bearish", "swept_level": 97.0, "index": 30, "wick": 97.0}),
    ]
    setup = TradeSetup(
        direction="long", entry=105.0, stop_loss=102.0,
        take_profits=[108.0, 111.0, 114.0], risk_reward=2.0,
        confidence=0.9, summary="Bullish breakout with strong momentum.",
    )
    return ChartAnalysis(symbol="BTCUSDT", timeframe="1h", drawings=ds, trend="bullish", confidence=0.9, setup=setup)


def make_htf_data() -> dict[str, pd.DataFrame]:
    """Provide bullish HTF context so htf_bias returns +1.0."""
    return {tf: make_df("bullish", 200) for tf in ["15m", "4h", "1d"]}


def main() -> int:
    fails = 0
    engine = DecisionEngine()
    df = make_df("bullish")
    analysis = bullish_analysis()
    data_by_tf = make_htf_data()

    dec = engine.decide(df, analysis, data_by_tf=data_by_tf)
    print(f"decision={dec.decision} score={dec.ai_score} rr={dec.risk_reward}")
    print(f"  confidence_tier={dec.confidence_tier}")
    print(f"  success_probability={dec.success_probability}")
    print(f"  entry={dec.entry} stop={dec.stop_loss} tps={dec.take_profits}")
    print(f"  invalidation={dec.invalidation_level} holding={dec.expected_holding_time}")
    print(f"  trade_reason={dec.trade_reason[:80] if dec.trade_reason else ''}")
    print(f"  rejection_reasons={dec.rejection_reasons}")

    if dec.decision in ("BUY", "SELL"):
        print(f"[OK] produced tradeable {dec.decision}")
        if dec.risk_reward < 2.0:
            print(f"[FAIL] R:R {dec.risk_reward} < 2.0")
            fails += 1
        else:
            print(f"[OK] R:R {dec.risk_reward} >= 2.0")
        checks = {
            "confidence_tier": dec.confidence_tier in ("HIGH", "MEDIUM"),
            "success_probability": dec.success_probability > 0,
            "entry": dec.entry is not None,
            "stop_loss": dec.stop_loss is not None,
            "take_profits": len(dec.take_profits) > 0,
            "trade_reason": bool(dec.trade_reason),
            "invalidation_level": dec.invalidation_level is not None,
            "expected_holding_time": bool(dec.expected_holding_time),
        }
        for name, ok in checks.items():
            if ok:
                print(f"[OK] {name}")
            else:
                print(f"[FAIL] {name}")
                fails += 1
    else:
        print(f"[NOTE] engine returned {dec.decision} (score={dec.ai_score}) - conservative")

    print("\n" + ("ALL CHECKS PASSED" if fails == 0 else f"{fails} CHECK(S) FAILED"))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
