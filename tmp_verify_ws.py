"""Verify the WebSocket endpoint stays connected and streams signal updates."""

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


def main() -> int:
    fails = 0
    with TestClient(webapp.app) as client:
        print("[TEST] Connecting to /ws/signals ...")
        with client.websocket_connect("/ws/signals?symbol=BTCUSDT&timeframe=1h") as ws:
            print("[OK] WebSocket connected")
            # Receive at least one signal_update.
            data = ws.receive_json()
            if data.get("type") != "signal_update":
                print(f"[FAIL] expected type 'signal_update', got {data.get('type')}")
                fails += 1
            else:
                payload = data.get("data", {})
                print("[OK] received signal_update")
                print(f"      symbol={payload.get('symbol')} timeframe={payload.get('timeframe')}")
                print(f"      price={payload.get('price')}")
                print(f"      has signal={payload.get('signal') is not None}")
                print(f"      has explanation={bool(payload.get('explanation'))}")
                print(f"      summary keys={list((payload.get('summary') or {}).keys())}")
            # Receive a second update to confirm the stream stays alive.
            data2 = ws.receive_json()
            if data2.get("type") != "signal_update":
                print(f"[FAIL] stream did not stay alive, got {data2.get('type')}")
                fails += 1
            else:
                print("[OK] WebSocket stream stayed connected (2 updates received)")
        print("[OK] WebSocket closed cleanly")

    print("\n" + ("ALL CHECKS PASSED" if fails == 0 else f"{fails} CHECK(S) FAILED"))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
