# TODO: Fix API blocking and network timeout handling

## Steps
- [x] 1. Analyze the codebase and identify the blocking issue
- [x] 2. Present plan and get approval
- [x] 3. Fix `data/market_data.py` to use a persistent executor (shutdown(wait=False)) to avoid blocking on timed-out threads
- [x] 4. On Binance timeout/network failure, fall back to demo data instead of hanging/raising
- [x] 5. Verify all network requests have 5-second timeouts
- [x] 6. Verify `/docs`, `/openapi.json`, `/api/signal`, `/api/market-prices` return within 2 seconds
- [x] 7. Run all tests and ensure they pass (16 passed)
- [x] 8. Commit changes with message "Fix API blocking and network timeout handling"
