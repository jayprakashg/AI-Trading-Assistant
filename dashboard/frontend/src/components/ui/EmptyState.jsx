import React from 'react';
import { FiInbox } from 'react-icons/fi';

export default function EmptyState({ message = 'No data available yet.', icon, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <div className="flex items-center justify-center w-16 h-16 rounded-2xl bg-surface2 text-muted mb-4">
        {icon || <FiInbox size={28} />}
      </div>
      <p className="text-muted text-sm max-w-xs">{message}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
