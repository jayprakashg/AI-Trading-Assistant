"""Direct Binance connectivity probe with longer timeout."""
import ccxt
import time

for timeout in (5000, 10000, 20000):
    try:
        ex = ccxt.binance({"timeout": timeout, "enableRateLimit": True})
        t0 = time.time()
        ticker = ex.fetch_ticker("BTC/USDT")
        dt = time.time() - t0
        price = ticker.get("last")
        print(f"timeout={timeout}ms OK in {dt:.1f}s price={price}")
        break
    except Exception as exc:
        print(f"timeout={timeout}ms FAILED after {time.time()-t0:.1f}s: {type(exc).__name__}: {exc}")
