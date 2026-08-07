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
import { useWebSocket } from '../hooks/useWebSocket';
import { useTrades } from '../hooks/useTrades';
import { fetchChartAnalysis } from '../services/chartAnalysis';
import { fetchMarketData } from '../services/api';
import MarketToolbar from '../components/market/MarketToolbar';
import AIDecisionPanel from '../components/market/AIDecisionPanel';
import MarketBottomSection from '../components/market/MarketBottomSection';
import AdvancedChart from '../components/chart/AdvancedChart';
import { useToast } from '../context/ToastContext';

// Bottom timeframe selector — all values the backend supports.
const BOTTOM_TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h', '1d'];

// Canonical display labels for the bottom selector.
const TF_LABELS = { '1m': '1m', '5m': '5m', '15m': '15m', '1h': '1H', '4h': '4H', '1d': '1D' };

/**
 * Professional TradingView-style terminal (Market View).
 *
 * Full width & full height. Layout (top → bottom):
 *   1. Flat toolbar (symbols, timeframe pills, tool toggles, search, LIVE, fullscreen, refresh)
 *   2. Maximised chart card with indicator header strip + crosshair OHLC/EMA legend
 *   3. AI Analysis panel
 *   4. Bottom tabbed section (signals, positions, history, news, calendar)
 *   5. Bottom timeframe selector (1m / 5m / 15m / 1H / 4H / 1D)
 *
 * All existing trading features & functionality are preserved.
 */
export default function Markets() {
  const { selectedSymbol, selectedTimeframe, settings } = useOutletContext();
  const { success, error: notifyError } = useToast();
  const symbols = settings?.symbols || ['BTCUSDT', 'ETHUSDT', 'XRPUSDT', 'XAUUSD'];
  const timeframes = settings?.timeframes || ['15m', '1h', '4h', '1d'];

  const [symbol, setSymbol] = useState(selectedSymbol);
  const [timeframe, setTimeframe] = useState(selectedTimeframe);
  const [indicatorsOn, setIndicatorsOn] = useState(true);
  const [smartMoneyOn, setSmartMoneyOn] = useState(true);
  const [alertsOn, setAlertsOn] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  // Chart height — ~72vh clamped to a sane range (auto-resizes on window resize).
  const [chartHeight, setChartHeight] = useState(() =>
    Math.max(420, Math.min(window.innerHeight * 0.72, window.innerHeight - 220))
  );

  useEffect(() => {
    const onResize = () => {
      setChartHeight(
        Math.max(420, Math.min(window.innerHeight * 0.72, window.innerHeight - 220))
      );
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Indicator toggles for the chart (EMA, RSI, Volume, ATR, Smart Money).
  const [indEMA, setIndEMA] = useState(true);
  const [indRSI, setIndRSI] = useState(true);
  const [indV, setIndV] = useState(true);
  const [indATR, setIndATR] = useState(false);
  const [indSM, setIndSM] = useState(true);

  const chartRef = useRef(null);
  const workspaceRef = useRef(null);

  const [candles, setCandles] = useState([]);
  const [chartLoading, setChartLoading] = useState(true);
  const [analysis, setAnalysis] = useState(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);

  const { status: connectionStatus } = useWebSocket({ symbol, timeframe });

  const { trades, loading: tradesLoading, analytics } = useTrades(100);

  // Load candle data whenever symbol/timeframe change.
  useEffect(() => {
    let cancelled = false;
    setChartLoading(true);
    setAnalysis(null);
    fetchMarketData(symbol, timeframe, 300)
      .then((data) => {
        if (!cancelled) setCandles(data || []);
      })
      .catch(() => {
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
      .then((data) => setCandles(data || []))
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
      />

      {/* 2. Chart card — full width, fixed-height chart, clean terminal border */}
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

        {/* Chart — full width, dynamic height, animated fade-in */}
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

      {/* 3. AI Analysis panel */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: 0.1 }}
      >
        <AIDecisionPanel
          decision={analysis?.decision}
          setup={analysis?.setup}
          trend={analysis?.trend}
          confidence={analysis?.confidence}
          explanation={analysis?.summary}
          loading={analysisLoading}
        />
      </motion.div>

      {/* 4. Bottom tabbed section */}
      <MarketBottomSection
        trades={trades}
        tradesLoading={tradesLoading}
        analytics={analytics}
      />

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

