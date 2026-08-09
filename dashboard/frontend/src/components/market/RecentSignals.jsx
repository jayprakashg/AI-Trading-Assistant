import React from 'react';
import { FiActivity, FiTrendingUp, FiTrendingDown, FiZap } from 'react-icons/fi';
import { useSignalMonitor } from '../../context/SignalMonitorContext';
import { getMarketMeta } from '../../utils/marketMeta';
import { formatPrice, formatDateTime } from '../../utils/formatters';

function SignalCard({ s }) {
  const meta = getMarketMeta(s.symbol);
  const isLong = String(s.direction).toLowerCase() === 'long';
  const color = isLong ? '#22C55E' : '#EF4444';
  const tps = (s.takeProfits && s.takeProfits.length ? s.takeProfits : [s.take_profit].filter(Boolean)).slice(0, 3);

  return (
    <div className="flex items-center gap-3 py-2.5 border-b border-[#2A2E39]/40 last:border-0">
      <span
        className="flex items-center justify-center w-8 h-8 rounded-lg font-bold text-xs shrink-0"
        style={{ backgroundColor: `${meta.color}22`, color: meta.color }}
      >
        {meta.icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-white">{s.symbol}</p>
          <span
            className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase"
            style={{ backgroundColor: `${color}22`, color }}
          >
            {isLong ? 'Long' : 'Short'}
          </span>
          {s.tradeAllowed && (
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase"
              style={{ backgroundColor: 'rgba(34,197,94,0.15)', color: '#22C55E' }}
            >
              <FiZap size={10} /> Allowed
            </span>
          )}
        </div>
        <p className="text-xs text-[#9598A1] truncate mt-0.5">
          Entry {formatPrice(s.entry)} · SL {formatPrice(s.stopLoss)} ·{' '}
          {tps.map((tp, i) => `TP${i + 1} ${formatPrice(tp)}`).join(' · ')} · RR 1:{s.riskReward}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className="text-sm font-bold" style={{ color }}>
          {formatPrice(s.probability, 0)}%
        </p>
        <p className="text-[11px] text-[#9598A1] mt-0.5">{formatDateTime(s.detectedAt)}</p>
      </div>
    </div>
  );
}

/**
 * Recent Signals section — placed below the chart.
 * Only shows confirmed high-probability signals from the real-time monitor.
 */
export default function RecentSignals() {
  const { recentSignals } = useSignalMonitor();

  return (
    <div className="bg-[#131722] border border-[#2A2E39]/80 rounded-lg overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-[#2A2E39]/60 bg-[#1E222D]/50">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <FiActivity size={15} className="text-[#3B82F6]" /> Recent Signals
        </div>
        <span className="text-[10px] uppercase tracking-wider text-[#9598A1]">
          Confirmed high-probability
        </span>
      </div>
      <div className="max-h-48 overflow-y-auto px-3">
        {recentSignals.length === 0 ? (
          <div className="py-5 text-center">
            <div className="h-2 w-2 rounded-full bg-[#F5C543] animate-pulse mx-auto mb-2" />
            <p className="text-xs text-[#9598A1]">
              Monitoring live data… New confirmed high-probability signals will appear here.
            </p>
          </div>
        ) : (
          recentSignals.map((s, i) => <SignalCard key={`${s.symbol}-${s.detectedAt}-${i}`} s={s} />)
        )}
      </div>
    </div>
  );
}
