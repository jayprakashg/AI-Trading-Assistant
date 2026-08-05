import React, { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  FiDollarSign,
  FiTrendingUp,
  FiAward,
  FiAlertTriangle,
  FiActivity,
  FiBookOpen,
} from 'react-icons/fi';
import { useTrades } from '../hooks/useTrades';
import { useApi } from '../hooks/useApi';
import { fetchSummary } from '../services/api';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/dashboard/StatCard';
import TradeTable from '../components/trade/TradeTable';
import { CardHeader } from '../components/ui/Card';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { useToast } from '../context/ToastContext';
import { clearTrades } from '../services/api';

export default function PaperTrading() {
  const { selectedSymbol, selectedTimeframe } = useOutletContext();
  const { success, error: toastError } = useToast();
  const { trades, loading, analytics, refetch } = useTrades(200);
  const { data: summary, refetch: refetchSummary } = useApi(fetchSummary, []);

  const [clearing, setClearing] = useState(false);

  const handleClear = async () => {
    if (!window.confirm('Are you sure you want to clear all paper trading history?')) return;
    setClearing(true);
    try {
      await clearTrades();
      success('Paper trading history cleared.');
      refetch();
      refetchSummary();
    } catch (err) {
      toastError(err?.response?.data?.detail || err?.message || 'Failed to clear trades.');
    } finally {
      setClearing(false);
    }
  };

  const stats = useMemo(() => {
    const s = summary || {};
    return [
      {
        label: 'Total Trades',
        value: formatNumber(analytics.closedTrades, 0),
        icon: <FiBookOpen size={20} />,
        trend: 'neutral',
      },
      {
        label: 'Win Rate',
        value: `${formatNumber(analytics.winRate, 1)}%`,
        icon: <FiAward size={20} />,
        trend: analytics.winRate >= 50 ? 'positive' : 'negative',
      },
      {
        label: 'Total P&L',
        value: formatCurrency(analytics.totalPnl),
        icon: <FiDollarSign size={20} />,
        trend: analytics.totalPnl >= 0 ? 'positive' : 'negative',
      },
      {
        label: 'Average P&L',
        value: formatCurrency(analytics.avgPnl),
        icon: <FiTrendingUp size={20} />,
        trend: analytics.avgPnl >= 0 ? 'positive' : 'negative',
      },
      {
        label: 'Best Trade',
        value: formatCurrency(analytics.best),
        icon: <FiActivity size={20} />,
        trend: 'positive',
      },
      {
        label: 'Worst Trade',
        value: formatCurrency(analytics.worst),
        icon: <FiAlertTriangle size={20} />,
        trend: 'negative',
      },
    ];
  }, [analytics, summary]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Paper Trading"
        subtitle={`Simulated trading engine · ${selectedSymbol} · ${selectedTimeframe}`}
        action={
          <button onClick={handleClear} disabled={clearing} className="btn-danger">
            {clearing ? 'Clearing…' : 'Clear History'}
          </button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {stats.map((s, i) => (
          <StatCard key={s.label} {...s} delay={i * 0.04} />
        ))}
      </div>

      {/* Positions / history */}
      <div className="card">
        <div className="p-5">
          <CardHeader
            title="Paper Trading History"
            subtitle="Track simulated positions and realized performance."
          />
        </div>
        <div className="px-5 pb-5">
          <TradeTable trades={trades} loading={loading} pageSize={10} />
        </div>
      </div>
    </div>
  );
}
