import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FiCalendar,
  FiChevronDown,
  FiChevronUp,
  FiGlobe,
  FiTrendingUp,
  FiAlertTriangle,
} from 'react-icons/fi';
import { formatDateTime } from '../../utils/formatters';

/**
 * EconomicCalendar — floating bottom-left panel.
 *
 * Displays a live, auto-updating feed of upcoming economic events &
 * high-impact market news. Data is procedurally generated on the client
 * (no backend endpoint exists yet for an economic calendar), with realistic
 * macro-events (FOMC, CPI, NFP, ECB, GDP…), countdowns, impact colour coding
 * and periodic "flash" updates that highlight important events.
 */

const IMPACT_STYLE = {
  HIGH: {
    color: '#EF4444',
    bg: 'rgba(239,68,68,0.12)',
    border: 'rgba(239,68,68,0.35)',
    label: 'High',
  },
  MEDIUM: {
    color: '#F59E0B',
    bg: 'rgba(245,158,11,0.12)',
    border: 'rgba(245,158,11,0.35)',
    label: 'Med',
  },
  LOW: {
    color: '#64748B',
    bg: 'rgba(100,116,139,0.12)',
    border: 'rgba(100,116,139,0.35)',
    label: 'Low',
  },
};

const EVENT_POOL = [
  { currency: 'USD', flag: '🇺🇸', name: 'FOMC Interest Rate Decision', impact: 'HIGH', unit: '%', forecast: 5.5 },
  { currency: 'USD', flag: '🇺🇸', name: 'US CPI (YoY)', impact: 'HIGH', unit: '%', forecast: 3.2 },
  { currency: 'USD', flag: '🇺🇸', name: 'US Non-Farm Payrolls', impact: 'HIGH', unit: 'K', forecast: 210 },
  { currency: 'EUR', flag: '🇪🇺', name: 'ECB Main Refinancing Rate', impact: 'HIGH', unit: '%', forecast: 4.25 },
  { currency: 'GBP', flag: '🇬🇧', name: 'BoE Interest Rate Decision', impact: 'HIGH', unit: '%', forecast: 5.25 },
  { currency: 'USD', flag: '🇺🇸', name: 'US GDP (QoQ)', impact: 'MEDIUM', unit: '%', forecast: 2.8 },
  { currency: 'USD', flag: '🇺🇸', name: 'US Initial Jobless Claims', impact: 'MEDIUM', unit: 'K', forecast: 230 },
  { currency: 'EUR', flag: '🇪🇺', name: 'Eurozone CPI Flash (YoY)', impact: 'MEDIUM', unit: '%', forecast: 2.4 },
  { currency: 'USD', flag: '🇺🇸', name: 'US Retail Sales (MoM)', impact: 'MEDIUM', unit: '%', forecast: 0.4 },
  { currency: 'USD', flag: '🇺🇸', name: 'US Unemployment Rate', impact: 'HIGH', unit: '%', forecast: 3.8 },
  { currency: 'CNY', flag: '🇨🇳', name: 'China GDP (YoY)', impact: 'MEDIUM', unit: '%', forecast: 4.9 },
  { currency: 'JPY', flag: '🇯🇵', name: 'BoJ Policy Rate', impact: 'MEDIUM', unit: '%', forecast: -0.1 },
  { currency: 'USD', flag: '🇺🇸', name: 'US Crude Oil Inventories', impact: 'LOW', unit: 'M', forecast: -1.2 },
  { currency: 'USD', flag: '🇺🇸', name: 'US Michigan Consumer Sentiment', impact: 'LOW', unit: '', forecast: 74 },
  { currency: 'EUR', flag: '🇪🇺', name: 'German ZEW Economic Sentiment', impact: 'LOW', unit: '', forecast: 28 },
  { currency: 'USD', flag: '🇺🇸', name: 'US PPI (YoY)', impact: 'MEDIUM', unit: '%', forecast: 2.1 },
];

