import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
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
import { getMarketMeta } from '../utils/marketMeta';

/**
 * Professional trading terminal (TradingView/CoinGlass style).
 * The ONLY page with a candlestick chart.
 * Layout: compact toolbar → full-width chart (with header strip) → AI panel → bottom tabs.
 * Phase 11: full width & full height (fills the available viewport below the header).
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

  // Dynamic chart height: ~60vh reserved for the chart so the toolbar, AI panel
  // and bottom tabs all fit on one full-height viewport (auto-resized on resize).
  const [chartHeight, setChartHeight] = useState(() =>
    Math.max(360, Math.min(window.innerHeight * 0.6, window.innerHeight - 260))
  );

  useEffect(() => {
    const onResize = () => {
      setChartHeight(
        Math.max(360, Math.min(window.innerHeight * 0.6, window.innerHeight - 260))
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

  const meta = getMarketMeta(symbol);

  return (
    <div className="space-y-3">
      {/* Compact terminal toolbar (symbol, timeframe, tools, refresh) */}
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
        indicatorsOn={indicatorsOn}
        smartMoneyOn={smartMoneyOn}
        alertsOn={alertsOn}
        connectionStatus={connectionStatus}
      />

      {/* Workspace */}
      <div ref={workspaceRef} className="space-y-3">
        {/* FULL-WIDTH Chart */}
        <div className="bg-surface border border-border rounded-card overflow-hidden shadow-card">
{/* Chart header strip with indicator toolbar */}
          <div className="flex items-center justify-between flex-wrap gap-x-3 gap-y-2 px-3 py-2 border-b border-border/60 bg-base/40">
            {/* Indicator toolbar */}
            <div className="flex items-center gap-1 flex-wrap">
              <button
                onClick={() => setIndEMA((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  indEMA ? 'bg-primary/15 text-primary' : 'text-muted hover:text-white hover:bg-surface2'
                }`}
              >
                <FiTrendingUp size={13} /> EMA
              </button>
              <button
                onClick={() => setIndRSI((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  indRSI ? 'bg-primary/15 text-primary' : 'text-muted hover:text-white hover:bg-surface2'
                }`}
              >
                <FiActivity size={13} /> RSI
              </button>
              <button
                onClick={() => setIndV((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  indV ? 'bg-primary/15 text-primary' : 'text-muted hover:text-white hover:bg-surface2'
                }`}
              >
                <FiBarChart2 size={13} /> Volume
              </button>
              <button
                onClick={() => setIndATR((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  indATR ? 'bg-primary/15 text-primary' : 'text-muted hover:text-white hover:bg-surface2'
                }`}
              >
                <FiMove size={13} /> ATR
              </button>
              <button
                onClick={() => setIndSM((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  indSM ? 'bg-primary/15 text-primary' : 'text-muted hover:text-white hover:bg-surface2'
                }`}
              >
                <FiPenTool size={13} /> Smart Money
              </button>

              <div className="w-px h-5 bg-border mx-1" />

              <button
                onClick={handleAnalyze}
                disabled={analysisLoading}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <FiCpu size={13} className={analysisLoading ? 'animate-spin' : ''} />
                {analysisLoading ? 'Analyzing…' : 'Analyze'}
              </button>
              <button
                onClick={toggleFullscreen}
                className="flex items-center justify-center w-7 h-7 rounded-lg text-muted hover:text-white hover:bg-surface2 transition-colors"
                title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              >
                {fullscreen ? <FiMinimize size={14} /> : <FiMaximize size={14} />}
              </button>
            </div>
          </div>

          {/* Chart — full width, dynamic height (75–80vh), auto-resizes on window resize */}
          <div className="p-1.5">
            <div className="relative w-full" style={{ height: chartHeight }}>
              {chartLoading && (
                <div className="absolute inset-0 bg-base/60 animate-pulse z-10 rounded-md" />
              )}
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
            </div>
          </div>
        </div>

        {/* AI Analysis panel — full width, below the chart */}
        <div className="bg-surface border border-border rounded-card shadow-card">
          <AIDecisionPanel
            decision={analysis?.decision}
            setup={analysis?.setup}
            trend={analysis?.trend}
            confidence={analysis?.confidence}
            explanation={analysis?.summary}
            loading={analysisLoading}
          />
        </div>

        {/* BOTTOM — Tabs */}
        <MarketBottomSection
          trades={trades}
          tradesLoading={tradesLoading}
          analytics={analytics}
        />
      </div>
    </div>
  );
}
