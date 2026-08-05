import React from 'react';
import { motion } from 'framer-motion';
import Card from '../ui/Card';

export default function StatCard({ label, value, sub, icon, trend = 'neutral', delay = 0 }) {
  const trendColor =
    trend === 'positive' ? 'text-buy' : trend === 'negative' ? 'text-sell' : 'text-muted';

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay }}
    >
      <Card hover className="flex items-center gap-4">
        {icon && (
          <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-primary/15 text-primary shrink-0">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <p className="text-sm text-muted">{label}</p>
          <p className="text-xl font-bold text-white truncate">{value}</p>
          {sub && <p className={`text-xs font-medium ${trendColor}`}>{sub}</p>}
        </div>
      </Card>
    </motion.div>
  );
}
