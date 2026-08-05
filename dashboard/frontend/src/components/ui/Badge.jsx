import React from 'react';

const styles = {
  buy: 'bg-buy/15 text-buy border-buy/30',
  sell: 'bg-sell/15 text-sell border-sell/30',
  wait: 'bg-warning/15 text-warning border-warning/30',
  neutral: 'bg-primary/15 text-primary border-primary/30',
  success: 'bg-buy/15 text-buy border-buy/30',
  danger: 'bg-sell/15 text-sell border-sell/30',
  warning: 'bg-warning/15 text-warning border-warning/30',
  info: 'bg-primary/15 text-primary border-primary/30',
};

export default function Badge({ variant = 'neutral', children, className = '', pulse = false, ...props }) {
  const base = styles[variant] || styles.neutral;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border ${base} ${pulse ? 'animate-pulse-slow' : ''} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}
