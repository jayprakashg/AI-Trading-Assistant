"""Debug the per-component bias values to understand why the score is low."""

from __future__ import annotations

import numpy as np
import pandas as pd

from chart_analysis.decision_engine import DecisionEngine
from chart_analysis.models import ChartAnalysis, Drawing, TradeSetup


def make_df(direction: str = "bullish", n: int = 120) -> pd.DataFrame:
    base = 100.0
    drift = 0.15 if direction == "bullish" else -0.15
    t = np.arange(n)
    close = base * np.exp(drift * t / 100.0)
    close = close + np.sin(t / 5.0) * 0.2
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
    setup = TradeSetup(direction="long", entry=105.0, stop_loss=102.0,
                       take_profits=[108.0, 111.0, 114.0], risk_reward=2.0,
                       confidence=0.9, summary="Bullish breakout.")
    return ChartAnalysis(symbol="BTCUSDT", timeframe="1h", drawings=ds, trend="bullish", confidence=0.9, setup=setup)


def make_htf_data() -> dict[str, pd.DataFrame]:
    return {tf: make_df("bullish", 200) for tf in ["15m", "4h", "1d"]}


def main() -> None:
    engine = DecisionEngine()
    df = make_df("bullish")
    analysis = bullish_analysis()
    data_by_tf = make_htf_data()
    close = df["close"].astype(float)

    comp = {
        "htf": engine._htf_bias(data_by_tf),
        "trend": engine._ema_bias(close),
        "structure": engine._ratio_bias(*engine._structure_bias(analysis.drawings)),
        "zones": engine._zone_bias(analysis.drawings),
        "fvg": engine._fvg_bias(analysis.drawings),
        "liquidity": engine._liquidity_bias(analysis.drawings),
        "rsi": engine._rsi_bias(close),
        "volume": engine._volume_bias(df),
        "fib": engine._fib_bias(df, float(close.iloc[-1])),
    }
    for k, v in comp.items():
        print(f"{k:12s} = {v}")
    bull, bear = engine._aggregate(comp)
    print(f"bull_sub={bull} bear_sub={bear}")
    net = bull - bear
    score = (max(bull, bear) * (0.5 + 0.5 * net)) * 100
    print(f"net={net} score={round(score,1)}")


if __name__ == "__main__":
    main()
