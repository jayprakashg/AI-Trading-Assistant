import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiTrendingUp,
  FiCpu,
  FiBriefcase,
  FiBookOpen,
  FiBarChart2,
  FiSettings,
} from 'react-icons/fi';
import Card from '../ui/Card';

const ACTIONS = [
  { to: '/markets', label: 'Open Markets', icon: FiTrendingUp, desc: 'Trading workspace' },
  { to: '/paper-trading', label: 'Paper Trading', icon: FiBriefcase, desc: 'Simulated trades' },
  { to: '/trade-journal', label: 'Trade Journal', icon: FiBookOpen, desc: 'Trade history log' },
  { to: '/analytics', label: 'Performance Report', icon: FiBarChart2, desc: 'Analytics & equity' },
  { to: '/settings', label: 'Settings', icon: FiSettings, desc: 'Configure assistant' },
];

/**
 * Quick action launcher for the executive dashboard.
 */
export default function QuickActions({ onAnalyze }) {
  const navigate = useNavigate();

  return (
    <Card hover>
      <div className="flex items-center justify-between mb-5">
        <h3 className="text-base font-semibold text-white">Quick Actions</h3>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <button onClick={onAnalyze} className="btn-primary justify-start !py-3">
          <FiCpu size={17} />
          Analyze Market
        </button>
        {ACTIONS.map(({ to, label, icon: Icon, desc }, i) => (
          <motion.button
            key={to}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            onClick={() => navigate(to)}
            className="flex items-center gap-3 px-4 py-3 rounded-xl bg-surface hover:bg-surface2 border border-border/60 text-left transition-colors group"
          >
            <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-primary/15 text-primary shrink-0 group-hover:bg-primary/25 transition-colors">
              <Icon size={17} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium text-white truncate">{label}</span>
              <span className="block text-xs text-muted truncate">{desc}</span>
            </span>
          </motion.button>
        ))}
      </div>
    </Card>
  );
}
