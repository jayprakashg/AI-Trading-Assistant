import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  RadialBarChart,
  RadialBar,
} from 'recharts';
import { FiDollarSign, FiAward, FiTrendingUp, FiPieChart, FiAlertTriangle } from 'react-icons/fi';
import { useTrades } from '../hooks/useTrades';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/dashboard/StatCard';
import { CardHeader } from '../components/ui/Card';
import { formatCurrency, formatNumber } from '../utils/formatters';
import Loader from '../components/ui/Loader';
import EmptyState from '../components/ui/EmptyState';

const COLORS = ['#3B82F6', '#22C55E', '#EF4444', '#F59E0B', '#8B5CF6', '#06B6D4'];

function ChartTooltip({ active, payload, label, format }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl bg-surface border border-border px-3 py-2 shadow-card">
      {label && <p className="text-xs text-muted mb-1">{label}</p>}
      {payload.map((entry, i) => (
        <p key={i} className="text-sm font-semibold text-white">
          {entry.name}: {format ? format(entry.value) : entry.value}
        </p>
      ))}
    </div>
  );
}

function ChartCard({ title, subtitle, icon, children, loading, isEmpty }) {
  return (
    <div className="card">
      <div className="p-5">
        <CardHeader title={title} subtitle={subtitle} icon={icon} />
        {loading ? (
          <div className="h-64 flex items-center justify-center">
            <Loader />
          </div>
        ) : isEmpty ? (
          <EmptyState message="Not enough data to display this chart yet." />
        ) : (
          <div className="h-64">{children}</div>
        )}
      </div>
    </div>
  );
}

export default function Analytics() {
  const { loading, analytics } = useTrades(500);

  const winRateData = [
    { name: 'Wins', value: analytics.wins },
    { name: 'Losses', value: analytics.losses },
  ];

  const distributionData = analytics.distribution;
  const hasDistribution = distributionData.length > 0;
  const hasEquity = analytics.equity.length > 0;
  const hasDaily = analytics.dailyPnl.length > 0;
  const hasMonthly = analytics.monthlyPnl.length > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics"
        subtitle="Deep performance insights derived from your trade history."
      />

      {/* Summary stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Win Rate" value={`${formatNumber(analytics.winRate, 1)}%`} icon={<FiAward size={20} />} trend={analytics.winRate >= 50 ? 'positive' : 'negative'} delay={0} />
        <StatCard label="Total P&L" value={formatCurrency(analytics.totalPnl)} icon={<FiDollarSign size={20} />} trend={analytics.totalPnl >= 0 ? 'positive' : 'negative'} delay={0.05} />
        <StatCard label="Profit Factor" value={analytics.profitFactor === Infinity ? '∞' : formatNumber(analytics.profitFactor, 2)} icon={<FiTrendingUp size={20} />} trend={analytics.profitFactor >= 1 ? 'positive' : 'negative'} delay={0.1} />
        <StatCard label="Max Drawdown" value={formatCurrency(analytics.maxDrawdown)} icon={<FiAlertTriangle size={20} />} trend={analytics.maxDrawdown > 0 ? 'negative' : 'neutral'} delay={0.15} />
      </div>

      {/* Win rate + distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard title="Win Rate" subtitle="Winning vs losing trades" icon={<FiAward size={20} />} loading={loading} isEmpty={analytics.closedTrades === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={winRateData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} innerRadius={50} paddingAngle={4}>
                <Cell fill="#22C55E" />
                <Cell fill="#EF4444" />
              </Pie>
              <Tooltip content={<ChartTooltip />} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Trade Distribution" subtitle="Trades by market" icon={<FiPieChart size={20} />} loading={loading} isEmpty={!hasDistribution}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={distributionData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
              <YAxis stroke="#94A3B8" fontSize={12} allowDecimals={false} />
              <Tooltip content={<ChartTooltip />} />
              <Bar dataKey="value" name="Trades" radius={[6, 6, 0, 0]}>
                {distributionData.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Equity curve */}
      <ChartCard title="Equity Curve" subtitle="Cumulative P&L over time" icon={<FiTrendingUp size={20} />} loading={loading} isEmpty={!hasEquity}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={analytics.equity}>
            <defs>
              <linearGradient id="equityGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
            <YAxis stroke="#94A3B8" fontSize={12} />
            <Tooltip content={<ChartTooltip format={(v) => formatCurrency(v)} />} />
            <Area type="monotone" dataKey="pnl" name="P&L" stroke="#3B82F6" fill="url(#equityGrad)" strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* Monthly + Daily PnL */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard title="Monthly P&L" subtitle="Net P&L by month" icon={<FiDollarSign size={20} />} loading={loading} isEmpty={!hasMonthly}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={analytics.monthlyPnl}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
              <YAxis stroke="#94A3B8" fontSize={12} />
              <Tooltip content={<ChartTooltip format={(v) => formatCurrency(v)} />} />
              <Bar dataKey="value" name="P&L" radius={[6, 6, 0, 0]}>
                {analytics.monthlyPnl.map((entry, i) => (
                  <Cell key={i} fill={entry.value >= 0 ? '#22C55E' : '#EF4444'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Daily P&L" subtitle="Net P&L by day" icon={<FiDollarSign size={20} />} loading={loading} isEmpty={!hasDaily}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={analytics.dailyPnl}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
              <YAxis stroke="#94A3B8" fontSize={12} />
              <Tooltip content={<ChartTooltip format={(v) => formatCurrency(v)} />} />
              <Line type="monotone" dataKey="value" name="P&L" stroke="#F59E0B" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Drawdown */}
      <ChartCard title="Drawdown" subtitle="Maximum drawdown from equity peak" icon={<FiAlertTriangle size={20} />} loading={loading} isEmpty={!hasEquity}>
        <div className="h-64 flex flex-col items-center justify-center">
          <div className="relative w-48 h-48">
            <ResponsiveContainer width="100%" height="100%">
              <RadialBarChart cx="50%" cy="50%" innerRadius="70%" outerRadius="90%" barSize={12} data={[{ name: 'Drawdown', value: Math.min(analytics.maxDrawdown, 100) }]} startAngle={90} endAngle={-270}>
                <RadialBar background dataKey="value" fill={analytics.maxDrawdown > 0 ? '#EF4444' : '#22C55E'} />
              </RadialBarChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-bold text-white">{formatCurrency(analytics.maxDrawdown)}</span>
              <span className="text-xs text-muted">Max Drawdown</span>
            </div>
          </div>
        </div>
      </ChartCard>
    </div>
  );
}
