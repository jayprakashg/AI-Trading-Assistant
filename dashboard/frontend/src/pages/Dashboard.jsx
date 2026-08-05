import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { FiTrendingUp, FiDollarSign, FiAward, FiActivity, FiBookOpen } from 'react-icons/fi';
import { useWebSocket } from '../hooks/useWebSocket';
import { useApi } from '../hooks/useApi';
import { fetchSignal, fetchMarketPrices } from '../services/api';
import PageHeader from '../components/ui/PageHeader';
import MarketCard from '../components/dashboard/MarketCard';
import SignalCard from '../components/dashboard/SignalCard';
import ChartPanel from '../components/dashboard/ChartPanel';
import AIExplanationCard from '../components/dashboard/AIExplanationCard';
import StatCard from '../components/dashboard/StatCard';
import TradeTable from '../components/trade/TradeTable';
import { CardHeader } from '../components/ui/Card';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { getMarketMeta } from '../utils/marketMeta';
import { useTrades } from '../hooks/useTrades';

export default function Dashboard() {
  const { selectedSymbol, selectedTimeframe, settings } = useOutletContext();
  const { success } = useToast();

  // Live signal stream
  const [live, setLive] = useState(null);
  const { status } = useWebSocket({
    symbol: selectedSymbol,
    timeframe: selectedTimeframe,
    onMessage: setLive,
  });

  // Initial REST signal
  const { data: restSignal, loading: signalLoading } = useApi(
    fetchSignal,
    [selectedSymbol, selectedTimeframe],
    { deps: [selectedSymbol, selectedTimeframe] }
  );

  // Market prices for the overview cards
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

  // Compute 24h change from candles (first vs last close)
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

  // Trades for history table
  const { trades, loading: tradesLoading, analytics } = useTrades(100);

  const signal = useMemo(() => live?.signal || restSignal?.signal || null, [live, restSignal]);
  const explanation = useMemo(
    () =>
      live?.explanation ||
      restSignal?.explanation ||
      'No actionable trade signal was generated.',
    [live, restSignal]
  );
  const livePrice = live?.price;

  // Expected profit estimate from RR
  const expectedProfit = useMemo(() => {
    if (!signal) return 0;
    const riskRe = Number(signal.risk_reward) || 0;
    return riskRe * Number(settings?.risk_per_trade || 0.01) * 100;
  }, [signal, settings]);

  const handleMarketClick = useCallback(
    (symbol) => {
      success(`Switched to ${getMarketMeta(symbol).name}. Use the top selector to change pair.`);
    },
    [success]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle="Real-time market overview, AI signals, and performance snapshot."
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
          label="Total P&L"
          value={formatCurrency(analytics.totalPnl)}
          icon={<FiDollarSign size={20} />}
          trend={analytics.totalPnl >= 0 ? 'positive' : 'negative'}
          delay={0.05}
        />
        <StatCard
          label="Win Rate"
          value={`${formatNumber(analytics.winRate, 1)}%`}
          icon={<FiAward size={20} />}
          trend={analytics.winRate >= 50 ? 'positive' : 'negative'}
          delay={0.1}
        />
        <StatCard
          label="Live Status"
          value={status === 'connected' ? 'Connected' : status === 'connecting' ? 'Connecting' : 'Offline'}
          icon={<FiActivity size={20} />}
          trend={status === 'connected' ? 'positive' : 'negative'}
          delay={0.15}
        />
      </div>

      {/* Market overview */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <FiTrendingUp className="text-primary" size={18} />
          <h2 className="text-lg font-semibold text-white">Market Overview</h2>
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

      {/* Main grid: Chart + Signal */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2">
          <ChartPanel symbol={selectedSymbol} timeframe={selectedTimeframe} height={520} />
        </div>
        <SignalCard
          signal={signal}
          price={livePrice ?? signal?.entry_price}
          expectedProfit={expectedProfit}
          symbol={selectedSymbol}
          timeframe={selectedTimeframe}
          loading={signalLoading && !live}
        />
      </div>

      {/* AI Explanation */}
      <AIExplanationCard
        explanation={explanation}
        direction={signal?.direction}
        confidence={signal?.confidence}
        loading={signalLoading && !live}
      />

      {/* Trade history */}
      <div className="card">
        <div className="p-5">
          <CardHeader title="Trade History" subtitle="Recent closed and open positions." />
        </div>
        <div className="px-5 pb-5">
          <TradeTable trades={trades} loading={tradesLoading} pageSize={8} compact />
        </div>
      </div>
    </div>
  );
}
