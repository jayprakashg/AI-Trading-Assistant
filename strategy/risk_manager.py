"""Risk management helpers for stop, target, and position sizing calculations."""

from __future__ import annotations

import pandas as pd


class RiskManager:
    """Defines risk-based trade parameters without repainting."""

    def __init__(self, risk_per_trade: float = 0.01, max_position_size: float = 0.05) -> None:
        """Initialize the risk profile for the strategy."""
        self.risk_per_trade = risk_per_trade
        self.max_position_size = max_position_size

    def calculate_stop_loss(self, df: pd.DataFrame, direction: str) -> float:
        """Calculate a stop loss from recent swing levels."""
        recent_low = float(df["low"].tail(5).min())
        recent_high = float(df["high"].tail(5).max())
        if direction == "long":
            return recent_low
        return recent_high

    def calculate_take_profit(self, entry_price: float, stop_loss: float, direction: str) -> float:
        """Calculate a take-profit target based on a simple risk-reward ratio."""
        risk = abs(entry_price - stop_loss)
        target_distance = risk * 2.0
        if direction == "long":
            return entry_price + target_distance
        return entry_price - target_distance

    def calculate_risk_reward(self, entry_price: float, stop_loss: float, take_profit: float) -> float:
        """Return the risk-reward ratio for a proposed trade."""
        risk = abs(entry_price - stop_loss)
        reward = abs(take_profit - entry_price)
        return round(reward / risk, 2) if risk > 0 else 0.0

    def calculate_position_size(self, balance: float, stop_loss: float, entry_price: float) -> float:
        """Estimate a position size based on account balance and risk constraints."""
        risk_amount = balance * self.risk_per_trade
        risk_distance = abs(entry_price - stop_loss)
        size = risk_amount / risk_distance if risk_distance > 0 else 0.0
        return round(min(size, balance * self.max_position_size), 2)
