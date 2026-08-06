import React from 'react';
import { FiBell, FiMoon, FiSun, FiMenu } from 'react-icons/fi';
import { useTheme } from '../../context/ThemeContext';
import StatusPill from '../ui/StatusPill';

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
    <header className="sticky top-0 z-40 flex items-center gap-3 px-4 sm:px-6 h-16 bg-surface/80 backdrop-blur-xl border-b border-border">
      <button
        onClick={onMenuClick}
        className="lg:hidden flex items-center justify-center w-9 h-9 rounded-lg text-muted hover:text-white hover:bg-surface2 transition-colors"
        aria-label="Toggle menu"
      >
        <FiMenu size={20} />
      </button>

      <div className="flex-1" />

      {/* Connection status */}
      <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-base border border-border">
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
      <div className="flex items-center gap-2 pl-1">
        <div className="flex items-center justify-center w-9 h-9 rounded-full bg-primary/20 text-primary font-bold text-sm">
          A
        </div>
        <div className="hidden sm:block">
          <p className="text-sm font-medium text-white leading-tight">Trader</p>
          <p className="text-xs text-muted leading-tight">Pro</p>
        </div>
      </div>
    </header>
  );
}
