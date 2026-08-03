# AI Trading Assistant

A production-ready, modular Python trading assistant for BTCUSDT, ETHUSDT, XRPUSDT, and XAUUSD. It combines market data ingestion, market structure analysis, technical indicators, signal generation, paper trading, SQLite-backed trade journaling, performance reporting, live-streaming support, and Docker packaging.

## Features

- Live Binance WebSocket support for real-time kline updates
- Market structure detection with swing highs/lows, BOS, CHOCH, and support/resistance concepts
- Technical signals using RSI, EMA20, EMA50, volume analysis, liquidity sweeps, and order blocks
- Non-repainting trade generation with explicit explanation text
- Paper trading with simulated order execution
- SQLite trade journal for persistent trade history
- HTML performance dashboard for recent performance metrics
- Docker and Docker Compose support for repeatable deployment

## Project structure

- data: market data, journal, and streaming modules
- indicators: technical and market structure analysis
- signals: trade generation and signal models
- strategy: trading logic, risk management, and paper trading
- telegram: Telegram alert delivery
- ai: explanation engine
- dashboard: performance reporting
- tests: automated verification

## Requirements

- Python 3.11+
- Open-source libraries listed in requirements.txt

## Installation

```bash
python -m pip install -r requirements.txt
```

## Configuration

Copy .env.example to .env and adjust the variables as needed:

```bash
copy .env.example .env
```

Key settings:
- USE_DEMO_DATA=true to run without live exchange access
- TELEGRAM_ENABLED=true and TELEGRAM_TOKEN/TELEGRAM_CHAT_ID to enable alerts
- RISK_PER_TRADE controls per-trade risk sizing

## Running the assistant

Demo mode:

```bash
python main.py --mode demo --symbol BTCUSDT --timeframe 1h
```

Paper-trading/live mode:

```bash
python main.py --mode paper --symbol BTCUSDT --timeframe 1h --duration 10
```

## Running tests

```bash
python -m pytest -q
```

## Docker

Build and run the container:

```bash
docker compose up --build
```

The dashboard is written to reports/performance_dashboard.html and the journal is stored in data/trades.sqlite.
