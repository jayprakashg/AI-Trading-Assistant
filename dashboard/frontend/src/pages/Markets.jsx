import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiMaximize,
  FiMinimize,
  FiCpu,
  FiTrendingUp,
  FiActivity,
  FiBarChart2,
  FiMove,
  FiPenTool,
} from 'react-icons/fi';
import { useLivePrice } from '../hooks/useLivePrice';
import { useTrades } from '../hooks/useTrades';
import { fetchChartAnalysis } from '../services/chartAnalysis';
import { fetchMarketData } from '../services/api';
import MarketToolbar from '../components/market/MarketToolbar';
import AllAnalysisPanel from '../components/market/AllAnalysisPanel';
import RecentSignals from '../components/market/RecentSignals';
import MarketBottomSection from '../components/market/MarketBottomSection';
import AdvancedChart from '../components/chart/AdvancedChart';
import { useToast } from '../context/ToastContext';
import { useMarket } from '../context/MarketContext';
import { useSignalMonitor } from '../context/SignalMonitorContext';
import { normalizeCandles } from '../utils/candleCleaner';

// Bottom timeframe selector — all values the backend supports.
const BOTTOM_TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h', '1d'];

// Canonical display labels for the bottom selector.
const TF_LABELS = { '1m': '1m', '5m': '5m', '15m': '15m', '1h': '1H', '4h': '4H', '1d': '1D' };

const INDICATOR_PREF_KEY = 'market_indicator_state';

