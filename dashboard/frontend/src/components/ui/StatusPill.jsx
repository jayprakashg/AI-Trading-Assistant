import React from 'react';

const config = {
  connected: { dot: 'bg-buy', label: 'text-buy', text: 'Connected' },
  connecting: { dot: 'bg-warning', label: 'text-warning', text: 'Connecting' },
  disconnected: { dot: 'bg-sell', label: 'text-sell', text: 'Disconnected' },
  open: { dot: 'bg-primary', label: 'text-primary', text: 'Open' },
  closed: { dot: 'bg-buy', label: 'text-buy', text: 'Closed' },
  active: { dot: 'bg-buy', label: 'text-buy', text: 'Active' },
  pending: { dot: 'bg-warning', label: 'text-warning', text: 'Pending' },
};

export default function StatusPill({ status, className = '', showLabel = true, pulse = false }) {
  const c = config[status] || config.disconnected;
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className={`relative flex h-2.5 w-2.5 ${pulse ? '' : ''}`}>
        <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${c.dot} ${pulse ? 'animate-ping opacity-60' : ''}`} />
        <span className={`absolute inset-0 rounded-full ${c.dot}`} />
      </span>
      {showLabel && <span className={`text-xs font-medium ${c.label}`}>{c.text}</span>}
    </span>
  );
}
