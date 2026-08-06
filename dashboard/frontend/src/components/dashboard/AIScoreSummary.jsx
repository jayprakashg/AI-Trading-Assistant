import React from 'react';
import { motion } from 'framer-motion';
import { FiCpu, FiZap } from 'react-icons/fi';
import Badge from '../ui/Badge';
import Card from '../ui/Card';
import { formatNumber } from '../../utils/formatters';

function scoreDetails(score) {
  if (score >= 75) return { color: '#22C55E', label: 'High Conviction', variant: 'buy' };
  if (score >= 60) return { color: '#F59E0B', label: 'Moderate', variant: 'warning' };
  if (score >= 40) return { color: '#F59E0B', label: 'Speculative', variant: 'warning' };
  return { color: '#EF4444', label: 'Low Conviction', variant: 'sell' };
}

function toDirection(signal) {
  const dir = (signal?.direction || '').toLowerCase();
  if (dir === 'long' || dir === 'buy') return { label: 'BUY', variant: 'buy' };
  if (dir === 'short' || dir === 'sell') return { label: 'SELL', variant: 'sell' };
  return { label: 'NO TRADE', variant: 'wait' };
}

/**
 * Compact AI score + direction summary for the executive dashboard.
 */
export default function AIScoreSummary({ signal, explanation, loading = false, compact = false }) {
  const confidence = signal?.confidence ? Number(signal.confidence) * 100 : 0;
  const score = Math.round(confidence);
  const detail = scoreDetails(score);
  const dir = toDirection(signal);

  return (
    <Card>
      <div className="flex items-center gap-2 mb-5">
        <FiCpu size={18} className="text-primary" />
        <h3 className="text-base font-semibold text-white">AI Score Summary</h3>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-12 rounded-lg bg-surface2 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="flex items-center gap-5">
          {/* Score ring */}
          <div className="relative w-24 h-24 shrink-0">
            <svg viewBox="0 0 96 96" className="w-full h-full -rotate-90">
              <circle cx="48" cy="48" r="42" fill="none" stroke="#243349" strokeWidth="8" />
              <motion.circle
                cx="48"
                cy="48"
                r="42"
                fill="none"
                stroke={detail.color}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 42}
                initial={{ strokeDashoffset: 2 * Math.PI * 42 }}
                animate={{ strokeDashoffset: 2 * Math.PI * 42 * (1 - score / 100) }}
                transition={{ duration: 1, ease: 'easeOut' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-black text-white">{score}</span>
              <span className="text-[10px] text-muted">/100</span>
            </div>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <Badge variant={dir.variant}>
                <FiZap size={12} />
                {dir.label}
              </Badge>
              <span className="text-xs font-medium" style={{ color: detail.color }}>
                {detail.label}
              </span>
            </div>
            <p className="text-xs text-muted mb-1.5">
              Confidence {formatNumber(confidence, 1)}%
            </p>
            <div className="h-2 rounded-full bg-surface2 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, Math.max(0, score))}%` }}
                transition={{ duration: 0.8 }}
                className="h-full rounded-full"
                style={{ backgroundColor: detail.color }}
              />
            </div>
            <p className="text-xs text-muted mt-2 leading-relaxed line-clamp-2">
              {explanation || 'No actionable signal yet.'}
            </p>
          </div>
        </div>
      )}
    </Card>
  );
}
