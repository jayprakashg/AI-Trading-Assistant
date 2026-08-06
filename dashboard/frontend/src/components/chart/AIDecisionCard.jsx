import React from 'react';
import {
  FiTrendingUp,
  FiTrendingDown,
  FiMinus,
  FiZap,
  FiAlertTriangle,
  FiClock,
  FiTarget,
  FiShield,
  FiXCircle,
  FiCheckCircle,
} from 'react-icons/fi';
import Badge from '../ui/Badge';
import { formatPrice } from '../../utils/formatters';

/**
 * Score colour coding (per Phase 10 spec):
 *   90-100 = Dark Green
 *   75-89  = Green
 *   60-74  = Yellow
 *   <60    = Red
 */
function scoreColorClass(score) {
  if (score >= 90) return 'text-emerald-600';
  if (score >= 75) return 'text-buy';
  if (score >= 60) return 'text-warning';
  return 'text-sell';
}

function scoreBarColor(score) {
  if (score >= 90) return '#059669'; // dark green
  if (score >= 75) return '#22C55E'; // green
  if (score >= 60) return '#F59E0B'; // yellow
  return '#EF4444'; // red
}

function DecisionBadge({ decision }) {
  if (decision === 'BUY') {
    return (
      <Badge variant="buy">
        <span className="flex items-center gap-1">
          <span className="text-sm">🟢</span> BUY
        </span>
      </Badge>
    );
  }
  if (decision === 'SELL') {
    return (
      <Badge variant="sell">
        <span className="flex items-center gap-1">
          <span className="text-sm">🔴</span> SELL
        </span>
      </Badge>
    );
  }
  return (
    <Badge variant="neutral">
      <span className="flex items-center gap-1">
        <span className="text-sm">⚪</span> NO TRADE
      </span>
    </Badge>
  );
}

function Stat({ icon, label, value, valueClass = 'text-white' }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-surface2/40 border border-border/40 px-3 py-2.5">
      <span className="text-primary shrink-0">{icon}</span>
      <div className="min-w-0">
        <div className="text-[11px] uppercase tracking-wider text-muted">{label}</div>
        <div className={`text-sm font-semibold truncate ${valueClass}`}>{value}</div>
      </div>
    </div>
  );
}

function Row({ label, value, valueClass = 'text-white' }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-sm">
      <span className="text-muted">{label}</span>
      <span className={`font-semibold text-right ${valueClass}`}>{value}</span>
    </div>
  );
}

