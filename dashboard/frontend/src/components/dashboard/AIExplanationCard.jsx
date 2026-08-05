import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { FiCpu, FiCheckCircle, FiXCircle } from 'react-icons/fi';
import { CardHeader } from '../ui/Card';

// Keywords that map explanation text to meaningful signal factors.
const FACTORS = [
  { key: 'ema', label: 'EMA Trend', icon: '📈' },
  { key: 'rsi', label: 'RSI', icon: '📊' },
  { key: 'bos', label: 'Break of Structure', icon: '🔨' },
  { key: 'liquidity', label: 'Liquidity Sweep', icon: '💧' },
  { key: 'fvg', label: 'FVG Retest', icon: '🧩' },
  { key: 'volume', label: 'Volume', icon: '📦' },
  { key: 'break', label: 'Setup', icon: '⚡' },
];

export default function AIExplanationCard({ explanation, direction, confidence, loading = false }) {
  const factors = useMemo(() => {
    if (!explanation) return [];
    const text = explanation.toLowerCase();
    return FACTORS.filter((f) => text.includes(f.key)).slice(0, 6);
  }, [explanation]);

  const bullish = direction === 'long' || direction === 'buy';
  const bearish = direction === 'short' || direction === 'sell';

  return (
    <div className="card">
      <CardHeader
        title="AI Explanation"
        subtitle="Why this signal was generated"
        icon={<FiCpu size={20} />}
      />

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-4 rounded bg-surface2 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          <div className="flex items-start gap-3 mb-4">
            <div
              className={`flex items-center justify-center w-8 h-8 rounded-full shrink-0 ${
                bullish ? 'bg-buy/15 text-buy' : bearish ? 'bg-sell/15 text-sell' : 'bg-warning/15 text-warning'
              }`}
            >
              {bullish ? <FiCheckCircle /> : bearish ? <FiXCircle /> : <FiCpu size={15} />}
            </div>
            <p className="text-sm text-white leading-relaxed">{explanation}</p>
          </div>

          {/* Insight chips */}
          <div className="flex flex-wrap gap-2">
            {factors.length > 0 ? (
              factors.map((f, i) => (
                <motion.span
                  key={f.key}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: i * 0.08 }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface2 text-xs font-medium text-white"
                >
                  <span>{f.icon}</span>
                  {f.label}
                </motion.span>
              ))
            ) : (
              <span className="text-xs text-muted">Derived from live market analysis.</span>
            )}
          </div>

          {confidence > 0 && (
            <div className="mt-4 pt-4 border-t border-border/50">
              <div className="flex items-center justify-between text-sm mb-1.5">
                <span className="text-muted">Overall Confidence</span>
                <span className="font-semibold text-white">{(confidence * 100).toFixed(0)}%</span>
              </div>
              <div className="h-2 rounded-full bg-surface2 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${confidence * 100}%` }}
                  transition={{ duration: 0.8 }}
                  className={`h-full rounded-full ${
                    confidence >= 0.75 ? 'bg-buy' : confidence >= 0.5 ? 'bg-warning' : 'bg-sell'
                  }`}
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
