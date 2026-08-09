import React, { createContext, useContext, useMemo, useState } from 'react';

/**
 * Global market selection context.
 *
 * Holds the currently selected symbol/timeframe at the app level so that any
 * component (e.g. the global High-Probability popup's "View on Chart" action)
 * can switch the chart, regardless of which page is currently active.
 */
const MarketContext = createContext(null);

export function MarketProvider({ children }) {
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [timeframe, setTimeframe] = useState('1h');

  const value = useMemo(
    () => ({ symbol, timeframe, setSymbol, setTimeframe }),
    [symbol, timeframe]
  );

  return <MarketContext.Provider value={value}>{children}</MarketContext.Provider>;
}

export function useMarket() {
  const ctx = useContext(MarketContext);
  if (!ctx) throw new Error('useMarket must be used within a MarketProvider');
  return ctx;
}

export default MarketProvider;
