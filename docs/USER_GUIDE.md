# AI Trading Assistant v1.0 User Guide

## Overview
AI Trading Assistant is a modular Python application for analyzing market data, generating trade signals, and running paper trading simulations. It supports demo data, live Binance WebSocket streams, and optional Telegram alerts.

## System requirements
- Python 3.11+
- Internet access for live Binance data and Telegram alerts
- A virtual environment is recommended

## Installation
1. Create and activate a virtual environment:
   ```bash
   python -m venv .venv
   .venv\Scripts\activate
   ```
2. Install dependencies:
   ```bash
   python -m pip install --upgrade pip
   python -m pip install -r requirements.txt
   ```
3. Copy the sample environment file and adjust values:
   ```bash
   copy .env.example .env
   ```

## Configuration
Edit the .env file with your preferred settings:
- USE_DEMO_DATA=true for offline demo runs
- TELEGRAM_ENABLED=true and your Telegram token/chat ID for alerts
- RISK_PER_TRADE sets the risk per trade

## Running the assistant
### Demo mode
```bash
python main.py --mode demo --symbol BTCUSDT --timeframe 1h
```

### Paper trading mode
```bash
python main.py --mode paper --symbol BTCUSDT --timeframe 1h --duration 10
```

### Live mode
```bash
python main.py --mode live --symbol BTCUSDT --timeframe 1h --duration 10
```

## Outputs
- Trade journal: data/trades.sqlite
- Dashboard report: reports/performance_dashboard.html
- Runtime log: logs/trading.log

## Docker
```bash
docker compose up --build
```
