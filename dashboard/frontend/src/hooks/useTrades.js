import { useMemo } from 'react';
import { useApi } from './useApi';
import { fetchTrades } from '../services/api';

/**
 * Hook that loads trades and derives analytics metrics client-side
 * from the existing /api/trades data (no backend changes).
 */
export function useTrades(limit = 200) {
  const { data: trades, loading, error, refetch } = useApi(fetchTrades, [limit], {
    deps: [limit],
  });

  const analytics = useMemo(() => {
    const all = trades || [];
    const closed = all.filter((t) => t.pnl != null);

    const wins = closed.filter((t) => t.pnl > 0);
    const losses = closed.filter((t) => t.pnl < 0);
    const winRate = closed.length ? (wins.length / closed.length) * 100 : 0;

    const totalPnl = closed.reduce((s, t) => s + Number(t.pnl || 0), 0);
    const avgPnl = closed.length ? totalPnl / closed.length : 0;
    const best = closed.length ? Math.max(...closed.map((t) => Number(t.pnl))) : 0;
    const worst = closed.length ? Math.min(...closed.map((t) => Number(t.pnl))) : 0;

    // Equity curve (cumulative PnL in trade order)
    let running = 0;
    const equity = closed.map((t) => {
      running += Number(t.pnl || 0);
      return { name: String(t.id), pnl: running, trade: t.id };
    });

    // Daily PnL
    const dailyMap = new Map();
    closed.forEach((t) => {
      const day = (t.closed_at || t.opened_at || '').slice(0, 10) || 'unknown';
      dailyMap.set(day, (dailyMap.get(day) || 0) + Number(t.pnl || 0));
    });
    const dailyPnl = [...dailyMap.entries()].map(([name, value]) => ({ name, value }));

    // Monthly PnL
    const monthlyMap = new Map();
    closed.forEach((t) => {
      const month = (t.closed_at || t.opened_at || '').slice(0, 7) || 'unknown';
      monthlyMap.set(month, (monthlyMap.get(month) || 0) + Number(t.pnl || 0));
    });
    const monthlyPnl = [...monthlyMap.entries()].map(([name, value]) => ({ name, value }));

    // Trade distribution (by symbol)
    const symbolMap = new Map();
    closed.forEach((t) => {
      symbolMap.set(t.symbol, (symbolMap.get(t.symbol) || 0) + 1);
    });
    const distribution = [...symbolMap.entries()].map(([name, value]) => ({ name, value }));

    // Drawdown from equity curve
    let peak = -Infinity;
    let maxDrawdown = 0;
    equity.forEach((point) => {
      peak = Math.max(peak, point.pnl);
      maxDrawdown = Math.max(maxDrawdown, peak - point.pnl);
    });

    const profitFactor = losses.length
      ? wins.reduce((s, t) => s + Number(t.pnl || 0), 0) /
        Math.abs(losses.reduce((s, t) => s + Number(t.pnl || 0), 0))
      : wins.length
      ? Infinity
      : 0;

    return {
      totalTrades: all.length,
      closedTrades: closed.length,
      wins: wins.length,
      losses: losses.length,
      winRate,
      totalPnl,
      avgPnl,
      best,
      worst,
      equity,
      dailyPnl,
      monthlyPnl,
      distribution,
      maxDrawdown,
      profitFactor,
      longTrades: all.filter((t) => (t.direction || '').toLowerCase() === 'long').length,
      shortTrades: all.filter((t) => (t.direction || '').toLowerCase() === 'short').length,
    };
  }, [trades]);

  return { trades: trades || [], loading, error, analytics, refetch };
}
