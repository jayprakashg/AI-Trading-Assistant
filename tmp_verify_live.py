"""Temporary verification: is the backend hitting real Binance or demo data?"""
import sys
sys.path.insert(0, "d:/AI-Trading-Assistant")

from data.market_data import MarketDataProvider

print("=== Test 1: explicit LIVE provider ===")
p = MarketDataProvider(exchange_name="binance", use_demo_data=False)
print("data_source:", p.data_source)
try:
    supported = p._is_market_supported("BTCUSDT")
    print("BTCUSDT supported:", supported)
except Exception as e:
    print("is_market_supported error:", type(e).__name__, e)

try:
    df = p.fetch_ohlcv("BTCUSDT", "15m", 5)
    print("fetch_ohlcv rows:", len(df))
    print("index dtype:", df.index.dtype)
    print("last index:", df.index[-1])
    print("last close:", float(df['close'].iloc[-1]))
except Exception as e:
    print("fetch_ohlcv error:", type(e).__name__, e)
