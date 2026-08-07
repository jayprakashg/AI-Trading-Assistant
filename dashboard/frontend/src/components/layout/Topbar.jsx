import React from 'react';
import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiBell, FiMoon, FiSun, FiMenu, FiGrid, FiTrendingUp, FiLayers } from 'react-icons/fi';
import { useTheme } from '../../context/ThemeContext';
import StatusPill from '../ui/StatusPill';

const CENTER_TABS = [
  { to: '/', label: 'Dashboard', icon: FiGrid, end: true },
  { to: '/markets', label: 'Market View', icon: FiTrendingUp },
  { to: '/build-strategy', label: 'Build Strategy', icon: FiLayers },
];

/**
 * Top header — Phase 11.
 * - Left: brand logo (sidebar is hidden in Phase 11) + mobile menu button.
 * - Center: primary navigation tabs (Dashboard / Market View / Build Strategy).
 * - Right: existing header actions unchanged (status, notifications, theme, profile).
 */
export default function Topbar({
  settings,
  selectedSymbol,
  selectedTimeframe,
  onSymbolChange,
  onTimeframeChange,
  connectionStatus,
  onMenuClick,
}) {
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-40 flex items-center gap-2 sm:gap-3 px-3 sm:px-6 h-16 bg-surface/80 backdrop-blur-xl border-b border-border">
      {/* Brand logo */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-primary text-white font-bold text-lg">
          AI
        </div>
        <div className="hidden sm:block leading-tight">
          <p className="font-bold text-white text-sm leading-tight">AI Trading</p>
          <p className="text-[11px] text-muted leading-tight">Assistant</p>
        </div>
      </div>

      {/* Mobile menu (legacy pages access) */}
      <button
        onClick={onMenuClick}
        className="lg:hidden flex items-center justify-center w-9 h-9 rounded-lg text-muted hover:text-white hover:bg-surface2 transition-colors"
        aria-label="Toggle menu"
      >
        <FiMenu size={20} />
      </button>

      {/* Center navigation tabs */}
      <nav className="flex-1 flex justify-center min-w-0">
        <div className="flex items-center gap-1 bg-base/60 border border-border/60 rounded-xl p-1 overflow-x-auto max-w-full">
          {CENTER_TABS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `relative flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-[13px] font-semibold whitespace-nowrap transition-colors ${
                  isActive ? 'text-white' : 'text-muted hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="topbar-tab-active"
                      className="absolute inset-0 rounded-lg bg-primary/15 border border-primary/20"
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    />
                  )}
                  <Icon size={14} className="relative" />
                  <span className="relative">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Right actions (unchanged) */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Connection status */}
        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-base border border-border">
          <StatusPill status={connectionStatus} pulse={connectionStatus === 'connected'} />
        </div>

        {/* Notifications */}
        <button
          className="relative flex items-center justify-center w-9 h-9 rounded-lg text-muted hover:text-white hover:bg-surface2 transition-colors"
          aria-label="Notifications"
        >
          <FiBell size={19} />
          <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-primary" />
        </button>

        {/* Theme toggle */}
        <button
          onClick={toggleTheme}
          className="flex items-center justify-center w-9 h-9 rounded-lg text-muted hover:text-white hover:bg-surface2 transition-colors"
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        >
          {theme === 'dark' ? <FiSun size={19} /> : <FiMoon size={19} />}
        </button>

        {/* Profile placeholder */}
        <div className="hidden md:flex items-center gap-2 pl-1">
          <div className="flex items-center justify-center w-9 h-9 rounded-full bg-primary/20 text-primary font-bold text-sm">
            A
          </div>
          <div className="hidden lg:block">
            <p className="text-sm font-medium text-white leading-tight">Trader</p>
            <p className="text-xs text-muted leading-tight">Pro</p>
          </div>
        </div>
      </div>
    </header>
  );
}

