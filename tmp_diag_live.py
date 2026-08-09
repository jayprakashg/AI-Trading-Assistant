"""Diagnose the live candle 503 issue end-to-end."""
import traceback
from data.market_data import MarketDataProvider

p = MarketDataProvider()
print("use_demo_data =", p.use_demo_data)
print("data_source   =", p.data_source)

try:
    df = p.fetch_ohlcv("BTCUSDT", "15m", 5)
    print("fetch_ohlcv OK rows =", len(df))
    print(df.tail(2))
except Exception:
    print("fetch_ohlcv FAILED")
    traceback.print_exc()

try:
    tick = p.fetch_live_tick("BTCUSDT", "15m")
    print("fetch_live_tick OK =", tick)
except Exception:
    print("fetch_live_tick FAILED")
    traceback.print_exc()
