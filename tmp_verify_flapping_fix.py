"""Runtime verification: BTCUSDT 15m and 1h must NEVER alternate LIVE/DEMO.

Repeatedly fetches get_market_snapshot for both timeframes and asserts the
data_source is stable (no DEMO <-> LIVE flapping at the same candle timestamp).
"""
import logging
import time

from data.market_data import MarketDataProvider

logging.basicConfig(level=logging.INFO)

provider = MarketDataProvider(exchange_name="binance", use_demo_data=False)

results = {}
transitions = {"LIVE": {"LIVE": 0, "DEMO": 0}, "DEMO": {"LIVE": 0, "DEMO": 0}}
last = {"15m": None, "1h": None}
flaps = []

for i in range(20):
    for tf in ("15m", "1h"):
        source, df, tick = provider.get_market_snapshot(symbol="BTCUSDT", timeframe=tf, limit=120)
        rel = results.setdefault(tf, {})
        rel[source] = rel.get(source, 0) + 1
        if last[tf] is not None and last[tf] != source:
            flaps.append((i, tf, last[tf], source))
        transitions[last[tf] if last[tf] else source][source] = transitions.get(
            last[tf] if last[tf] else source, {}
        ).get(source, 0) + 1
        last[tf] = source
        print(f"iter={i} tf={tf} source={source} last_close={df['close'].iloc[-1]:.2f} live_price={tick['price']:.2f}")
    time.sleep(0.2)

print("\n--- SUMMARY ---")
for tf, rel in results.items():
    print(f"{tf}: {rel}")
print(f"FLAPS (source alternations): {len(flaps)}")
for f in flaps:
    print("  flap:", f)

# Acceptance: for each timeframe, data_source must be stable (all LIVE while Binance up).
ok = True
for tf, rel in results.items():
    if "LIVE" in rel and "DEMO" in rel:
        ok = False
        print(f"FAIL: {tf} mixed sources {rel}")
    elif "LIVE" not in rel and "DEMO" not in rel:
        ok = False
        print(f"FAIL: {tf} no data {rel}")
if not ok or flaps:
    print("\nRESULT: FAIL (flapping detected)")
else:
    print("\nRESULT: PASS (no LIVE/DEMO flapping)")
