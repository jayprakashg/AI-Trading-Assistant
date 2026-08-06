"""Phase 10 verification: confirm /api/chart-analysis includes the decision object,
all existing APIs return 200, and validate the decision payload structure."""

from __future__ import annotations

import importlib
import os
import sys

os.environ["USE_DEMO_DATA"] = "true"
import config.settings as settings_mod
importlib.reload(settings_mod)

import webapp
importlib.reload(webapp)
webapp._assistant = None

from fastapi.testclient import TestClient

DECISION_KEYS = {
    "decision",
    "ai_score",
    "confidence_tier",
    "success_probability",
    "entry",
    "stop_loss",
    "take_profits",
    "risk_reward",
    "trade_reason",
    "invalidation_level",
    "expected_holding_time",
    "rejection_reasons",
}

ENDPOINTS = [
    ("GET", "/api/settings", {}),
    ("GET", "/api/market-prices", {"symbol": "BTCUSDT", "timeframe": "1h", "limit": 2}),
    ("GET", "/api/signal", {"symbol": "BTCUSDT", "timeframe": "1h"}),
    ("GET", "/api/explanation", {"symbol": "BTCUSDT", "timeframe": "1h"}),
    ("GET", "/api/trades", {"limit": 10}),
    ("GET", "/api/summary", {}),
    ("GET", "/api/telegram-status", {}),
    ("GET", "/api/report", {}),
    ("GET", "/api/chart-analysis", {"symbol": "BTCUSDT", "timeframe": "1h", "limit": 300}),
]


def main() -> int:
    fails = 0
    with TestClient(webapp.app) as client:
        # 1. Verify all existing APIs return 200.
        for method, path, params in ENDPOINTS:
            resp = client.get(path, params=params)
            status = "OK" if resp.status_code == 200 else "FAIL"
            if resp.status_code != 200:
                fails += 1
            print(f"[{status}] GET {path} -> {resp.status_code}")

        # 2. Verify chart-analysis includes the decision object.
        resp = client.get(
            "/api/chart-analysis",
            params={"symbol": "BTCUSDT", "timeframe": "1h", "limit": 300},
        )
        payload = resp.json()
        decision = payload.get("decision")
        if decision is None:
            print("[FAIL] /api/chart-analysis missing 'decision' key")
            fails += 1
        else:
            missing = DECISION_KEYS - set(decision.keys())
            if missing:
                print(f"[FAIL] decision missing keys: {sorted(missing)}")
                fails += 1
            else:
                print("[OK] decision object present with all required keys")
                print(f"      decision={decision['decision']}")
                print(f"      ai_score={decision['ai_score']}")
                print(f"      confidence_tier={decision['confidence_tier']}")
                print(f"      success_probability={decision['success_probability']}")
                print(f"      entry={decision['entry']} stop_loss={decision['stop_loss']}")
                print(f"      take_profits={decision['take_profits']}")
                print(f"      risk_reward={decision['risk_reward']}")
                print(f"      trade_reason={decision['trade_reason'][:60]}...")
                print(f"      invalidation_level={decision['invalidation_level']}")
                print(f"      expected_holding_time={decision['expected_holding_time']}")
                print(f"      rejection_reasons={len(decision['rejection_reasons'])}")

        # 3. Validate decision invariants.
        if decision and decision["decision"] in ("BUY", "SELL"):
            rr = float(decision["risk_reward"])
            if rr < 2.0:
                print(f"[FAIL] tradeable decision has R:R {rr} < 2.0")
                fails += 1
            else:
                print(f"[OK] tradeable decision R:R = {rr} >= 2.0")
            if not decision.get("entry") or not decision.get("stop_loss"):
                print("[FAIL] tradeable decision missing entry/stop_loss")
                fails += 1
            else:
                print("[OK] tradeable decision has entry/stop_loss")
            if not decision.get("trade_reason"):
                print("[FAIL] tradeable decision missing trade_reason")
                fails += 1
            else:
                print("[OK] tradeable decision has trade_reason")

    print("\n" + ("ALL CHECKS PASSED" if fails == 0 else f"{fails} CHECK(S) FAILED"))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
