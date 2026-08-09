import React, { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import { useSettings } from '../../hooks/useSettings';
import { useWebSocket } from '../../hooks/useWebSocket';
import { useMarket } from '../../context/MarketContext';

// Pages that render full-width & full-height (no horizontal padding).
const FULL_BLEED_ROUTES = new Set(['/', '/markets', '/build-strategy']);

/**
 * App layout — Phase 11.
 * - Legacy Sidebar code is kept intact but hidden in Phase 11; only the new
 *   Topbar header tabs are visible for primary navigation.
 * - Mobile drawer still provides access to the legacy pages (Signals, Paper
 *   Trading, Trade Journal, Analytics, Settings).
 * - Full-bleed routes get no horizontal padding so Dashboard / Market View /
 *   Build Strategy fill the full content area (100vw × 100vh).
 * - Smooth tab transitions via AnimatePresence + motion wrapper on <Outlet />.
 */
export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const { settings, loading } = useSettings();

  const { symbol: selectedSymbol, timeframe: selectedTimeframe, setSymbol, setTimeframe } = useMarket();

  // Sync from settings when loaded (only when NOT already set by user).
  React.useEffect(() => {
    if (settings?.symbol) setSymbol(settings.symbol);
    if (settings?.timeframe) setTimeframe(settings.timeframe);
  }, [settings?.symbol, settings?.timeframe, setSymbol, setTimeframe]);

  const { status } = useWebSocket({
    symbol: selectedSymbol,
    timeframe: selectedTimeframe,
  });

  const isFullBleed = FULL_BLEED_ROUTES.has(location.pathname);
  const context = { selectedSymbol, selectedTimeframe, settings, loading };

  return (
    <div className="flex min-h-screen bg-base">
      {/* Legacy sidebar — kept for future use, hidden in Phase 11 */}
      <div className="hidden">
        <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
      </div>

      {/* Mobile drawer — legacy page access */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
            />
            <motion.div
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="fixed left-0 top-0 z-50 h-screen"
            >
              <Sidebar collapsed={false} onToggle={() => setMobileOpen(false)} />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main column */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <Topbar
          settings={settings}
          selectedSymbol={selectedSymbol}
          selectedTimeframe={selectedTimeframe}
          onSymbolChange={setSymbol}
          onTimeframeChange={setTimeframe}
          connectionStatus={status}
          onMenuClick={() => setMobileOpen(true)}
        />

        <main
          className={`flex-1 min-h-0 overflow-y-auto ${
            isFullBleed ? '' : 'p-4 sm:p-6'
          }`}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className={isFullBleed ? 'h-full' : 'h-full'}
            >
              <Outlet context={context} />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

