"""Risk management helpers for stop, target, and position sizing calculations."""

from __future__ import annotations

from typing import Optional

import pandas as pd


class RiskManager:
    """Defines risk-based trade parameters without repainting."""

    def __init__(self, risk_per_trade: float = 0.01, max_position_size: float = 0.05, atr_stop_multiplier: float = 1.5, reward_risk_ratio: float = 2.0) -> None:
        """Initialize the risk profile for the strategy."""
        self.risk_per_trade = risk_per_trade
        self.max_position_size = max_position_size
        self.atr_stop_multiplier = atr_stop_multiplier
        self.reward_risk_ratio = reward_risk_ratio

    def calculate_stop_loss(self, df: pd.DataFrame, direction: str) -> float:
        """Calculate a stop loss from recent swing levels (backward compatible)."""
        recent_low = float(df["low"].tail(5).min())
        recent_high = float(df["high"].tail(5).max())
        if direction == "long":
            return recent_low
        return recent_high

    def calculate_atr_stop_loss(self, entry_price: float, direction: str, atr: float) -> float:
        """Calculate an ATR-based stop loss: SL = entry -/+ (ATR * multiplier)."""
        if atr is None or atr <= 0:
            return self.calculate_stop_loss(pd.DataFrame({"low": [entry_price * 0.98], "high": [entry_price * 1.02]}), direction)
        distance = atr * self.atr_stop_multiplier
        if direction == "long":
            return round(entry_price - distance, 2)
        return round(entry_price + distance, 2)

    def calculate_take_profit(self, entry_price: float, stop_loss: float, direction: str) -> float:
        """Calculate a take-profit target based on a configurable risk-reward ratio."""
        risk = abs(entry_price - stop_loss)
        target_distance = risk * self.reward_risk_ratio
        if direction == "long":
            return round(entry_price + target_distance, 2)
        return round(entry_price - target_distance, 2)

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

    def calculate_position_size_atr(self, balance: float, entry_price: float, stop_loss: float, atr: Optional[float] = None) -> float:
        """Estimate a volatility-aware position size using the ATR stop distance."""
        risk_distance = abs(entry_price - stop_loss)
        if atr is not None and atr > 0 and risk_distance < atr * self.atr_stop_multiplier:
            risk_distance = atr * self.atr_stop_multiplier
        risk_amount = balance * self.risk_per_trade
        size = risk_amount / risk_distance if risk_distance > 0 else 0.0
        return round(min(size, balance * self.max_position_size), 2)

    def calculate_fibonacci_retracement(self, high: float, low: float, ratio: float) -> float:
        """Return a Fibonacci retracement level within a swing range.

        ``ratio`` is the retracement fraction (e.g. 0.618) measured from the
        swing low toward the swing high for an up-swing, or from the swing high
        toward the swing low for a down-swing.
        """
        if high <= low:
            return low
        return round(high - (high - low) * ratio, 6)

    def calculate_fibonacci_golden_zone(self, high: float, low: float) -> tuple:
        """Return the (lower, upper) bounds of the 0.618-0.786 golden zone."""
        if high <= low:
            return (low, high)
        lower = self.calculate_fibonacci_retracement(high, low, 0.786)
        upper = self.calculate_fibonacci_retracement(high, low, 0.618)
        return (min(lower, upper), max(lower, upper))

    def calculate_take_profit_at_rr(self, entry_price: float, stop_loss: float, direction: str, rr_ratio: float = 2.0) -> float:
        """Calculate a take-profit target at a configurable risk-reward ratio."""
        risk = abs(entry_price - stop_loss)
        target_distance = risk * max(rr_ratio, 1.0)
        if direction == "long":
            return round(entry_price + target_distance, 2)
        return round(entry_price - target_distance, 2)