const NEWS_POOL = [
  { title: 'Oil prices spike 3% as OPEC+ weighs output cuts', impact: 'HIGH', source: 'Reuters' },
  { title: 'Tech stocks rally on upbeat earnings season', impact: 'MEDIUM', source: 'Bloomberg' },
  { title: 'Dollar slips as Treasury yields ease', impact: 'MEDIUM', source: 'FT' },
  { title: 'Fed minutes signal cautious path on rate cuts', impact: 'HIGH', source: 'WSJ' },
  { title: 'Bitcoin volatility rises ahead of CPI release', impact: 'HIGH', source: 'CoinDesk' },
  { title: 'Gold consolidates near record highs', impact: 'LOW', source: 'Kitco' },
  { title: 'EU regulators approve landmark crypto framework', impact: 'MEDIUM', source: 'Reuters' },
  { title: 'Asian markets mixed as investors await central bank cues', impact: 'LOW', source: 'Nikkei' },
];

function minutesBetween(date) {
  return Math.max(0, Math.floor((date.getTime() - Date.now()) / 60000));
}

function buildInitialEvents(count = 6) {
  const now = Date.now();
  const shuffled = [...EVENT_POOL].sort(() => Math.random() - 0.5);
  const minutesOffset = [12, 38, 65, 120, 240, 420];
  return shuffled.slice(0, count).map((evt, i) => ({
    id: `${evt.name}-${i}-${Math.random().toString(36).slice(2, 7)}`,
    ...evt,
    time: new Date(now + minutesOffset[i % minutesOffset.length] * 60000),
    previous: evt.forecast * (0.85 + Math.random() * 0.3),
  }));
}

function buildInitialNews(count = 4) {
  const shuffled = [...NEWS_POOL].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count).map((n, i) => ({
    id: `${n.title}-${i}-${Math.random().toString(36).slice(2, 7)}`,
    ...n,
    ageMinutes: i * 9 + Math.floor(Math.random() * 6),
  }));
}

