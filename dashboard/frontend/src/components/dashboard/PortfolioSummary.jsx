import React from 'react';
import { motion } from 'framer-motion';
import { FiTrendingUp, FiTrendingDown, FiAward, FiLayers } from 'react-icons/fi';
import Card from '../ui/Card';
import { formatCurrency, formatNumber } from '../../utils/formatters';

function Metric({ icon, label, value, trend = 'neutral' }) {
  const color =
    trend === 'positive' ? 'text-buy' : trend === 'negative' ? 'text-sell' : 'text-white';
  return (
    <div className="flex items-center gap-3 rounded-xl bg-surface2/40 border border-border/40 px-3 py-3">
      <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-primary/15 text-primary shrink-0">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted">{label}</p>
        <p className={`text-base font-bold truncate ${color}`}>{value}</p>
      </div>
    </div>
  );
}

/**
 * Portfolio summary for the executive dashboard.
 */
export default function PortfolioSummary({ analytics }) {
  const a = analytics || {};
  const totalPnl = Number(a.totalPnl || 0);
  const best = Number(a.best || 0);
  const worst = Number(a.worst || 0);
  const profitFactor = Number(a.profitFactor || 0);

  return (
    <Card>
      <div className="flex items-center gap-2 mb-5">
        <FiLayers size={18} className="text-primary" />
        <h3 className="text-base font-semibold text-white">Portfolio Summary</h3>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Metric
          icon={<FiTrendingUp size={16} />}
          label="Total P&L"
          value={formatCurrency(totalPnl)}
          trend={totalPnl >= 0 ? 'positive' : 'negative'}
        />
        <Metric
          icon={<FiAward size={16} />}
          label="Best Trade"
          value={formatCurrency(best)}
          trend="positive"
        />
        <Metric
          icon={<FiTrendingDown size={16} />}
          label="Worst Trade"
          value={formatCurrency(worst)}
          trend="negative"
        />
        <Metric
          icon={<FiLayers size={16} />}
          label="Profit Factor"
          value={Number.isFinite(profitFactor) ? formatNumber(profitFactor, 2) : '-'}
          trend={profitFactor >= 1 ? 'positive' : 'neutral'}
        />
      </div>
    </Card>
  );
}
