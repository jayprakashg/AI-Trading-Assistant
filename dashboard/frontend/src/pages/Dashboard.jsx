import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiTrendingUp, FiActivity, FiArrowRight, FiZap, FiCpu } from 'react-icons/fi';
import { useWebSocket } from '../hooks/useWebSocket';
import { useApi } from '../hooks/useApi';
import { fetchSignal, fetchMarketPrices } from '../services/api';
import AnimatedCandles from '../components/dashboard/AnimatedCandles';
import EconomicCalendar from '../components/dashboard/EconomicCalendar';
import { formatPrice } from '../utils/formatters';
import { getMarketMeta } from '../utils/marketMeta';

/**
 * Dashboard — Phase 11.
 *
 * Full-screen (100vw × 100vh) market dashboard with a professional animated
 * candlestick background (decorative, not a real chart), a centered live
 * market hero (symbols + prices + AI signal status) and a floating bottom-left
 * Economic Calendar panel with live upcoming events & high-impact news.
 */
export default function Dashboard() {
  const { selectedSymbol, selectedTimeframe, settings } = useOutletContext();
  const navigate = useNavigate();

  const [live, setLive] = useState(null);
  const { status } = useWebSocket({
    symbol: selectedSymbol,
    timeframe: selectedTimeframe,
    onMessage: setLive,
  });

  const { data: restSignal, loading: signalLoading } = useApi(
    fetchSignal,
    [selectedSymbol, selectedTimeframe],
    { deps: [selectedSymbol, selectedTimeframe] }
  );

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

  const signal = useMemo(() => live?.signal || restSignal?.signal || null, [live, restSignal]);
  const explanation = useMemo(
    () =>
      live?.explanation ||
      restSignal?.explanation ||
      'Live AI signal streaming for the selected market.',
    [live, restSignal]
  );

  // `signal` is the full TradeSignal object — derive a scalar display value.
  const signalType = useMemo(() => {
    if (!signal) return 'NO_TRADE';
    if (typeof signal === 'string') return signal.toUpperCase();
    return (signal?.direction || 'NO_TRADE').toUpperCase();
  }, [signal]);
  const isBullish = signalType === 'BUY' || signalType === 'LONG';
  const isBearish = signalType === 'SELL' || signalType === 'SHORT';

  return (
    <div className="relative w-full h-full min-h-screen overflow-hidden bg-base">
      {/* Animated candlestick background */}
      <div className="absolute inset-0 z-0">
        <AnimatedCandles className="w-full h-full" />
      </div>

      {/* Subtle gradient overlays for readability */}
      <div className="absolute inset-0 z-[1] bg-gradient-to-b from-base/60 via-transparent to-base/80 pointer-events-none" />
      <div className="absolute inset-0 z-[1] bg-gradient-to-r from-base/40 via-transparent to-base/40 pointer-events-none" />

      {/* Center hero */}
      <div className="relative z-[2] flex flex-col items-center justify-center w-full h-full px-6">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-center"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-base/70 border border-border/60 backdrop-blur mb-5">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                status === 'connected'
                  ? 'bg-buy animate-pulse'
                  : status === 'connecting'
                  ? 'bg-warning'
                  : 'bg-sell'
              }`}
            />
            <span className="text-[11px] font-semibold text-muted uppercase tracking-widest">
              {status === 'connected' ? 'Live Market Stream' : status === 'connecting' ? 'Connecting…' : 'Offline'}
            </span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-black text-white leading-tight mb-3">
            AI Trading{' '}
            <span className="bg-gradient-to-r from-primary to-buy bg-clip-text text-transparent">
              Terminal
            </span>
          </h1>
          <p className="text-sm sm:text-base text-muted max-w-md mx-auto leading-relaxed">
            Professional dark-trading command center with live AI signals,
            advanced chart analysis, and real-time market intelligence.
          </p>

          {/* CTA buttons */}
          <div className="flex items-center justify-center gap-3 mt-8 flex-wrap">
            <button
              onClick={() => navigate('/markets')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-hover text-white text-sm font-semibold transition-colors"
            >
              <FiTrendingUp size={15} />
              Open Market View
            </button>
            <button
              onClick={() => navigate('/build-strategy')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-base/70 border border-border text-white text-sm font-semibold hover:bg-surface transition-colors"
            >
              <FiCpu size={15} />
              Build Strategy
              <FiArrowRight size={14} />
            </button>
          </div>
        </motion.div>

        {/* Live ticker cards */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="w-full max-w-3xl mt-10"
        >
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            {symbols.map((sym, i) => {
              const meta = getMarketMeta(sym);
              const change = changeMap[sym] ?? 0;
              const up = change >= 0;
              return (
                <button
                  key={sym}
                  onClick={() => navigate('/markets')}
                  className="group text-left rounded-card bg-base/70 backdrop-blur border border-border/60 px-4 py-3 hover:border-primary/50 hover:bg-surface/70 transition-all duration-300"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className="flex items-center justify-center w-7 h-7 rounded-lg text-xs font-bold"
                      style={{ backgroundColor: `${meta.color}22`, color: meta.color }}
                    >
                      {meta.icon}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
                      {up ? '+' : ''}
                      {change.toFixed(2)}%
                    </span>
                  </div>
                  <p className="text-[11px] text-muted truncate">{meta.name}</p>
                  <p className="text-sm sm:text-base font-bold text-white tabular-nums truncate">
                    {pricesLoading ? '…' : formatPrice(marketPrices[sym]?.price)}
                  </p>
                </button>
              );
            })}
          </div>
        </motion.div>

        {/* AI signal strip */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.35 }}
          className="w-full max-w-3xl mt-6"
        >
          <div className="flex items-center gap-3 rounded-card bg-base/70 backdrop-blur border border-border/60 px-4 py-3">
            <div
              className={`flex items-center justify-center w-10 h-10 rounded-xl shrink-0 ${
                isBullish
                  ? 'bg-buy/15 text-buy'
                  : isBearish
                  ? 'bg-sell/15 text-sell'
                  : 'bg-surface2 text-muted'
              }`}
            >
              {signalLoading && !live ? (
                <FiActivity size={18} className="animate-pulse" />
              ) : (
                <FiZap size={18} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-muted uppercase tracking-wider">
                  AI Signal · {selectedSymbol}
                </span>
                <span
                  className={`text-xs font-black tracking-widest ${
                    isBullish ? 'text-buy' : isBearish ? 'text-sell' : 'text-muted'
                  }`}
                >
                  {signalLoading && !live ? 'ANALYZING…' : signalType}
                </span>
              </div>
              <p className="text-xs text-muted truncate mt-0.5">
                {signalLoading && !live ? 'Fetching live signal…' : explanation}
              </p>
            </div>
            <button
              onClick={() => navigate('/markets')}
              className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary/15 text-primary text-xs font-semibold hover:bg-primary/25 transition-colors shrink-0"
            >
              Full Analysis
              <FiArrowRight size={13} />
            </button>
          </div>
        </motion.div>
      </div>

      {/* Floating Economic Calendar — bottom-left */}
      <EconomicCalendar />
    </div>
  );
}

