import React, { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { FiTrendingUp } from 'react-icons/fi';
import { useApi } from '../hooks/useApi';
import { fetchMarketData, fetchMarketPrices } from '../services/api';
import PageHeader from '../components/ui/PageHeader';
import MarketCard from '../components/dashboard/MarketCard';
import ChartWithAnalysis from '../components/chart/ChartWithAnalysis';
import { CardHeader } from '../components/ui/Card';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { getMarketMeta } from '../utils/marketMeta';
import { useToast } from '../context/ToastContext';

export default function Markets() {
  const { selectedSymbol, selectedTimeframe, settings } = useOutletContext();
  const { success } = useToast();
  const symbols = settings?.symbols || ['BTCUSDT', 'ETHUSDT', 'XRPUSDT', 'XAUUSD'];

  const [marketPrices, setMarketPrices] = useState({});
  const [loading, setLoading] = useState(true);
  const [selectedForChart, setSelectedForChart] = useState(selectedSymbol);

  useEffect(() => {
    setLoading(true);
    Promise.all(
      symbols.map(async (sym) => {
        try {
          const data = await fetchMarketPrices(sym, selectedTimeframe, 2);
          return { sym, price: data?.price, candles: data?.candles || [], change: null };
        } catch {
          return { sym, price: null, candles: [], change: null };
        }
      })
    ).then((results) => {
      const map = {};
      results.forEach((r) => {
        const candles = r.candles;
        if (candles.length >= 2) {
          const first = Number(candles[0]?.close);
          const last = Number(candles[candles.length - 1]?.close);
          r.change = first && last ? ((last - first) / first) * 100 : 0;
        } else {
          r.change = 0;
        }
        map[r.sym] = r;
      });
      setMarketPrices(map);
      setLoading(false);
    });
  }, [symbols, selectedTimeframe]);

  // Full candle data for a detailed table
  const { data: detailData } = useApi(
    fetchMarketData,
    [selectedForChart, selectedTimeframe, 60],
    { deps: [selectedForChart, selectedTimeframe] }
  );

  const stats = useMemo(() => {
    const candles = detailData || [];
    if (candles.length === 0) return null;
    const closes = candles.map((c) => Number(c.close));
    const highs = candles.map((c) => Number(c.high));
    const lows = candles.map((c) => Number(c.low));
    const volumes = candles.map((c) => Number(c.volume));
    const last = closes[closes.length - 1];
    const first = closes[0];
    return {
      last,
      change: first ? ((last - first) / first) * 100 : 0,
      high: Math.max(...highs),
      low: Math.min(...lows),
      volume: volumes.reduce((s, v) => s + v, 0),
      avg: closes.reduce((s, v) => s + v, 0) / closes.length,
    };
  }, [detailData]);

  const meta = getMarketMeta(selectedForChart);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Markets"
        subtitle="Monitor all supported trading pairs and live prices."
        action={
          <button
            onClick={() => success('Market data refreshed.')}
            className="btn-secondary"
          >
            Refresh
          </button>
        }
      />

      {/* Market cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {symbols.map((sym, i) => (
          <div key={sym} onClick={() => setSelectedForChart(sym)}>
            <MarketCard
              symbol={sym}
              price={marketPrices[sym]?.price}
              change24h={marketPrices[sym]?.change ?? 0}
              delay={i * 0.05}
            />
          </div>
        ))}
      </div>

      {/* Chart (includes Analysis panel on the right) + stats */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2">
          <ChartWithAnalysis
            symbol={selectedForChart}
            timeframe={selectedTimeframe}
            height={460}
          />
        </div>

        <div className="space-y-4">
          <div className="card">
            <div className="p-5">
              <CardHeader
                title={meta.name}
                subtitle={`${meta.symbol} price statistics`}
                icon={<FiTrendingUp size={20} />}
              />
              {stats ? (
                <div className="space-y-2">
                  {[
                    { label: 'Last Price', value: formatCurrency(stats.last), color: 'text-white' },
                    { label: '24H Change', value: `${stats.change >= 0 ? '+' : ''}${stats.change.toFixed(2)}%`, color: stats.change >= 0 ? 'text-buy' : 'text-sell' },
                    { label: '24H High', value: formatCurrency(stats.high), color: 'text-buy' },
                    { label: '24H Low', value: formatCurrency(stats.low), color: 'text-sell' },
                    { label: 'Avg Price', value: formatCurrency(stats.avg), color: 'text-white' },
                    { label: 'Volume', value: formatNumber(stats.volume, 0), color: 'text-white' },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between py-2.5 border-b border-border/40 last:border-0">
                      <span className="text-sm text-muted">{row.label}</span>
                      <span className={`text-sm font-semibold ${row.color}`}>{row.value}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-4 rounded bg-surface2 animate-pulse" />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
