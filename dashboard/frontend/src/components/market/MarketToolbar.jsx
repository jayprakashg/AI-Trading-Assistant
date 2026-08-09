import React, { useMemo, useState } from 'react';
import {
  FiSearch,
  FiRefreshCw,
  FiStar,
  FiLayers,
  FiPenTool,
  FiBell,
  FiChevronDown,
  FiMaximize,
  FiVolume2,
  FiVolumeX,
} from 'react-icons/fi';
import { getMarketMeta } from '../../utils/marketMeta';

const DEFAULT_FAVORITES = ['BTCUSDT', 'ETHUSDT'];

/**
 * Professional flat TradingView-style terminal toolbar.
 * Slim strip (no card) with symbol tabs, timeframe pills and tool toggles.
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
  onToggleFullscreen,
  indicatorsOn = false,
  smartMoneyOn = false,
  alertsOn = false,
  connectionStatus = 'offline',
  voiceEnabled = true,
  onToggleVoice,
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

  const toolBtn = (active) =>
    `flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
      active ? 'bg-[#2A2E39] text-white' : 'text-[#9598A1] hover:text-white hover:bg-[#2A2E39]/60'
    }`;

  return (
    <div className="flex items-center gap-1.5 flex-wrap bg-[#131722] border border-[#2A2E39]/80 rounded-lg px-2 py-1.5">
      {/* Symbol tabs */}
      <div className="flex items-center gap-0.5">
        {symbols.map((s) => {
          const m = getMarketMeta(s);
          const active = s === selectedSymbol;
          return (
            <button
              key={s}
              onClick={() => onSymbolChange(s)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                active ? 'bg-[#2A2E39] text-white' : 'text-[#9598A1] hover:text-white hover:bg-[#2A2E39]/60'
              }`}
              title={m.name}
            >
              <span style={{ color: active ? m.color : undefined }}>{m.icon}</span>
              {m.symbol}
            </button>
          );
        })}
      </div>

      <div className="w-px h-5 bg-[#2A2E39] mx-1" />

      {/* Timeframe pills */}
      <div className="flex items-center gap-0.5">
        {timeframes.map((tf) => {
          const active = tf === selectedTimeframe;
          return (
            <button
              key={tf}
              onClick={() => onTimeframeChange(tf)}
              className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors ${
                active ? 'bg-[#2A2E39] text-[#F5C543]' : 'text-[#9598A1] hover:text-white hover:bg-[#2A2E39]/60'
              }`}
            >
              {tf}
            </button>
          );
        })}
      </div>

      <div className="w-px h-5 bg-[#2A2E39] mx-1" />

      {/* Tool toggles */}
      <button onClick={onToggleIndicators} className={toolBtn(indicatorsOn)}>
        <FiLayers size={13} />
        <span className="hidden sm:inline">Indicators</span>
      </button>
      <button onClick={onToggleSmartMoney} className={toolBtn(smartMoneyOn)}>
        <FiPenTool size={13} />
        <span className="hidden md:inline">Drawing Tools</span>
      </button>
<button onClick={onToggleAlerts} className={toolBtn(alertsOn)}>
        <FiBell size={13} />
        <span className="hidden sm:inline">Alerts</span>
      </button>
      <button
        onClick={onToggleVoice}
        className={toolBtn(voiceEnabled)}
        title={voiceEnabled ? 'Voice alerts on' : 'Voice alerts off'}
      >
        {voiceEnabled ? <FiVolume2 size={13} /> : <FiVolumeX size={13} />}
        <span className="hidden sm:inline">Voice</span>
      </button>

      {/* Symbol search */}
      <div className="relative ml-auto flex items-center">
        <FiSearch className="absolute left-2 top-1/2 -translate-y-1/2 text-[#9598A1]" size={12} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search"
          className="bg-[#1E222D] border border-[#2A2E39] rounded-md pl-6 pr-2 py-1 text-xs text-white placeholder-[#565B66] focus:outline-none focus:border-[#2962FF]/60 w-24 sm:w-28"
        />
        {query && (
          <div className="absolute top-full right-0 mt-1 w-56 z-30 bg-[#1E222D] border border-[#2A2E39] rounded-lg p-1.5 max-h-56 overflow-y-auto shadow-2xl">
            {filtered.length === 0 ? (
              <p className="text-xs text-[#9598A1] px-3 py-2">No matches</p>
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
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md hover:bg-[#2A2E39] transition-colors text-left"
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
                        <span className="block text-xs text-[#9598A1] truncate">{m.name}</span>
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
                      className={`text-sm ${fav ? 'text-warning' : 'text-[#9598A1] hover:text-white'}`}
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
      <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide ml-1">
        <span
          className="w-1.5 h-1.5 rounded-full"
          style={{ backgroundColor: liveDot.color, boxShadow: `0 0 6px ${liveDot.color}` }}
        />
        <span style={{ color: liveDot.color }}>{liveDot.label}</span>
      </span>

      {/* Fullscreen */}
      <button
        onClick={onToggleFullscreen}
        className="flex items-center justify-center w-7 h-7 rounded-md text-[#9598A1] hover:text-white hover:bg-[#2A2E39]/60 transition-colors"
        title="Fullscreen"
      >
        <FiMaximize size={13} />
      </button>

      {/* Refresh */}
      <button
        onClick={onRefresh}
        className="flex items-center justify-center w-7 h-7 rounded-md text-[#9598A1] hover:text-white hover:bg-[#2A2E39]/60 transition-colors"
        title="Refresh"
      >
        <FiRefreshCw size={13} />
      </button>
    </div>
  );
}

