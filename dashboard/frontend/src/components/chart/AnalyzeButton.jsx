import React from 'react';
import { FiCpu } from 'react-icons/fi';

/**
 * One-click "Analyze" button that triggers the smart chart analysis.
 */
export default function AnalyzeButton({ onClick, loading = false, disabled = false }) {
  return (
    <button
      onClick={onClick}
      disabled={loading || disabled}
      className="btn-primary"
    >
      <FiCpu size={16} className={loading ? 'animate-spin' : ''} />
      {loading ? 'Analyzing…' : 'Analyze'}
    </button>
  );
}