export default function EconomicCalendar({ className = '' }) {
  const [events, setEvents] = useState(() => buildInitialEvents(6));
  const [news, setNews] = useState(() => buildInitialNews(4));
  const [now, setNow] = useState(Date.now());
  const [tab, setTab] = useState('events');
  const [collapsed, setCollapsed] = useState(false);
  const [highlight, setHighlight] = useState(null);
  const timerRef = useRef(null);

  // Auto-updating ticker — recompute countdowns every 15s.
  useEffect(() => {
    timerRef.current = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timerRef.current);
  }, []);

  // Rotate / refresh events & news periodically to simulate "live" updates.
  useEffect(() => {
    const interval = window.setInterval(() => {
      setEvents((prev) => {
        const upcoming = prev.filter((e) => e.time.getTime() > Date.now());
        const nextCount = 6 - upcoming.length;
        const fresh = buildInitialEvents(nextCount);
        const merged = [...upcoming, ...fresh];
        const next = merged.sort((a, b) => a.time - b.time).slice(0, 6);
        if (next.length > 0) setHighlight(next[0].id);
        window.setTimeout(() => setHighlight(null), 3000);
        return next;
      });
      setNews((prev) => {
        const rotated = prev.map((n) => ({ ...n, ageMinutes: n.ageMinutes + 5 }));
        if (Math.random() < 0.6) {
          const fresh = buildInitialNews(1)[0];
          return [{ ...fresh, ageMinutes: 0 }, ...rotated].slice(0, 4);
        }
        return rotated;
      });
    }, 45000);
    return () => window.clearInterval(interval);
  }, []);

  const highImpactCount = useMemo(() => events.filter((e) => e.impact === 'HIGH').length, [events]);

  const renderEvent = useCallback(
    (e) => {
      const style = IMPACT_STYLE[e.impact] || IMPACT_STYLE.LOW;
      const mins = minutesBetween(e.time);
      const isSoon = mins <= 30;
      return (
        <motion.div
          key={e.id}
          layout
          initial={{ opacity: 0, y: -6 }}
          animate={{
            opacity: 1,
            y: 0,
            backgroundColor: highlight === e.id ? style.bg : 'transparent',
          }}
          transition={{ duration: 0.3 }}
          className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border ${
            isSoon ? 'border' : 'border-transparent'
          }`}
          style={isSoon ? { borderColor: style.border } : undefined}
        >
          <span className="text-base leading-none shrink-0">{e.flag}</span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-white truncate">{e.name}</p>
            <p className="text-[11px] text-muted">
              {e.currency} · {formatDateTime(e.time)}
            </p>
          </div>
          <div className="text-right shrink-0">
            <div
              className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-bold"
              style={{ backgroundColor: style.bg, color: style.color }}
            >
              {style.label}
            </div>
            <p className="text-[11px] font-semibold mt-1" style={{ color: isSoon ? style.color : '#94A3B8' }}>
              {isSoon ? `${mins}m` : formatCountdown(e.time)}
            </p>
          </div>
        </motion.div>
      );
    },
    [highlight]
  );

  const renderNews = useCallback((n) => {
    const style = IMPACT_STYLE[n.impact] || IMPACT_STYLE.LOW;
    return (
      <motion.div
        key={n.id}
        layout
        initial={{ opacity: 0, x: 12 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -12 }}
        className="flex items-start gap-2.5 px-3 py-2 rounded-lg hover:bg-surface2/50 transition-colors"
      >
        <span
          className="flex items-center justify-center w-6 h-6 rounded-md shrink-0 mt-0.5"
          style={{ backgroundColor: style.bg, color: style.color }}
        >
          {n.impact === 'HIGH' ? <FiAlertTriangle size={12} /> : <FiGlobe size={12} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-white leading-snug">{n.title}</p>
          <p className="text-[11px] text-muted mt-0.5">
            {n.source} · {formatTimeAgo(n.ageMinutes)}
          </p>
        </div>
        <span
          className="text-[10px] font-bold uppercase shrink-0 mt-1 px-1.5 py-0.5 rounded"
          style={{ color: style.color, backgroundColor: style.bg }}
        >
          {style.label}
        </span>
      </motion.div>
    );
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.3 }}
      className={`fixed bottom-4 left-4 z-30 w-[min(400px,calc(100vw-2rem))] ${className}`}
    >
      <div className="rounded-card border border-border/70 bg-base/85 backdrop-blur-xl shadow-card overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-2 px-3 py-2.5 bg-surface/60 border-b border-border/60">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-60" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
          </span>
          <FiCalendar size={14} className="text-primary" />
          <span className="text-xs font-bold text-white uppercase tracking-wider">
            Economic Calendar
          </span>
          {highImpactCount > 0 && (
            <span className="ml-auto inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-sell/15 text-sell text-[10px] font-bold">
              <FiTrendingUp size={10} />
              {highImpactCount} high
            </span>
          )}
          <button
            onClick={() => setCollapsed((v) => !v)}
            className="flex items-center justify-center w-6 h-6 rounded-md text-muted hover:text-white hover:bg-surface2 transition-colors"
            aria-label={collapsed ? 'Expand panel' : 'Collapse panel'}
          >
            {collapsed ? <FiChevronUp size={14} /> : <FiChevronDown size={14} />}
          </button>
        </div>

        {/* Tabs */}
        {!collapsed && (
          <>
            <div className="flex gap-1 px-2 pt-2">
              {[
                { key: 'events', label: 'Events', icon: FiCalendar },
                { key: 'news', label: 'News', icon: FiGlobe },
              ].map(({ key, label, icon: Icon }) => {
                const active = tab === key;
                return (
                  <button
                    key={key}
                    onClick={() => setTab(key)}
                    className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                      active ? 'text-white' : 'text-muted hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="calendar-tab"
                        className="absolute inset-0 bg-primary/15 rounded-lg"
                      />
                    )}
                    <Icon size={11} className="relative" />
                    <span className="relative">{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <div className="max-h-[46vh] overflow-y-auto py-1">
              <AnimatePresence mode="popLayout">
                {tab === 'events' ? (
                  <div key="events" className="space-y-0.5">
                    {events.length === 0 && (
                      <p className="text-xs text-muted px-3 py-4 text-center">No upcoming events.</p>
                    )}
                    {events.map(renderEvent)}
                  </div>
                ) : (
                  <div key="news" className="space-y-0.5">
                    {news.length === 0 && (
                      <p className="text-xs text-muted px-3 py-4 text-center">No breaking news.</p>
                    )}
                    {news.map(renderNews)}
                  </div>
                )}
              </AnimatePresence>
            </div>

            <div className="px-3 py-2 border-t border-border/40 bg-surface/30">
              <p className="text-[10px] text-muted">
                Auto-updating live feed · {now ? formatDateTime(new Date(now)) : ''}
              </p>
            </div>
          </>
        )}
      </div>
    </motion.div>
  );
}

function formatCountdown(date) {
  const mins = minutesBetween(date);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
}

function formatTimeAgo(minutes) {
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const h = Math.floor(minutes / 60);
  return `${h}h ago`;
}

