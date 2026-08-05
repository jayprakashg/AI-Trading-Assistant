import React from 'react';
import { FiDollarSign, FiAward, FiTrendingUp, FiAlertTriangle, FiBookOpen } from 'react-icons/fi';
import { useTrades } from '../hooks/useTrades';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/dashboard/StatCard';
import TradeTable from '../components/trade/TradeTable';
import { CardHeader } from '../components/ui/Card';
import { formatCurrency, formatNumber } from '../utils/formatters';

export default function TradeJournal() {
  const { trades, loading, analytics } = useTrades(200);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Trade Journal"
        subtitle="Complete record of every trade, with performance metrics."
      />

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Trades"
          value={formatNumber(analytics.totalTrades, 0)}
          icon={<FiBookOpen size={20} />}
          delay={0}
        />
        <StatCard
          label="Win Rate"
          value={`${formatNumber(analytics.winRate, 1)}%`}
          icon={<FiAward size={20} />}
          trend={analytics.winRate >= 50 ? 'positive' : 'negative'}
          delay={0.05}
        />
        <StatCard
          label="Total P&L"
          value={formatCurrency(analytics.totalPnl)}
          icon={<FiDollarSign size={20} />}
          trend={analytics.totalPnl >= 0 ? 'positive' : 'negative'}
          delay={0.1}
        />
        <StatCard
          label="Profit Factor"
          value={analytics.profitFactor === Infinity ? '∞' : formatNumber(analytics.profitFactor, 2)}
          icon={<FiTrendingUp size={20} />}
          trend={analytics.profitFactor >= 1 ? 'positive' : 'negative'}
          delay={0.15}
        />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          label="Winning Trades"
          value={formatNumber(analytics.wins, 0)}
          trend="positive"
          delay={0}
        />
        <StatCard
          label="Losing Trades"
          value={formatNumber(analytics.losses, 0)}
          trend="negative"
          delay={0.05}
        />
        <StatCard
          label="Max Drawdown"
          value={formatCurrency(analytics.maxDrawdown)}
          trend={analytics.maxDrawdown > 0 ? 'negative' : 'neutral'}
          delay={0.1}
        />
      </div>

      {/* Full table */}
      <div className="card">
        <div className="p-5">
          <CardHeader
            title="All Trades"
            subtitle="Search, sort, and paginate through the full trade history."
          />
        </div>
        <div className="px-5 pb-5">
          <TradeTable trades={trades} loading={loading} pageSize={10} />
        </div>
      </div>
    </div>
  );
}
