import React, { useMemo } from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { FiActivity, FiTarget, FiShield } from 'react-icons/fi';
import Card from '../ui/Card';
import EmptyState from '../ui/EmptyState';
import { formatCurrency, formatNumber } from '../../utils/formatters';

function MiniStat({ icon, label, value, valueClass = 'text-white' }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="text-primary shrink-0">{icon}</span>
      <div>
        <p className="text-[11px] uppercase tracking-wider text-muted">{label}</p>
        <p className={`text-sm font-semibold ${valueClass}`}>{value}</p>
      </div>
    </div>
  );
}

/**
 * Equity curve + key performance metrics for the executive dashboard.
 */
export default function PerformanceOverview({ analytics }) {
  const a = analytics || {};
  const equity = a.equity || [];

  const chartData = useMemo(
    () =>
      equity.map((p) => ({
        name: p.name,
        value: Number(p.pnl),
      })),
    [equity]
  );

  const winRate = Number(a.winRate || 0);
  const profitFactor = Number(a.profitFactor || 0);
  const maxDrawdown = Number(a.maxDrawdown || 0);

  return (
    <Card>
      <div className="flex items-center gap-2 mb-5">
        <FiActivity size={18} className="text-primary" />
        <h3 className="text-base font-semibold text-white">Performance Overview</h3>
      </div>

      <div className="grid grid-cols-3 gap-4 mb-5">
        <MiniStat
          icon={<FiActivity size={15} />}
          label="Win Rate"
          value={`${formatNumber(winRate, 1)}%`}
          valueClass={winRate >= 50 ? 'text-buy' : 'text-sell'}
        />
        <MiniStat
          icon={<FiTarget size={15} />}
          label="Profit Factor"
          value={Number.isFinite(profitFactor) ? formatNumber(profitFactor, 2) : '-'}
          valueClass={profitFactor >= 1 ? 'text-buy' : 'text-sell'}
        />
        <MiniStat
          icon={<FiShield size={15} />}
          label="Max Drawdown"
          value={formatCurrency(maxDrawdown)}
          valueClass="text-sell"
        />
      </div>

      {chartData.length === 0 ? (
        <EmptyState message="No equity history yet. Closed trades will build the equity curve." />
      ) : (
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="equityGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.5} />
                  <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(51,65,85,0.25)" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => formatCurrency(v, 0)}
                width={70}
              />
              <Tooltip
                contentStyle={{
                  background: '#1E293B',
                  border: '1px solid #334155',
                  borderRadius: '12px',
                  fontSize: 12,
                }}
                labelStyle={{ color: '#94A3B8' }}
                formatter={(v) => [formatCurrency(v), 'Cumulative P&L']}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#3B82F6"
                strokeWidth={2}
                fill="url(#equityGradient)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
