import React from 'react';
import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiLayout,
  FiTrendingUp,
  FiActivity,
  FiBriefcase,
  FiBookOpen,
  FiPieChart,
  FiSettings,
  FiChevronLeft,
  FiChevronRight,
} from 'react-icons/fi';

const MENU = [
  { to: '/', label: 'Dashboard', icon: FiLayout, end: true },
  { to: '/markets', label: 'Markets', icon: FiTrendingUp },
  { to: '/signals', label: 'Signals', icon: FiActivity },
  { to: '/paper-trading', label: 'Paper Trading', icon: FiBriefcase },
  { to: '/trade-journal', label: 'Trade Journal', icon: FiBookOpen },
  { to: '/analytics', label: 'Analytics', icon: FiPieChart },
  { to: '/settings', label: 'Settings', icon: FiSettings },
];

export default function Sidebar({ collapsed, onToggle }) {
  return (
    <motion.aside
      animate={{ width: collapsed ? 76 : 248 }}
      transition={{ type: 'spring', stiffness: 260, damping: 28 }}
      className="relative shrink-0 h-screen sticky top-0 bg-surface border-r border-border flex flex-col overflow-hidden"
    >
      {/* Brand */}
      <div className="flex items-center gap-3 h-16 px-4 border-b border-border shrink-0">
        <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-primary text-white font-bold text-lg shrink-0">
          AI
        </div>
        {!collapsed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="overflow-hidden whitespace-nowrap"
          >
            <p className="font-bold text-white leading-tight">AI Trading</p>
            <p className="text-xs text-muted leading-tight">Dashboard</p>
          </motion.div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {MENU.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                isActive
                  ? 'text-white bg-primary/15'
                  : 'text-muted hover:text-white hover:bg-surface2'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.span
                    layoutId="sidebar-active"
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 rounded-r-full bg-primary"
                  />
                )}
                <Icon size={19} className="shrink-0" />
                {!collapsed && (
                  <span className="whitespace-nowrap overflow-hidden">{label}</span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Footer / collapse toggle */}
      <div className="p-3 border-t border-border shrink-0">
        <button
          onClick={onToggle}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-muted hover:text-white hover:bg-surface2 transition-colors"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <FiChevronRight size={18} /> : <FiChevronLeft size={18} />}
          {!collapsed && <span className="text-sm">Collapse</span>}
        </button>
      </div>
    </motion.aside>
  );
}
