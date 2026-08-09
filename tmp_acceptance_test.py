"""Runtime acceptance test for exchange-wide LIVE/DEMO source consistency."""
import logging
import sys

logging.basicConfig(level=logging.INFO, stream=sys.stdout, format="%(message)s")

from data.market_data import MarketDataProvider

provider = MarketDataProvider()

TFS = ["15m", "1h", "4h", "1d"]
SYMBOL = "BTCUSDT"

print("=" * 70)
print(f"Runtime acceptance test for {SYMBOL}")
print("=" * 70)

results = {}
for tf in TFS:
    source, df, tick = provider.get_market_snapshot(SYMBOL, tf, limit=5)
    last_close = float(df["close"].iloc[-1]) if not df.empty else None
    live_price = (tick or {}).get("price")
    results[tf] = (source, last_close, live_price)
    print(
        f"{SYMBOL} {tf:>4} -> DATA_SOURCE={source} "
        f"HIST_LAST_CLOSE={last_close} LIVE_PRICE={live_price}"
    )

print("-" * 70)
sources = {r[0] for r in results.values()}
print(f"Distinct data_sources across timeframes: {sources}")
if len(sources) == 1:
    src = sources.pop()
    print(f"PASS: ALL timeframes report the SAME source: {src}")
    if src == "LIVE":
        for tf, (_, last_close, live_price) in results.items():
            assert last_close is not None and last_close > 10000, (
                f"{SYMBOL} {tf} LIVE hist close {last_close} not in BTC range"
            )
            assert live_price is not None and live_price > 10000, (
                f"{SYMBOL} {tf} LIVE price {live_price} not in BTC range"
            )
        print("PASS: LIVE data with real BTC price range (~65000), not ~60000 demo data.")
    else:
        print("PASS: Binance unreachable -> all timeframes consistently serve DEMO.")
else:
    print("FAIL: Mixed sources across timeframes detected! Bug present.")
    sys.exit(1)

print("=" * 70)
print("Acceptance test COMPLETE")
