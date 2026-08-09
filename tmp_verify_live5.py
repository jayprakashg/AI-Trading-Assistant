"""Verify the fixed market data provider serves real live data."""
import sys
sys.path.insert(0, "d:/AI-Trading-Assistant")
from data.market_data import MarketDataProvider

p = MarketDataProvider(exchange_name="binance", use_demo_data=False)
print("data_source:", p.data_source)
print("BTCUSDT supported:", p._is_market_supported("BTCUSDT"))
print("ETHUSDT supported:", p._is_market_supported("ETHUSDT"))
print("XAUUSD supported:", p._is_market_supported("XAUUSD"))
print("XRPUSDT supported:", p._is_market_supported("XRPUSDT"))

df = p.fetch_ohlcv("BTCUSDT", "15m", 5)
print("fetch_ohlcv rows:", len(df))
print("index dtype:", df.index.dtype)
print("last index:", df.index[-1])
print("last close:", float(df['close'].iloc[-1]))

print("\n=== fetch_live_tick x3 (real live forming candle) ===")
import time
for i in range(3):
    t = p.fetch_live_tick("BTCUSDT", "15m")
    print(f"[{i}] price={t['price']:.2f} ts={t['timestamp']} source={t['source']} "
          f"o={t['open']:.2f} h={t['high']:.2f} l={t['low']:.2f} c={t['close']:.2f}")
    if i < 2:
        time.sleep(2)
