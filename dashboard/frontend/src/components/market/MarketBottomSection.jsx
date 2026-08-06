import React, { useState } from 'react';
import {
  FiActivity,
  FiBriefcase,
  FiBookOpen,
  FiCpu,
  FiBarChart2,
  FiGlobe,
  FiCalendar,
} from 'react-icons/fi';
import EmptyState from '../ui/EmptyState';
import TradeTable from '../trade/TradeTable';
import { formatCurrency, formatNumber, formatDateTime, formatPrice } from '../../utils/formatters';
import { getMarketMeta } from '../../utils/marketMeta';

const TABS = [
  { key: 'signals', label: 'Recent Signals', icon: FiActivity },
  { key: 'positions', label: 'Open Positions', icon: FiBriefcase },
  { key: 'history', label: 'Trade History', icon: FiBookOpen },
  { key: 'journal', label: 'AI Journal', icon: FiCpu },
  { key: 'performance', label: 'Performance', icon: FiBarChart2 },
  { key: 'news', label: 'News', icon: FiGlobe },
  { key: 'calendar', label: 'Economic Calendar', icon: FiCalendar },
];

function ComingSoon({ note }) {
  return (
    <EmptyState
      message={note}
      action={
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold text-primary">
          Coming in Phase 11
        </span>
      }
    />
  );
}

function SignalList({ signals }) {
  if (!signals || signals.length === 0) {
    return <ComingSoon note="New AI signals will appear here as the market streams." />;
  }
  return (
    <div className="divide-y divide-border/40">
      {signals.map((s, i) => {
        const meta = getMarketMeta(s.symbol);
        const dir = (s.direction || '').toLowerCase();
        const isLong = dir === 'long' || dir === 'buy';
        return (
          <div key={i} className="flex items-center justify-between gap-3 py-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="flex items-center justify-center w-8 h-8 rounded-lg font-bold text-xs shrink-0"
                style={{ backgroundColor: `${meta.color}22`, color: meta.color }}
              >
                {meta.icon}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{s.symbol}</p>
                <p className="text-xs text-muted truncate">{s.explanation || `${s.direction} setup`}</p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold uppercase ${
                  isLong ? 'bg-buy/15 text-buy' : 'bg-sell/15 text-sell'
                }`}
              >
                {isLong ? 'Long' : 'Short'}
              </span>
              <p className="text-xs text-muted mt-1">
                {formatPrice(s.entry_price)} · {formatDateTime(s.created_at || s.metadata?.time)}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PositionsList({ positions }) {
  if (!positions || positions.length === 0) {
    return <ComingSoon note="Open positions will appear here in Phase 11." />;
  }
  return (
    <div className="divide-y divide-border/40">
      {positions.map((p, i) => {
        const meta = getMarketMeta(p.symbol);
        return (
          <div key={i} className="flex items-center justify-between gap-3 py-2.5">
            <div className="flex items-center gap-3">
              <span
                className="flex items-center justify-center w-8 h-8 rounded-lg font-bold text-xs shrink-0"
                style={{ backgroundColor: `${meta.color}22`, color: meta.color }}
              >
                {meta.icon}
              </span>
              <div>
                <p className="text-sm font-semibold text-white">{p.symbol}</p>
                <p className="text-xs text-muted">{p.side || p.direction}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold text-white">{formatPrice(p.entry_price)}</p>
              <p className="text-xs text-muted">{formatPrice(p.current_price)}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function JournalList() {
  return (
    <ComingSoon note="AI-generated trade journal and reasoning log will be available in Phase 11." />
  );
}

function PerformancePanel({ analytics }) {
  const a = analytics || {};
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-2">
      {[
        { label: 'Total Trades', value: formatNumber(a.totalTrades, 0) },
        { label: 'Win Rate', value: `${formatNumber(a.winRate, 1)}%` },
        { label: 'Total P&L', value: formatCurrency(a.totalPnl) },
        { label: 'Profit Factor', value: Number.isFinite(Number(a.profitFactor)) ? formatNumber(a.profitFactor, 2) : '-' },
      ].map((m) => (
        <div key={m.label} className="rounded-lg bg-surface2/50 border border-border/40 p-3">
          <p className="text-xs text-muted">{m.label}</p>
          <p className="text-lg font-bold text-white">{m.value}</p>
        </div>
      ))}
    </div>
  );
}

/**
 * Bottom tabbed section for the trading terminal (TradingView-style).
 */
export default function MarketBottomSection({
  signals = [],
  positions = [],
  trades = [],
  tradesLoading = false,
  analytics = {},
}) {
  const [active, setActive] = useState('signals');

  return (
    <div className="bg-surface border border-border rounded-card overflow-hidden shadow-card">
      {/* Tab bar */}
      <div className="flex gap-1 flex-wrap bg-base/40 border-b border-border/60 px-2">
        {TABS.map(({ key, label, icon: Icon }) => {
          const isActive = active === key;
          return (
            <button
              key={key}
              onClick={() => setActive(key)}
              className={`relative flex items-center gap-1.5 px-3 py-2.5 text-[13px] font-medium transition-colors ${
                isActive ? 'text-white' : 'text-muted hover:text-white'
              }`}
            >
              {isActive && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary rounded-t-full" />
              )}
              <Icon size={14} />
              <span className="hidden sm:inline">{label}</span>
            </button>
          );
        })}
      </div>

      {/* Panels */}
      <div className="p-4">
        {active === 'signals' && <SignalList signals={signals} />}
        {active === 'positions' && <PositionsList positions={positions} />}
        {active === 'history' && (
          <TradeTable trades={trades} loading={tradesLoading} pageSize={6} showSearch={false} compact />
        )}
        {active === 'journal' && <JournalList />}
        {active === 'performance' && <PerformancePanel analytics={analytics} />}
        {active === 'news' && <ComingSoon note="Market news feed will be available in Phase 11." />}
        {active === 'calendar' && <ComingSoon note="Economic calendar will be available in Phase 11." />}
      </div>
    </div>
  );
}
