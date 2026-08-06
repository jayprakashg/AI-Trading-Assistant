import React from 'react';
import {
  FiTarget,
  FiTrendingUp,
  FiTrendingDown,
  FiMinus,
  FiZap,
} from 'react-icons/fi';
import { formatPrice, formatNumber } from '../../utils/formatters';

function scoreColor(score) {
  if (score >= 75) return '#22C55E';
  if (score >= 50) return '#F59E0B';
  return '#EF4444';
}

function DecisionBar({ decision }) {
  const isBuy = decision === 'BUY';
  const isSell = decision === 'SELL';
  const color = isBuy ? '#22C55E' : isSell ? '#EF4444' : '#64748B';
  const label = isBuy ? 'BUY' : isSell ? 'SELL' : 'NO_TRADE';
  return (
    <div
      className="flex items-center justify-center gap-2 py-2.5 rounded-lg font-black text-lg tracking-widest"
      style={{ backgroundColor: `${color}1A`, color, border: `1px solid ${color}40` }}
    >
      {isBuy ? <FiTrendingUp size={18} /> : isSell ? <FiTrendingDown size={18} /> : <FiMinus size={18} />}
      {label}
    </div>
  );
}

function Stat({ label, value, valueClass = 'text-white' }) {
  return (
    <div className="rounded-lg bg-surface2/50 border border-border/40 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wider text-muted mb-0.5">{label}</div>
      <div className={`text-sm font-bold truncate ${valueClass}`}>{value ?? '-'}</div>
    </div>
  );
}

function Row({ label, value, valueClass = 'text-white' }) {
  return (
    <div className="flex items-center justify-between py-1.5 text-[13px]">
      <span className="text-muted">{label}</span>
      <span className={`font-bold ${valueClass}`}>{value ?? '-'}</span>
    </div>
  );
}

/**
 * Right-side AI Analysis panel for the trading terminal.
 * Compact, dense, professional — shows the full decision payload.
 */
export default function AIDecisionPanel({
  decision,
  setup,
  trend,
  confidence,
  explanation,
  loading = false,
}) {
  if (loading) {
    return (
      <div className="bg-surface border border-border rounded-card p-4 space-y-3 shadow-card">
        <div className="text-sm font-bold text-white flex items-center gap-2">
          <FiZap size={15} className="text-primary" /> AI Analysis
        </div>
        {Array.from({ length: 9 }).map((_, i) => (
          <div key={i} className="h-9 rounded-lg bg-surface2 animate-pulse" />
        ))}
      </div>
    );
  }

  const score = Number(decision?.ai_score ?? (confidence ? confidence * 100 : 0) ?? 0);
  const decisionType = decision?.decision || 'NO_TRADE';
  const isTrade = decisionType === 'BUY' || decisionType === 'SELL';
  const color = scoreColor(score);
  const riskReward = Number(decision?.risk_reward ?? setup?.risk_reward ?? 0);
  const successProb = Number(decision?.success_probability ?? 0);
  const positionSize = Number(decision?.position_size ?? 0);
  const entry = decision?.entry ?? setup?.entry;
  const stopLoss = decision?.stop_loss ?? setup?.stop_loss;
  const takeProfits = decision?.take_profits ?? setup?.take_profits ?? [];
  const confidenceLabel = decision?.confidence_tier || '—';
  const trendLabel = trend || 'neutral';

  return (
    <div className="bg-surface border border-border rounded-card p-4 space-y-3 shadow-card">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <FiZap size={15} className="text-primary" />
          AI Analysis
        </div>
        <span className="text-[11px] uppercase tracking-wider text-muted">{trendLabel} bias</span>
      </div>

      {/* AI Score */}
      <div className="rounded-lg bg-base/40 border border-border/50 p-3">
        <div className="flex items-end justify-between mb-1.5">
          <span className="text-[11px] uppercase tracking-wider text-muted">AI Score</span>
          <span className="text-3xl font-black leading-none" style={{ color }}>
            {Number.isFinite(score) ? score.toFixed(1) : '-'}
            <span className="text-sm font-semibold text-muted">/100</span>
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-surface2 overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${Math.min(100, Math.max(0, score))}%`, backgroundColor: color }}
          />
        </div>
      </div>

      {/* Decision */}
      <DecisionBar decision={decisionType} />

      {/* Stats grid */}
      <div className="grid grid-cols-2 gap-2">
        <Stat
          label="Confidence"
          value={confidenceLabel}
          valueClass={confidenceLabel === 'HIGH' ? 'text-buy' : 'text-warning'}
        />
        <Stat
          label="Trade Probability"
          value={successProb ? `${formatNumber(successProb, 1)}%` : '-'}
          valueClass="text-primary"
        />
        <Stat
          label="Risk : Reward"
          value={riskReward ? `1 : ${formatNumber(riskReward)}` : '-'}
          valueClass="text-primary"
        />
        <Stat
          label="Position Size"
          value={positionSize ? `${formatNumber(positionSize, 2)}%` : '-'}
        />
      </div>

      {/* Trade plan */}
      <div className="rounded-lg bg-base/40 border border-border/50 p-3">
        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-primary mb-1">
          <FiTarget size={12} /> Trade Plan
        </div>
        {isTrade ? (
          <>
            <Row label="Entry" value={formatPrice(entry)} valueClass="text-buy" />
            <Row label="Stop Loss" value={formatPrice(stopLoss)} valueClass="text-sell" />
            {(Array.isArray(takeProfits) ? takeProfits : []).map((tp, i) => (
              <Row key={i} label={`Take Profit ${i + 1}`} value={formatPrice(tp)} valueClass="text-primary" />
            ))}
            <Row label="RR (Overall)" value={riskReward ? `1 : ${formatNumber(riskReward)}` : '-'} valueClass="text-primary" />
          </>
        ) : (
          <div className="text-xs text-muted py-1">
            AI Score {Number.isFinite(score) ? score.toFixed(1) : '-'}/100 did not meet the 75/100 threshold.
          </div>
        )}
      </div>

      {/* AI Explanation */}
      <div className="rounded-lg bg-base/40 border border-border/50 p-3">
        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-primary mb-2">
          <FiZap size={12} /> AI Explanation
        </div>
        <p className="text-xs text-muted leading-relaxed">
          {decision?.trade_reason || explanation || 'Run analysis to get an AI explanation.'}
        </p>
      </div>
    </div>
  );
}
