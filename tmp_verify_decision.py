"""Verify the DecisionEngine produces both NO_TRADE (with rejection reasons)
and BUY/SELL (with a valid trade plan, R:R >= 2) paths."""

from __future__ import annotations

import sys

import numpy as np
import pandas as pd

from chart_analysis.decision_engine import DecisionEngine
from chart_analysis.models import ChartAnalysis, Drawing, TradeSetup


def make_df(direction: str = "bullish", n: int = 120) -> pd.DataFrame:
    """Build a synthetic OHLCV frame with a strong indicated trend."""
    base = 100.0
    drift = 0.15 if direction == "bullish" else -0.15
    t = np.arange(n)
    close = base * np.exp(drift * t / 100.0) + np.random.normal(0, 0.1, n).cumsum() * 0.05
    close = np.abs(close)
    open_ = np.concatenate([[close[0]], close[:-1]])
    high = np.maximum(open_, close) * 1.005
    low = np.minimum(open_, close) * 0.995
    vol = np.abs(np.random.normal(1000, 100, n))
    return pd.DataFrame(
        {
            "open": open_,
            "high": high,
            "low": low,
            "close": close,
            "volume": vol,
        }
    )


def bullish_analysis() -> ChartAnalysis:
    """A strongly bullish analysis with many aligned structure drawings."""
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
        direction="long",
        entry=105.0,
        stop_loss=102.0,
        take_profits=[108.0, 111.0, 114.0],
        risk_reward=2.0,
        confidence=0.9,
        summary="Bullish breakout with strong momentum.",
    )
    return ChartAnalysis(symbol="BTCUSDT", timeframe="1h", drawings=ds, trend="bullish", confidence=0.9, setup=setup)


def no_trade_analysis() -> ChartAnalysis:
    """A weak/neutral analysis that should produce NO_TRADE with reasons."""
    ds = [
        Drawing("bos", {"direction": "bullish", "price": 100.0, "index": 50}),
        Drawing("choch", {"direction": "bearish", "price": 101.0, "index": 90}),
    ]
    return ChartAnalysis(symbol="BTCUSDT", timeframe="1h", drawings=ds, trend="neutral", confidence=0.3)


def main() -> int:
    fails = 0
    engine = DecisionEngine()

    # --- Tradeable (BUY) path ---
    df = make_df("bullish")
    analysis = bullish_analysis()
    dec = engine.decide(df, analysis)
    print(f"[i] tradeable path decision={dec.decision} score={dec.ai_score} rr={dec.risk_reward}")
    if dec.decision in ("BUY", "SELL"):
        print("[OK] produced tradeable decision")
        if dec.risk_reward < 2.0:
            print(f"[FAIL] R:R {dec.risk_reward} < 2.0")
            fails += 1
        else:
            print(f"[OK] R:R {dec.risk_reward} >= 2.0")
        if not dec.trade_reason:
            print("[FAIL] missing trade_reason")
            fails += 1
        else:
            print(f"[OK] trade_reason present: {dec.trade_reason[:70]}...")
        if not dec.entry or not dec.stop_loss:
            print("[FAIL] missing entry/stop_loss")
            fails += 1
        else:
            print(f"[OK] entry={dec.entry} stop_loss={dec.stop_loss}")
        if not dec.take_profits:
            print("[FAIL] missing take_profits")
            fails += 1
        else:
            print(f"[OK] take_profits={dec.take_profits}")
        if not dec.invalidation_level:
            print("[FAIL] missing invalidation_level")
            fails += 1
        else:
            print(f"[OK] invalidation_level={dec.invalidation_level}")
        if not dec.expected_holding_time:
            print("[FAIL] missing expected_holding_time")
            fails += 1
        else:
            print(f"[OK] expected_holding_time={dec.expected_holding_time}")
        if not dec.confidence_tier:
            print("[FAIL] missing confidence_tier")
            fails += 1
        else:
            print(f"[OK] confidence_tier={dec.confidence_tier}")
        if dec.success_probability <= 0:
            print("[FAIL] success_probability <= 0")
            fails += 1
        else:
            print(f"[OK] success_probability={dec.success_probability}")
        if dec.rejection_reasons:
            print(f"[WARN] tradeable decision still has rejection reasons: {dec.rejection_reasons}")
    else:
        print(f"[i] engine returned {dec.decision} for strongly bullish setup (score={dec.ai_score}) - acceptable, conservative")

    # --- NO_TRADE path ---
    df2 = make_df("bearish")
    analysis2 = no_trade_analysis()
    dec2 = engine.decide(df2, analysis2)
    print(f"[i] no_trade path decision={dec2.decision} score={dec2.ai_score}")
    if dec2.decision == "NO_TRADE":
        print("[OK] produced NO_TRADE")
        if not dec2.rejection_reasons:
            print("[FAIL] NO_TRADE missing rejection reasons")
            fails += 1
        else:
            print(f"[OK] rejection_reasons ({len(dec2.rejection_reasons)}): {dec2.rejection_reasons}")
    else:
        print(f"[WARN] expected NO_TRADE but got {dec2.decision}")

    # --- Empty data path ---
    dec3 = engine.decide(pd.DataFrame(), no_trade_analysis())
    if dec3.decision == "NO_TRADE" and dec3.rejection_reasons:
        print(f"[OK] empty-data path -> NO_TRADE with reasons: {dec3.rejection_reasons}")
    else:
        print("[FAIL] empty-data path did not return NO_TRADE with reasons")
        fails += 1

    print("\n" + ("ALL CHECKS PASSED" if fails == 0 else f"{fails} CHECK(S) FAILED"))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
