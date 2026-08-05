import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import { useSettings } from '../../hooks/useSettings';
import { useWebSocket } from '../../hooks/useWebSocket';

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { settings, loading } = useSettings();

  const [selectedSymbol, setSelectedSymbol] = useState(settings?.symbol || 'BTCUSDT');
  const [selectedTimeframe, setSelectedTimeframe] = useState(settings?.timeframe || '1h');

  // Sync from settings when loaded.
  React.useEffect(() => {
    if (settings?.symbol) setSelectedSymbol(settings.symbol);
    if (settings?.timeframe) setSelectedTimeframe(settings.timeframe);
  }, [settings?.symbol, settings?.timeframe]);

  const { status } = useWebSocket({
    symbol: selectedSymbol,
    timeframe: selectedTimeframe,
  });

  return (
    <div className="flex min-h-screen bg-base">
      {/* Desktop sidebar */}
      <div className="hidden lg:block">
        <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
      </div>

      {/* Mobile sidebar */}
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
              className="fixed left-0 top-0 z-50 h-screen lg:hidden"
            >
              <Sidebar collapsed={false} onToggle={() => setMobileOpen(false)} />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main column */}
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar
          settings={settings}
          selectedSymbol={selectedSymbol}
          selectedTimeframe={selectedTimeframe}
          onSymbolChange={setSelectedSymbol}
          onTimeframeChange={setSelectedTimeframe}
          connectionStatus={status}
          onMenuClick={() => setMobileOpen(true)}
        />
        <main className="flex-1 p-4 sm:p-6">
          <Outlet context={{ selectedSymbol, selectedTimeframe, settings, loading }} />
        </main>
      </div>
    </div>
  );
}