/** Load a persisted indicator toggle preference (defaults to `fallback`). */
function loadIndicatorPref(key, fallback) {
  try {
    const raw = window.localStorage.getItem(INDICATOR_PREF_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return typeof parsed[key] === 'boolean' ? parsed[key] : fallback;
  } catch {
    return fallback;
  }
}

/** Persist an indicator toggle preference to localStorage. */
function saveIndicatorPref(key, value) {
  try {
    const raw = window.localStorage.getItem(INDICATOR_PREF_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    parsed[key] = value;
    window.localStorage.setItem(INDICATOR_PREF_KEY, JSON.stringify(parsed));
  } catch {
    /* ignore storage errors */
  }
}

/**
 * Professional dark trading dashboard (Market View).
 *
 * Layout:
 *   1. Flat toolbar (symbols, timeframe, tools, voice, search, LIVE, fullscreen, refresh)
 *   2. Main grid: large candlestick chart (left/center) + scrollable "All Analysis"
 *      panel (right)
 *   3. Recent Signals section below the chart
 *   4. Bottom tabbed section (signals, positions, history, journal, performance, news, calendar)
 *   5. Bottom timeframe selector
 *
 * Focused on HIGH-PROBABILITY trade detection. The chart preserves zoom, pan,
 * crosshair and all analysis overlays. Voice alerts are toggled from the toolbar.
 */
export default function Markets() {
  const { settings } = useOutletContext?.() || {};
  const { symbol, timeframe, setSymbol, setTimeframe } = useMarket();
  const { voiceEnabled, setVoiceEnabled } = useSignalMonitor();
  const { success, error: notifyError } = useToast();
  const symbols = settings?.symbols || ['BTCUSDT', 'ETHUSDT', 'XRPUSDT', 'XAUUSD'];
  const timeframes = settings?.timeframes || ['15m', '1h', '4h', '1d'];

  const [indicatorsOn, setIndicatorsOn] = useState(true);
  const [smartMoneyOn, setSmartMoneyOn] = useState(true);
  const [alertsOn, setAlertsOn] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  // Chart height — ~68vh clamped to a sane range.
  const [chartHeight, setChartHeight] = useState(() =>
    Math.max(400, Math.min(window.innerHeight * 0.68, window.innerHeight - 240))
  );

  useEffect(() => {
    const onResize = () => {
      setChartHeight(
        Math.max(400, Math.min(window.innerHeight * 0.68, window.innerHeight - 240))
      );
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Indicator toggles for the chart (OFF by default; persisted).
  const [indEMA, setIndEMA] = useState(() => loadIndicatorPref('ema', false));
  const [indRSI, setIndRSI] = useState(() => loadIndicatorPref('rsi', false));
  const [indV, setIndV] = useState(() => loadIndicatorPref('volume', false));
  const [indATR, setIndATR] = useState(() => loadIndicatorPref('atr', false));
  const [indSM, setIndSM] = useState(() => loadIndicatorPref('smartMoney', false));

  useEffect(() => saveIndicatorPref('ema', indEMA), [indEMA]);
  useEffect(() => saveIndicatorPref('rsi', indRSI), [indRSI]);
  useEffect(() => saveIndicatorPref('volume', indV), [indV]);
  useEffect(() => saveIndicatorPref('atr', indATR), [indATR]);
  useEffect(() => saveIndicatorPref('smartMoney', indSM), [indSM]);

  // Chart visual style.
  const [chartStyle, setChartStyle] = useState(() => {
    try {
      const saved = window.localStorage.getItem('market_chart_style');
      return saved === 'tradingview' ? 'tradingview' : 'standard';
    } catch {
      return 'standard';
    }
  });
  const handleStyleChange = useCallback((next) => {
    setChartStyle(next);
    try {
      window.localStorage.setItem('market_chart_style', next);
    } catch {
      /* ignore storage errors */
    }
  }, []);

  const chartRef = useRef(null);
  const workspaceRef = useRef(null);

  const [candles, setCandles] = useState([]);
  const [chartLoading, setChartLoading] = useState(true);
  const [analysis, setAnalysis] = useState(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);

  const { trades, loading: tradesLoading, analytics } = useTrades(100);

  // Keep a live reference to the latest candles.
  const candlesRef = useRef(candles);
  useEffect(() => {
    candlesRef.current = candles;
  }, [candles]);

/**
   * Fold a real-time forming candle into the chart.
   *
   * The live source (`/api/market-prices`) returns a bucket-aligned forming
   * candle. On every tick (~1s) we merge ONLY the current forming candle —
   * historical candles are NEVER mutated and the historical array is NEVER
   * reloaded on a tick (no setData / no historical refetch).
   *
   * Merge rules (prevents artificial long wicks):
   *   - Same bucket (incoming ts === last candle ts):
   *       open  stays unchanged,
   *       high  = max(current high, live price),
   *       low   = min(current low,  live price),
   *       close = live price.
   *   - New timeframe bucket (incoming ts differs):
   *       open = high = low = close = first live price.
   *       The previous candle's high/low are NEVER copied into the new candle.
   *   - The backend's liveHigh/liveLow are NOT used for the frontend merge
   *     (they can inherit the previous candle's range and create a wick).
   *   - OHLC is clamped so high >= max(open, close) and low <= min(open, close).
   *
   * All updates go through `chartRef.updateLiveCandle` which calls
   * `candleSeries.update(currentCandle)` — the historical dataset, zoom, pan,
   * crosshair, analysis overlays and indicator last-points are updated in
   * place and preserved.
   */
const applyLivePrice = useCallback((live) => {
    const liveSymbol = live?.symbol;
    const liveTf = live?.timeframe;
    const liveSource = live?.data_source ?? 'UNKNOWN';
    // Guard: ignore any stale response from an old symbol/timeframe.
    if (liveSymbol && liveSymbol !== symbol) {
      if (typeof console !== 'undefined') {
        console.warn(
          `[LIVE GUARD] stale symbol ignored live=${liveSymbol} current=${symbol} timeframe=${liveTf}`
        );
      }
      return;
    }
    if (liveTf && liveTf !== timeframe) {
      if (typeof console !== 'undefined') {
        console.warn(
          `[LIVE GUARD] stale timeframe ignored live=${liveTf} current=${timeframe} symbol=${liveSymbol}`
        );
      }
      return;
    }

    const ts = Number(live?.timestamp);
    if (!Number.isFinite(ts) || ts <= 0) return;
    const price = Number(live.close ?? live.price);
    if (!Number.isFinite(price) || price <= 0) return;
    const volume = Number.isFinite(Number(live.volume)) ? Number(live.volume) : 0;

    const arr = candlesRef.current;
    if (!Array.isArray(arr) || arr.length === 0) return;

    const last = arr[arr.length - 1];
    const lastTs = last ? Number(last.timestamp) : NaN;
    const samePeriod = last && lastTs === ts;

    // [LIVE TRACE] log the last historical candle OHLC before every live update.
    if (typeof console !== 'undefined' && last) {
      console.log(
        `[LIVE TRACE PRE] symbol=${symbol} timeframe=${timeframe} data_source=${liveSource} ` +
          `lastHistTs=${lastTs} lastHistOHLC=[${last.open} ${last.high} ${last.low} ${last.close}] ` +
          `incomingTs=${ts} incomingPrice=${price} samePeriod=${samePeriod}`
      );
    }

    let next;
    if (samePeriod) {
      // [LIVE TRACE] log the current forming candle BEFORE update.
      if (typeof console !== 'undefined') {
        console.log(
          `[LIVE TRACE BEFORE] forming ts=${lastTs} o=${last.open} h=${last.high} ` +
            `l=${last.low} c=${last.close} incomingTs=${ts} incomingPrice=${price}`
        );
      }
      // Update ONLY the current forming candle in place. open stays fixed.
      const o = Number(last.open) || price;
      const h = Math.max(Number(last.high) || price, price);
      const l = Math.min(Number(last.low) || price, price);
      // Clamp so high >= max(open, close) and low <= min(open, close).
      const high = Math.max(h, o, price);
      const low = Math.min(l, o, price);
      next = [...arr];
      next[next.length - 1] = {
        ...last,
        open: o,
        high,
        low,
        close: price,
        volume,
      };
    } else {
      // NEW timeframe bucket — open = high = low = close = first live price.
      // Never inherit the previous candle's high/low (that causes long wicks).
      if (typeof console !== 'undefined') {
        console.log(
          `[APPLY LIVE CANDLE] ROLLOVER → new candle ts=${ts} price=${price} ` +
            `(prev lastTs=${Number.isFinite(lastTs) ? lastTs : '-'})`
        );
      }
      next = [
        ...arr,
        {
          timestamp: ts,
          open: price,
          high: price,
          low: price,
          close: price,
          volume,
        },
      ];
      if (next.length > 400) next = next.slice(next.length - 300);
    }

    candlesRef.current = next;
    // Imperative series update — no full reload, no fitContent-on-every-tick.
    const formed = next[next.length - 1];
    if (typeof console !== 'undefined') {
      console.log(
        `[LIVE TRACE AFTER] forming o=${formed.open} h=${formed.high} l=${formed.low} ` +
          `c=${formed.close} ts=${formed.timestamp} prevCandleTs=${Number.isFinite(lastTs) ? lastTs : '-'} ` +
          `data_source=${liveSource} update=${samePeriod ? 'in-place' : 'new'}`
      );
    }
    chartRef.current?.updateLiveCandle?.(next);
  }, [symbol, timeframe]);

  // Live price source: poll /api/market-prices (REAL market data, ~1s).
  // /ws/signals is reserved exclusively for trade signals and is NOT used for
  // candle prices. useLivePrice re-subscribes + cleans up on symbol/timeframe
  // change so only ONE live updater is active at a time.
  const { status: connectionStatus } = useLivePrice({
    symbol,
    timeframe,
    onPrice: applyLivePrice,
    intervalMs: 1000,
  });

  // Load candle data whenever symbol/timeframe change. The raw backend records
  // are normalized (validated OHLC, sorted, deduped, Unix seconds timestamps)
  // so the chart correctly renders all historical candles.
  useEffect(() => {
    let cancelled = false;
    setChartLoading(true);
    setAnalysis(null);
    setCandles([]);
fetchMarketData(symbol, timeframe, 300)
      .then((data) => {
        const normalized = normalizeCandles(data || []);
        if (typeof console !== 'undefined') {
          console.log(
            `[HISTORICAL] ${symbol} ${timeframe} raw=${Array.isArray(data) ? data.length : 0} ` +
              `normalized=${normalized.length} firstTs=${normalized[0]?.timestamp} ` +
              `lastTs=${normalized[normalized.length - 1]?.timestamp}`
          );
        }
        if (!cancelled) setCandles(normalized);
      })
      .catch((e) => {
        if (typeof console !== 'undefined') {
          console.warn('[HISTORICAL] FAILED', e);
        }
        if (!cancelled) setCandles([]);
      })
      .finally(() => {
        if (!cancelled) setChartLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [symbol, timeframe]);

  // Draw analysis overlays whenever analysis changes.
  useEffect(() => {
    if (analysis && chartRef.current) {
      chartRef.current.clearAnalysis?.();
      chartRef.current.drawAnalysis(analysis);
    } else if (chartRef.current) {
      chartRef.current.clearAnalysis?.();
    }
  }, [analysis, smartMoneyOn]);

  const handleAnalyze = useCallback(async () => {
    if (analysisLoading) return;
    setAnalysisLoading(true);
    try {
      const result = await fetchChartAnalysis(symbol, timeframe, 300);
      setAnalysis(result);
      if (chartRef.current) {
        chartRef.current.clearAnalysis?.();
        chartRef.current.drawAnalysis(result);
      }
      success('Analysis complete');
    } catch (err) {
      notifyError(err?.response?.data?.detail || err?.message || 'Analysis failed');
    } finally {
      setAnalysisLoading(false);
    }
  }, [symbol, timeframe, analysisLoading, success, notifyError]);

const handleRefresh = useCallback(() => {
    setChartLoading(true);
    fetchMarketData(symbol, timeframe, 300)
      .then((data) => setCandles(normalizeCandles(data || [])))
      .catch(() => {})
      .finally(() => setChartLoading(false));
    success('Market data refreshed');
  }, [symbol, timeframe, success]);

  const toggleFullscreen = useCallback(() => {
    if (!workspaceRef.current) return;
    if (!document.fullscreenElement) {
      workspaceRef.current.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  return (
    <div className="space-y-2 bg-[#131722] min-h-full">
      {/* 1. Flat toolbar */}
      <MarketToolbar
        symbols={symbols}
        timeframes={timeframes}
        selectedSymbol={symbol}
        selectedTimeframe={timeframe}
        onSymbolChange={setSymbol}
        onTimeframeChange={setTimeframe}
        onRefresh={handleRefresh}
        onToggleIndicators={() => setIndicatorsOn((v) => !v)}
        onToggleSmartMoney={() => setSmartMoneyOn((v) => !v)}
        onToggleAlerts={() => setAlertsOn((v) => !v)}
        onToggleFullscreen={toggleFullscreen}
        indicatorsOn={indicatorsOn}
        smartMoneyOn={smartMoneyOn}
        alertsOn={alertsOn}
        connectionStatus={connectionStatus}
        voiceEnabled={voiceEnabled}
        onToggleVoice={() => setVoiceEnabled((v) => !v)}
      />

      {/* 2. Main grid — large chart (left/center) + All Analysis (right) */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-2 items-start">
        {/* Left column: chart + recent signals + bottom section */}
        <div className="space-y-2 min-w-0">
          {/* Chart card */}
          <div ref={workspaceRef} className="bg-[#131722] border border-[#2A2E39]/80 rounded-lg overflow-hidden">
            {/* Indicator header strip */}
            <div className="flex items-center justify-between flex-wrap gap-x-3 gap-y-2 px-3 py-2 border-b border-[#2A2E39]/60 bg-[#1E222D]/50">
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  onClick={() => setIndEMA((v) => !v)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    indEMA ? 'bg-[#2A2E39] text-[#F5C543]' : 'text-[#9598A1] hover:text-white hover:bg-[#2A2E39]/60'
                  }`}
                >
                  <FiTrendingUp size={13} /> EMA
                </button>
                <button
                  onClick={() => setIndRSI((v) => !v)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    indRSI ? 'bg-[#2A2E39] text-[#7E57C2]' : 'text-[#9598A1] hover:text-white hover:bg-[#2A2E39]/60'
                  }`}
                >
                  <FiActivity size={13} /> RSI
                </button>
                <button
                  onClick={() => setIndV((v) => !v)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    indV ? 'bg-[#2A2E39] text-white' : 'text-[#9598A1] hover:text-white hover:bg-[#2A2E39]/60'
                  }`}
                >
                  <FiBarChart2 size={13} /> Volume
                </button>
                <button
                  onClick={() => setIndATR((v) => !v)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    indATR ? 'bg-[#2A2E39] text-[#AB47BC]' : 'text-[#9598A1] hover:text-white hover:bg-[#2A2E39]/60'
                  }`}
                >
                  <FiMove size={13} /> ATR
                </button>
                <button
                  onClick={() => setIndSM((v) => !v)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    indSM ? 'bg-[#2A2E39] text-white' : 'text-[#9598A1] hover:text-white hover:bg-[#2A2E39]/60'
                  }`}
                >
                  <FiPenTool size={13} /> Smart Money
                </button>

                <div className="w-px h-5 bg-[#2A2E39] mx-1" />

                {/* Chart Style segmented toggle */}
                <div className="flex items-center rounded-md bg-[#2A2E39]/60 p-0.5">
                  <button
                    onClick={() => handleStyleChange('standard')}
                    className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                      chartStyle === 'standard' ? 'bg-[#2962FF] text-white' : 'text-[#9598A1] hover:text-white'
                    }`}
                  >
                    Standard
                  </button>
                  <button
                    onClick={() => handleStyleChange('tradingview')}
                    className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                      chartStyle === 'tradingview' ? 'bg-[#2962FF] text-white' : 'text-[#9598A1] hover:text-white'
                    }`}
                  >
                    TradingView Style
                  </button>
                </div>

                <button
                  onClick={handleAnalyze}
                  disabled={analysisLoading}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#2962FF] hover:bg-[#1E4BD8] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  <FiCpu size={13} className={analysisLoading ? 'animate-spin' : ''} />
                  {analysisLoading ? 'Analyzing…' : 'Analyze'}
                </button>

                <button
                  onClick={toggleFullscreen}
                  className="flex items-center justify-center w-7 h-7 rounded-md text-[#9598A1] hover:text-white hover:bg-[#2A2E39]/60 transition-colors"
                  title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                >
                  {fullscreen ? <FiMinimize size={14} /> : <FiMaximize size={14} />}
                </button>
              </div>
            </div>

            {/* Chart */}
            <div className="relative" style={{ height: chartHeight }}>
              {chartLoading && (
                <div className="absolute inset-0 bg-[#131722]/60 animate-pulse z-10" />
              )}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.35 }}
                className="w-full h-full"
              >
                <AdvancedChart
                  ref={chartRef}
                  candles={candles}
                  symbol={symbol}
                  timeframe={timeframe}
                  height={chartHeight}
                  style={chartStyle}
                  loading={chartLoading}
                  indicators={{
                    ema: indEMA,
                    rsi: indRSI,
                    volume: indV,
                    atr: indATR,
                    smartMoney: indSM,
                  }}
                />
              </motion.div>
            </div>
          </div>

          {/* 3. Recent Signals — below the chart */}
          <RecentSignals />

          {/* 4. Bottom tabbed section */}
          <MarketBottomSection
            trades={trades}
            tradesLoading={tradesLoading}
            analytics={analytics}
          />
        </div>

        {/* Right column: All Analysis panel (fixed/sticky) */}
        <div className="min-w-0">
          <AllAnalysisPanel
            analysis={analysis}
            candles={candles}
            timeframe={timeframe}
            loading={analysisLoading}
          />
        </div>
      </div>

      {/* 5. Bottom timeframe selector */}
      <div className="flex items-center justify-center gap-1 px-3 py-1.5 bg-[#1E222D]/60 border border-[#2A2E39]/60 rounded-lg">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#9598A1] mr-2">
          Time
        </span>
        {BOTTOM_TIMEFRAMES.map((tf) => {
          const active = tf === timeframe;
          return (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#2962FF] text-white'
                  : 'text-[#9598A1] hover:text-white hover:bg-[#2A2E39]/60'
              }`}
            >
              {TF_LABELS[tf] || tf}
            </button>
          );
        })}
      </div>
    </div>
  );
}
