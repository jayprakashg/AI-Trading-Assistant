import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import {
  FiBookOpen,
  FiDollarSign,
  FiAward,
  FiActivity,
  FiTrendingUp,
  FiLayout,
} from 'react-icons/fi';
import { useWebSocket } from '../hooks/useWebSocket';
import { useApi } from '../hooks/useApi';
import { fetchSignal, fetchMarketPrices } from '../services/api';
import { useTrades } from '../hooks/useTrades';
import PageHeader from '../components/ui/PageHeader';
import MarketCard from '../components/dashboard/MarketCard';
import StatCard from '../components/dashboard/StatCard';
import QuickActions from '../components/dashboard/QuickActions';
import PortfolioSummary from '../components/dashboard/PortfolioSummary';
import PerformanceOverview from '../components/dashboard/PerformanceOverview';
import AIScoreSummary from '../components/dashboard/AIScoreSummary';
import TradeTable from '../components/trade/TradeTable';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { getMarketMeta } from '../utils/marketMeta';
import { useToast } from '../context/ToastContext';

/**
 * Executive overview dashboard.
 * Purpose-built as a non-trading overview screen — no candlestick chart lives here.
 */
export default function Dashboard() {
  const { selectedSymbol, selectedTimeframe, settings } = useOutletContext();
  const { success } = useToast();
  const navigate = useNavigate();

  // Live signal stream (used for AI score summary only).
  const [live, setLive] = useState(null);
  const { status } = useWebSocket({
    symbol: selectedSymbol,
    timeframe: selectedTimeframe,
    onMessage: setLive,
  });

  // Initial REST signal.
  const { data: restSignal, loading: signalLoading } = useApi(
    fetchSignal,
    [selectedSymbol, selectedTimeframe],
    { deps: [selectedSymbol, selectedTimeframe] }
  );

  // Market prices for the overview cards.
  const symbols = settings?.symbols || ['BTCUSDT', 'ETHUSDT', 'XRPUSDT', 'XAUUSD'];
  const [marketPrices, setMarketPrices] = useState({});
  const [pricesLoading, setPricesLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setPricesLoading(true);
    Promise.all(
      symbols.map(async (sym) => {
        try {
          const data = await fetchMarketPrices(sym, selectedTimeframe, 2);
          return { sym, price: data?.price, candles: data?.candles || [] };
        } catch {
          return { sym, price: null, candles: [] };
        }
      })
    ).then((results) => {
      if (!active) return;
      const map = {};
      results.forEach((r) => {
        map[r.sym] = r;
      });
      setMarketPrices(map);
      setPricesLoading(false);
    });
    return () => {
      active = false;
    };
  }, [symbols, selectedTimeframe]);

  const changeMap = useMemo(() => {
    const map = {};
    Object.entries(marketPrices).forEach(([sym, data]) => {
      const candles = data?.candles || [];
      if (candles.length >= 2) {
        const first = Number(candles[0]?.close);
        const last = Number(candles[candles.length - 1]?.close);
        if (first && last) {
          map[sym] = ((last - first) / first) * 100;
        }
      }
    });
    return map;
  }, [marketPrices]);

  // Trades for history + analytics.
  const { trades, loading: tradesLoading, analytics } = useTrades(100);

  const signal = useMemo(() => live?.signal || restSignal?.signal || null, [live, restSignal]);
  const explanation = useMemo(
    () =>
      live?.explanation ||
      restSignal?.explanation ||
      'No actionable trade signal was generated.',
    [live, restSignal]
  );

  // Open trades = trades with status 'open'.
  const openTrades = useMemo(
    () => (trades || []).filter((t) => (t.status || '').toLowerCase() === 'open').length,
    [trades]
  );

  // Today's P&L from trades closed today.
  const todaysPnl = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return (trades || [])
      .filter((t) => t.pnl != null && (t.closed_at || '').slice(0, 10) === today)
      .reduce((s, t) => s + Number(t.pnl || 0), 0);
  }, [trades]);

  const handleMarketClick = useCallback(
    (symbol) => {
      success(`Switched to ${getMarketMeta(symbol).name}. Use the top selector to change pair.`);
    },
    [success]
  );

const handleAnalyze = useCallback(() => {
    success('Opening Markets trading workspace for analysis…');
    navigate('/markets');
  }, [success, navigate]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Dashboard"
        subtitle="High-level overview of portfolio performance, live market status, and AI signals."
      />

      {/* Top stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Trades"
          value={formatNumber(analytics.totalTrades, 0)}
          icon={<FiBookOpen size={20} />}
          delay={0}
        />
        <StatCard
          label="Open Trades"
          value={formatNumber(openTrades, 0)}
          icon={<FiTrendingUp size={20} />}
          trend={openTrades > 0 ? 'positive' : 'neutral'}
          delay={0.05}
        />
        <StatCard
          label="Today's P&L"
          value={formatCurrency(todaysPnl)}
          icon={<FiDollarSign size={20} />}
          trend={todaysPnl >= 0 ? 'positive' : 'negative'}
          delay={0.1}
        />
        <StatCard
          label="Win Rate"
          value={`${formatNumber(analytics.winRate, 1)}%`}
          icon={<FiAward size={20} />}
          trend={analytics.winRate >= 50 ? 'positive' : 'negative'}
          delay={0.15}
        />
      </div>

      {/* AI + Live status */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2">
          <AIScoreSummary signal={signal} explanation={explanation} loading={signalLoading && !live} />
        </div>
        <PortfolioSummary analytics={analytics} />
      </div>

      {/* Live market status */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <FiActivity className="text-primary" size={18} />
          <h2 className="text-lg font-semibold text-white">Live Market Status</h2>
          <span
            className={`ml-auto inline-flex items-center gap-1.5 text-xs font-semibold ${
              status === 'connected' ? 'text-buy' : status === 'connecting' ? 'text-warning' : 'text-sell'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                status === 'connected'
                  ? 'bg-buy animate-pulse'
                  : status === 'connecting'
                  ? 'bg-warning'
                  : 'bg-sell'
              }`}
            />
            {status === 'connected' ? 'Connected' : status === 'connecting' ? 'Connecting' : 'Offline'}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {symbols.map((sym, i) => (
            <MarketCard
              key={sym}
              symbol={sym}
              price={marketPrices[sym]?.price}
              change24h={changeMap[sym] ?? 0}
              delay={i * 0.05}
              onClick={() => handleMarketClick(sym)}
            />
          ))}
        </div>
      </div>

      {/* Performance + Recent trades */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2">
          <PerformanceOverview analytics={analytics} />
        </div>
        <div className="xl:col-span-1">
          <div className="card">
            <div className="p-5">
              <div className="flex items-center gap-2 mb-5">
                <FiLayout size={18} className="text-primary" />
                <h3 className="text-base font-semibold text-white">Recent Signals</h3>
              </div>
              <AIScoreSummary
                signal={signal}
                explanation={explanation}
                loading={signalLoading && !live}
                compact
              />
            </div>
          </div>
        </div>
      </div>

      {/* Recent trades */}
      <div className="card">
        <div className="p-5">
          <div className="flex items-center gap-2">
            <FiBookOpen size={18} className="text-primary" />
            <h3 className="text-base font-semibold text-white">Recent Trades</h3>
          </div>
        </div>
        <div className="px-5 pb-5">
          <TradeTable trades={trades} loading={tradesLoading} pageSize={6} showSearch={false} compact />
        </div>
      </div>

      {/* Quick actions */}
      <QuickActions onAnalyze={handleAnalyze} />
    </div>
  );
}