function RejectionList({ reasons }) {
  const list = Array.isArray(reasons) ? reasons.filter(Boolean) : [];
  if (list.length === 0) return null;
  return (
    <div className="mt-3 rounded-xl bg-sell/10 border border-sell/30 p-3">
      <div className="flex items-center gap-2 text-sell text-xs font-bold uppercase tracking-wider mb-2">
        <FiXCircle size={14} /> Rejection Reasons
      </div>
      <ul className="space-y-1.5">
        {list.map((reason, i) => (
          <li key={i} className="flex items-start gap-2 text-xs text-muted">
            <FiShield className="mt-0.5 shrink-0 text-sell" size={12} />
            <span>{reason}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * AI Decision Card — renders the Phase 9 decision payload from the
 * chart-analysis endpoint. It is purely additive to the existing
 * AnalysisPanel and never mutates the chart overlays.
 */
export default function AIDecisionCard({ decision }) {
  if (!decision) return null;

  const score = Number(decision.ai_score ?? 0);
  const isTrade = decision.decision === 'BUY' || decision.decision === 'SELL';
  const scoreColor = scoreColorClass(score);
  const barColor = scoreBarColor(score);

  return (
    <div className="mx-5 mb-3 rounded-2xl border border-border/60 bg-surface2/40 overflow-hidden">
      {/* Header */}
      <div className="p-4 pb-3 flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <FiZap size={16} className="text-primary" />
          AI Decision
        </div>
        <DecisionBadge decision={decision.decision} />
      </div>

      {/* AI Score */}
      <div className="px-4 pb-3">
        <div className="flex items-end justify-between mb-1.5">
          <span className="text-xs text-muted uppercase tracking-wider">AI Score</span>
          <span className={`text-2xl font-black leading-none ${scoreColor}`}>
            {Number.isFinite(score) ? score.toFixed(1) : '-'}
            <span className="text-sm font-semibold text-muted">/100</span>
          </span>
        </div>
        <div className="h-2 rounded-full bg-surface2 overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${Math.min(100, Math.max(0, score))}%`,
              backgroundColor: barColor,
            }}
          />
        </div>
      </div>

      {/* Common stats */}
      <div className="px-4 pb-3 grid grid-cols-2 gap-2">
        <Stat
          icon={decision.confidence_tier === 'HIGH' ? <FiCheckCircle size={15} /> : <FiTarget size={15} />}
          label="Confidence"
          value={decision.confidence_tier || '-'}
          valueClass={
            decision.confidence_tier === 'HIGH'
              ? 'text-buy'
              : decision.confidence_tier === 'MEDIUM'
              ? 'text-warning'
              : 'text-muted'
          }
        />
        <Stat
          icon={<FiShield size={15} />}
          label="Success Prob."
          value={Number(decision.success_probability ?? 0).toFixed(1) + '%'}
          valueClass="text-primary"
        />
        <Stat
          icon={<FiTarget size={15} />}
          label="Risk/Reward"
          value={'1:' + Number(decision.risk_reward ?? 0).toFixed(2)}
          valueClass="text-primary"
        />
        <Stat
          icon={<FiClock size={15} />}
          label="Holding Time"
          value={decision.expected_holding_time || '-'}
          valueClass="text-muted"
        />
      </div>

      {/* Trade plan (BUY/SELL) */}
      {isTrade ? (
        <div className="px-4 pb-4">
          <div className="rounded-xl bg-base/40 border border-border/50 p-3 space-y-0.5">
            <Row label="Entry" value={formatPrice(decision.entry)} valueClass="text-buy" />
            <Row label="Stop Loss" value={formatPrice(decision.stop_loss)} valueClass="text-sell" />
            {(Array.isArray(decision.take_profits) ? decision.take_profits : []).map((tp, i) => (
              <Row key={i} label={`Take Profit ${i + 1}`} value={formatPrice(tp)} valueClass="text-primary" />
            ))}
            <div className="border-t border-border/40 mt-1.5 pt-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted mb-1">
                Invalidation Level
              </div>
              <div className="text-sm font-semibold text-sell">{formatPrice(decision.invalidation_level)}</div>
            </div>
          </div>
          {decision.trade_reason && (
            <div className="mt-3 rounded-xl bg-surface2/40 border border-border/40 p-3">
              <div className="flex items-center gap-2 text-primary text-xs font-bold uppercase tracking-wider mb-1">
                <FiTrendingUp size={13} /> Trade Reason
              </div>
              <p className="text-sm text-muted leading-relaxed">{decision.trade_reason}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="px-4 pb-4">
          <div className="rounded-xl bg-base/40 border border-border/50 p-3 flex items-center gap-3">
            <FiMinus size={18} className="text-muted shrink-0" />
            <div>
              <div className="text-sm font-bold text-white">No Trade Recommended</div>
              <div className="text-xs text-muted mt-0.5">
                AI Score {Number.isFinite(score) ? score.toFixed(1) : '-'}/100 did not meet the 75/100 threshold.
              </div>
            </div>
          </div>
          <RejectionList reasons={decision.rejection_reasons} />
          {!Array.isArray(decision.rejection_reasons) || decision.rejection_reasons.length === 0 ? (
            <div className="mt-3 rounded-xl bg-warning/10 border border-warning/30 p-3 flex items-center gap-2">
              <FiAlertTriangle size={14} className="text-warning shrink-0" />
              <span className="text-xs text-muted">
                Setup is missing the required major confirmations to form a tradeable signal.
              </span>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
