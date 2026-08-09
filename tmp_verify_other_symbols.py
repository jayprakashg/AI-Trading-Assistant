"""Verify LIVE/DEMO consistency for ETH, XRP, XAUUSD across timeframes."""
import logging
import sys

logging.basicConfig(level=logging.INFO, stream=sys.stdout, format="%(message)s")

from data.market_data import MarketDataProvider

provider = MarketDataProvider()
TFS = ["15m", "1h", "4h", "1d"]

for symbol in ["ETHUSDT", "XRPUSDT", "XAUUSD"]:
    print("=" * 60)
    print(f"Symbol: {symbol}")
    print("=" * 60)
    results = {}
    for tf in TFS:
        source, df, tick = provider.get_market_snapshot(symbol, tf, limit=5)
        last_close = float(df["close"].iloc[-1]) if not df.empty else None
        live_price = (tick or {}).get("price")
        results[tf] = (source, last_close, live_price)
        print(f"  {symbol} {tf:>4} -> DATA_SOURCE={source} HIST_LAST_CLOSE={last_close} LIVE_PRICE={live_price}")
    sources = {r[0] for r in results.values()}
    status = "PASS" if len(sources) == 1 else "FAIL"
    print(f"  -> Distinct sources: {sources} [{status}]")
