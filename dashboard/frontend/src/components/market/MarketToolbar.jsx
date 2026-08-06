import React, { useMemo, useState } from 'react';
import { FiSearch, FiRefreshCw, FiStar, FiLayers, FiPenTool, FiBell, FiChevronDown } from 'react-icons/fi';
import { getMarketMeta } from '../../utils/marketMeta';

const DEFAULT_FAVORITES = ['BTCUSDT', 'ETHUSDT'];

/**
 * Compact TradingView-style top toolbar for the Markets trading terminal.
 * Slim strip (no card) with symbol tabs, timeframe pills, and tool toggles.
 */
export default function MarketToolbar({
  symbols = [],
  timeframes = [],
  selectedSymbol,
  selectedTimeframe,
  onSymbolChange,
  onTimeframeChange,
onRefresh,
  onToggleIndicators,
  onToggleSmartMoney,
  onToggleAlerts,
  indicatorsOn = false,
  smartMoneyOn = false,
  alertsOn = false,
  connectionStatus = 'offline',
  favorites = DEFAULT_FAVORITES,
}) {
  const [query, setQuery] = useState('');
  const [favoritesList, setFavoritesList] = useState(favorites);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return symbols;
    return symbols.filter(
      (s) => s.toLowerCase().includes(q) || getMarketMeta(s).name.toLowerCase().includes(q)
    );
  }, [symbols, query]);

  const liveDot =
    connectionStatus === 'connected'
      ? { color: '#22C55E', label: 'LIVE' }
      : connectionStatus === 'connecting'
      ? { color: '#F59E0B', label: 'CONNECTING' }
      : { color: '#EF4444', label: 'OFFLINE' };

  return (
    <div className="flex items-center gap-2 flex-wrap bg-surface border border-border rounded-card px-2.5 py-2 shadow-card">
      {/* Symbol tabs */}
      <div className="flex items-center gap-0.5">
        {symbols.map((s) => {
          const m = getMarketMeta(s);
          const active = s === selectedSymbol;
          return (
            <button
              key={s}
              onClick={() => onSymbolChange(s)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                active
                  ? 'bg-primary/15 text-white'
                  : 'text-muted hover:text-white hover:bg-surface2'
              }`}
              title={m.name}
            >
              <span style={{ color: active ? m.color : undefined }}>{m.icon}</span>
              {m.symbol}
            </button>
          );
        })}
      </div>

      <div className="w-px h-5 bg-border mx-1" />

      {/* Timeframe pills */}
      <div className="flex items-center gap-0.5">
        {timeframes.map((tf) => {
          const active = tf === selectedTimeframe;
          return (
            <button
              key={tf}
              onClick={() => onTimeframeChange(tf)}
              className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors ${
                active ? 'bg-primary/20 text-primary' : 'text-muted hover:text-white hover:bg-surface2'
              }`}
            >
              {tf}
            </button>
          );
        })}
      </div>

      <div className="w-px h-5 bg-border mx-1" />

      {/* Tool toggles */}
      <button
        onClick={onToggleIndicators}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
          indicatorsOn ? 'bg-primary/15 text-primary' : 'text-muted hover:text-white hover:bg-surface2'
        }`}
      >
        <FiLayers size={13} />
        Indicators
      </button>
      <button
        onClick={onToggleSmartMoney}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
          smartMoneyOn ? 'bg-primary/15 text-primary' : 'text-muted hover:text-white hover:bg-surface2'
        }`}
      >
        <FiPenTool size={13} />
        Smart Money
      </button>
      <button
        onClick={onToggleAlerts}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
          alertsOn ? 'bg-primary/15 text-primary' : 'text-muted hover:text-white hover:bg-surface2'
        }`}
      >
        <FiBell size={13} />
        Alerts
      </button>

      {/* Symbol search */}
      <div className="relative ml-auto flex items-center">
        <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" size={13} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search"
          className="bg-base border border-border rounded-lg pl-8 pr-2 py-1.5 text-xs text-white placeholder-muted focus:outline-none focus:border-primary/50 w-28"
        />
        {query && (
          <div className="absolute top-full right-0 mt-1 w-56 z-30 bg-surface border border-border rounded-card p-1.5 max-h-56 overflow-y-auto shadow-card">
            {filtered.length === 0 ? (
              <p className="text-xs text-muted px-3 py-2">No matches</p>
            ) : (
              filtered.map((s) => {
                const m = getMarketMeta(s);
                const fav = favoritesList.includes(s);
                return (
                  <button
                    key={s}
                    onClick={() => {
                      onSymbolChange(s);
                      setQuery('');
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg hover:bg-surface2 transition-colors text-left"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-6 h-6 rounded-md text-[10px] font-bold flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${m.color}22`, color: m.color }}
                      >
                        {m.icon}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-white truncate">{s}</span>
                        <span className="block text-xs text-muted truncate">{m.name}</span>
                      </span>
                    </span>
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        setFavoritesList((prev) =>
                          prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]
                        );
                      }}
                      className={`text-sm ${fav ? 'text-warning' : 'text-muted hover:text-white'}`}
                    >
                      <FiStar size={13} fill={fav ? 'currentColor' : 'none'} />
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

{/* Live indicator */}
      <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide">
        <span
          className="w-1.5 h-1.5 rounded-full"
          style={{ backgroundColor: liveDot.color, boxShadow: `0 0 6px ${liveDot.color}` }}
        />
        <span style={{ color: liveDot.color }}>{liveDot.label}</span>
      </span>

      {/* Refresh */}
      <button
        onClick={onRefresh}
        className="flex items-center justify-center w-7 h-7 rounded-lg text-muted hover:text-white hover:bg-surface2 transition-colors"
        title="Refresh"
      >
        <FiRefreshCw size={14} />
      </button>
    </div>
  );
}
