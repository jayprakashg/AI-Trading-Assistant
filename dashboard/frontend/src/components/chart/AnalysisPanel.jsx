import React, { useMemo, useState } from 'react';
import { FiTrendingUp, FiTrendingDown, FiMinus, FiCpu } from 'react-icons/fi';
import Badge from '../ui/Badge';
import EmptyState from '../ui/EmptyState';
import AIDecisionCard from './AIDecisionCard';
import { getDrawingTheme } from '../../utils/chartTheme';
import { formatPrice } from '../../utils/formatters';

const TREND_META = {
  bullish: { label: 'Bullish', variant: 'buy', icon: <FiTrendingUp size={14} /> },
  bearish: { label: 'Bearish', variant: 'sell', icon: <FiTrendingDown size={14} /> },
  neutral: { label: 'Neutral', variant: 'neutral', icon: <FiMinus size={14} /> },
};

function DrawingRow({ drawing, expanded, onToggle }) {
  const data = drawing?.data || {};
  const theme = getDrawingTheme(drawing?.kind, data);
  const price = data.price ?? data.start_price ?? data.swept_level ?? data.top;
  const touchCount =
    data.touch_count !== undefined ? (
      <span className="text-xs text-muted">· {data.touch_count} touches</span>
    ) : null;
  const strength =
    drawing?.confidence !== undefined ? (
      <span className="text-xs text-muted">· {(drawing.confidence * 100).toFixed(0)}%</span>
    ) : null;

  return (
    <li className="border-b border-border/40 last:border-0">
      <button
        onClick={onToggle}
        className="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-surface2/40 transition-colors"
      >
        <span
          className="mt-1 h-2.5 w-2.5 rounded-full shrink-0"
          style={{ backgroundColor: theme.color }}
        />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-white">{theme.label}</span>
            {touchCount}
            {strength}
          </div>
          {price !== undefined && (
            <span className="text-xs text-muted block mt-0.5">
              {formatPrice(price)}
            </span>
          )}
        </div>
        <span className="text-muted text-xs">{expanded ? '−' : '+'}</span>
      </button>
      {expanded && drawing?.explanation && (
        <div className="px-4 pb-3 pl-9">
          <p className="text-sm text-muted leading-relaxed">{drawing.explanation}</p>
        </div>
      )}
    </li>
  );
}

export default function AnalysisPanel({ analysis, loading = false }) {
  const [expanded, setExpanded] = useState({});

  const drawings = useMemo(() => analysis?.drawings || [], [analysis]);

  if (loading) {
    return (
      <div className="card p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <FiCpu size={16} className="text-primary" />
          Smart Analysis
        </div>
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-4 rounded bg-surface2 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!analysis || drawings.length === 0) {
    return (
      <div className="card p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-white mb-4">
          <FiCpu size={16} className="text-primary" />
          Smart Analysis
        </div>
        <EmptyState message="Click Analyze to detect support, resistance, SMC levels, and more." />
      </div>
    );
  }

  const trendMeta = TREND_META[analysis.trend] || TREND_META.neutral;
  const setup = analysis.setup;

  return (
    <div className="card overflow-hidden">
      <div className="p-5 pb-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <FiCpu size={16} className="text-primary" />
          Smart Analysis
        </div>
        <div className="flex items-center gap-2">
          {setup && (
            <Badge variant={String(setup.direction).toLowerCase() === 'long' ? 'buy' : 'sell'}>
              {String(setup.direction).toLowerCase() === 'long' ? 'BUY' : 'SELL'}
            </Badge>
          )}
          <Badge variant="neutral">
            {(analysis.confidence * 100).toFixed(0)}% conf
          </Badge>
          <Badge variant={trendMeta.variant}>
            <span className="flex items-center gap-1">{trendMeta.icon}{trendMeta.label}</span>
          </Badge>
        </div>
      </div>

      <AIDecisionCard decision={analysis.decision} />

      {setup && (
        <div className="mx-5 mb-3 p-3 rounded-xl bg-surface2/50 border border-border/50">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
            Trade Setup · {setup.direction}
          </p>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <span className="text-muted text-xs">Entry </span>
              <span className="text-buy font-semibold">{formatPrice(setup.entry)}</span>
            </div>
            <div>
              <span className="text-muted text-xs">Stop </span>
              <span className="text-sell font-semibold">{formatPrice(setup.stop_loss)}</span>
            </div>
          </div>
          {(setup.take_profits || []).map((tp, i) => (
            <div key={i} className="mt-1.5 text-sm">
              <span className="text-muted text-xs">TP{i + 1} </span>
              <span className="text-primary font-semibold">{formatPrice(tp)}</span>
            </div>
          ))}
          <div className="mt-2 text-xs text-muted">
            R/R {(setup.risk_reward ?? 0).toFixed(2)}
          </div>
          <div className="mt-1.5 text-xs text-muted">
            Invalidation <span className="text-sell font-semibold">{formatPrice(setup.stop_loss)}</span>
          </div>
          {setup.summary && (
            <div className="mt-2 text-xs text-muted leading-relaxed">
              <span className="font-semibold uppercase tracking-wider text-muted">Trade Reason </span>
              {setup.summary}
            </div>
          )}
        </div>
      )}

      {analysis.summary && (
        <div className="px-5 pb-2">
          <p className="text-sm text-muted leading-relaxed">{analysis.summary}</p>
        </div>
      )}

      <ul className="mt-1 max-h-80 overflow-y-auto">
        {drawings.map((d, i) => (
          <DrawingRow
            key={`${d.kind}-${i}`}
            drawing={d}
            expanded={!!expanded[i]}
            onToggle={() => setExpanded((prev) => ({ ...prev, [i]: !prev[i] }))}
          />
        ))}
      </ul>
    </div>
  );
}
