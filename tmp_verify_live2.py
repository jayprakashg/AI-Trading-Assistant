"""Test real Binance OHLCV directly."""
import sys
sys.path.insert(0, "d:/AI-Trading-Assistant")
from data.market_data import MarketDataProvider

p = MarketDataProvider(exchange_name="binance", use_demo_data=False)
print("data_source:", p.data_source)
print("is_supported:", p._is_market_supported("BTCUSDT"))
try:
    raw = p._fetch_ohlcv_with_timeout("BTCUSDT", "15m", 5)
    print("raw type:", type(raw))
    print("raw:", raw)
except Exception as e:
    print("fetch timeout error:", type(e).__name__, e)
