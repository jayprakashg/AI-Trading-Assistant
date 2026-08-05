import React from 'react';
import { motion } from 'framer-motion';
import { FiArrowUpRight, FiArrowDownRight } from 'react-icons/fi';
import { getMarketMeta } from '../../utils/marketMeta';
import { formatPrice, formatPercent } from '../../utils/formatters';
import Card from '../ui/Card';

export default function MarketCard({ symbol, price, change24h, delay = 0, onClick }) {
  const meta = getMarketMeta(symbol);
  const change = Number(change24h);
  const positive = change >= 0;

  return (
    <motion.button
      whileHover={{ scale: 1.02, y: -2 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className="text-left w-full"
    >
      <Card hover delay={delay} className="cursor-pointer">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div
              className="flex items-center justify-center w-11 h-11 rounded-2xl font-bold text-base"
              style={{ backgroundColor: `${meta.color}22`, color: meta.color }}
            >
              {meta.icon}
            </div>
            <div>
              <p className="font-semibold text-white leading-tight">{meta.symbol}</p>
              <p className="text-sm text-muted leading-tight">{meta.name}</p>
            </div>
          </div>
          <span
            className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${
              positive ? 'text-buy bg-buy/10' : 'text-sell bg-sell/10'
            }`}
          >
            {positive ? <FiArrowUpRight size={14} /> : <FiArrowDownRight size={14} />}
            {formatPercent(change)}
          </span>
        </div>

        <p className="text-2xl font-bold text-white mb-3">{formatPrice(price, meta.digits)}</p>

        {/* Trend sparkline placeholder bar */}
        <div className="flex items-center gap-2">
          <div className="flex-1 h-1.5 rounded-full bg-surface2 overflow-hidden">
            <div
              className={`h-full rounded-full ${positive ? 'bg-buy' : 'bg-sell'}`}
              style={{ width: `${Math.min(Math.abs(change) * 10, 100)}%` }}
            />
          </div>
          <span className={`text-xs font-medium ${positive ? 'text-buy' : 'text-sell'}`}>
            {positive ? 'Bullish' : 'Bearish'}
          </span>
        </div>
      </Card>
    </motion.button>
  );
}
