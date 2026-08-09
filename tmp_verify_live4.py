"""Check actual market key format for BTC."""
import sys
sys.path.insert(0, "d:/AI-Trading-Assistant")
from data.market_data import MarketDataProvider

p = MarketDataProvider(exchange_name="binance", use_demo_data=False)
m = p.exchange.load_markets()
# Find keys containing BTC
keys = [k for k in m.keys() if "BTC" in k.upper()]
print("BTC-like keys sample:", keys[:10])
print("'BTC/USDT' in markets:", "BTC/USDT" in m)
print("'BTCUSDT' in markets:", "BTCUSDT" in m)
print("len:", len(m))
