"""Inspect why is_market_supported returns False and whether load_markets works."""
import sys, time
sys.path.insert(0, "d:/AI-Trading-Assistant")
from data.market_data import MarketDataProvider

p = MarketDataProvider(exchange_name="binance", use_demo_data=False)
t0 = time.time()
try:
    m = p.exchange.load_markets()
    print("load_markets OK in", round(time.time()-t0,2), "s, count:", len(m))
    has = "BTCUSDT" in m
    print("BTCUSDT in markets:", has)
    if has:
        print("market id:", m["BTCUSDT"].get("id"))
except Exception as e:
    print("load_markets ERROR:", type(e).__name__, e, "in", round(time.time()-t0,2), "s")
print("is_supported:", p._is_market_supported("BTCUSDT"))
