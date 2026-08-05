import React from 'react';
import { motion } from 'framer-motion';
import { FiZap } from 'react-icons/fi';
import { CardHeader } from '../ui/Card';
import Badge from '../ui/Badge';
import { formatPrice, formatNumber, formatPercent, formatDateTime } from '../../utils/formatters';
import { getMarketMeta } from '../../utils/marketMeta';

function toDirection(signal) {
  const dir = (signal?.direction || '').toLowerCase();
  if (dir === 'long' || dir === 'buy') return 'buy';
  if (dir === 'short' || dir === 'sell') return 'sell';
  return 'wait';
}

function SignalRow({ label, value, valueClass = 'text-white' }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-border/50 last:border-0">
      <span className="text-sm text-muted">{label}</span>
      <span className={`text-sm font-semibold ${valueClass}`}>{value}</span>
    </div>
  );
}

export default function SignalCard({
  signal,
  price,
  expectedProfit,
  symbol,
  timeframe,
  loading = false,
}) {
  const meta = getMarketMeta(symbol);
  const direction = toDirection(signal);
  const confidence = signal?.confidence ? signal.confidence * 100 : 0;

  const badgeVariant = direction === 'buy' ? 'buy' : direction === 'sell' ? 'sell' : 'wait';
  const badgeLabel = direction === 'buy' ? 'Buy' : direction === 'sell' ? 'Sell' : 'Wait';
  const accentClass =
    direction === 'buy' ? 'text-buy' : direction === 'sell' ? 'text-sell' : 'text-warning';

  const confidenceColor =
    confidence >= 75 ? 'bg-buy' : confidence >= 50 ? 'bg-warning' : 'bg-sell';

  return (
    <div className="card overflow-hidden relative">
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-primary via-primary/60 to-transparent" />
      <div className="p-5">
        <CardHeader
          title="AI Signal"
          subtitle={`${meta.name} · ${timeframe}`}
          icon={<FiZap size={20} />}
          action={
            <motion.div
              key={direction}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
            >
              <Badge variant={badgeVariant} pulse className="text-sm !px-4 !py-2">
                {badgeLabel}
              </Badge>
            </motion.div>
          }
        />

        {loading ? (
          <div className="space-y-3 py-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-8 rounded-lg bg-surface2 animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {/* Live price + confidence */}
            <div className="flex items-end justify-between mb-4">
              <div>
                <p className="text-xs text-muted mb-1">Live Price</p>
                <p className="text-3xl font-bold text-white">{formatPrice(price, meta.digits)}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted mb-1">Confidence</p>
<p className={`text-2xl font-bold ${accentClass}`}>{formatNumber(confidence, 0)}%</p>
              </div>
            </div>

            {/* Confidence bar */}
            <div className="h-2.5 rounded-full bg-surface2 overflow-hidden mb-5">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${confidence}%` }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
                className={`h-full rounded-full ${confidenceColor}`}
              />
            </div>

            {/* Signal details */}
            <div className="bg-base rounded-2xl px-4 py-1">
              <SignalRow
                label="Entry"
                value={formatPrice(signal?.entry_price, meta.digits)}
                valueClass={accentClass}
              />
              <SignalRow
                label="Stop Loss"
                value={formatPrice(signal?.stop_loss, meta.digits)}
                valueClass="text-sell"
              />
              <SignalRow
                label="Take Profit"
                value={formatPrice(signal?.take_profit, meta.digits)}
                valueClass="text-buy"
              />
              <SignalRow
                label="Risk : Reward"
                value={signal?.risk_reward ? `1 : ${formatNumber(signal.risk_reward)}` : '-'}
              />
              <SignalRow
                label="Expected Profit"
                value={formatPercent(expectedProfit)}
                valueClass={expectedProfit >= 0 ? 'text-buy' : 'text-sell'}
              />
              <SignalRow
                label="Signal Time"
                value={
                  signal?.created_at
                    ? formatDateTime(signal.created_at)
                    : signal?.metadata?.time
                    ? formatDateTime(signal.metadata.time)
                    : 'Real-time'
                }
              />
            </div>

            {!signal && (
              <p className="text-center text-muted text-sm mt-4">
                No actionable signal yet. Waiting for a clear setup…
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
