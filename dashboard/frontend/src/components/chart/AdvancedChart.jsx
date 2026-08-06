import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  AreaSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  createSeriesMarkers,
} from 'lightweight-charts';
import Skeleton from '../ui/Skeleton';
import {
  candlesToSeriesData,
  drawAnalysis,
  clearDrawings,
} from '../../utils/chartDrawings';
import { buildIndicatorData } from '../../utils/indicators';

// Premium TradingView-style dark palette.
const THEME = {
  background: '#0B0E14',
  panel: '#131722',
  text: '#9AA5B8',
  textBright: '#D1D4DC',
  grid: 'rgba(42,46,57,0.12)',
  gridStrong: 'rgba(42,46,57,0.22)',
  border: 'rgba(58,65,82,0.5)',
  crosshair: '#758696',
  up: '#26A69A',
  down: '#EF5350',
  volumeUp: 'rgba(38,166,154,0.5)',
  volumeDown: 'rgba(239,83,80,0.5)',
  ema20: '#F5C543',
  ema50: '#42A5F5',
  atr: '#AB47BC',
  rsiLine: '#7E57C2',
  rsiBand: 'rgba(126,87,194,0.12)',
  rsiOver: 'rgba(239,83,80,0.15)',
  rsiUnder: 'rgba(38,166,154,0.15)',
};

/**
 * Premium TradingView-style candlestick chart with:
 *  - Candles + volume bars (docked pane)
 *  - RSI + ATR + EMA20/50 indicator overlays (toggleable)
 *  - Smart Money (SMC) drawings from AI analysis
 *  - Smooth zoom/pan, styled grid, crosshair, price/time scales
 *  - Auto-sizing + responsive height
 *
 * Exposes via ref:
 *  - drawAnalysis(analysis)
 *  - clearAnalysis()
 *  - setIndicators({ ema, rsi, volume, atr, smartMoney })
 *  - getSeries() / getChart()
 */
const AdvancedChart = forwardRef(function AdvancedChart(
  { candles = [], symbol = 'BTCUSDT', timeframe = '15m', height = 520, indicators = {} },
  ref
) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const candleSeriesRef = useRef(null);
  const volumeSeriesRef = useRef(null);
  const rsiSeriesRef = useRef(null);
  const rsiOverLineRef = useRef(null);
  const rsiUnderLineRef = useRef(null);
  const ema20Ref = useRef(null);
  const ema50Ref = useRef(null);
  const atrSeriesRef = useRef(null);
  const cleanupsRef = useRef([]);
  const indicatorState = useRef({ ema: true, rsi: true, volume: true, atr: false, smartMoney: true });
  const candlesRef = useRef(candles);

  useEffect(() => {
    candlesRef.current = candles;
  }, [candles]);

  // Set visible indicator series.
  const applyVisibility = (series, visible) => {
    if (series) series.applyOptions({ visible });
  };

  useImperativeHandle(ref, () => ({
    drawAnalysis: (analysis) => {
      if (!candleSeriesRef.current) return [];
      cleanupsRef.current = clearDrawings(cleanupsRef.current);
      try {
        createSeriesMarkers(candleSeriesRef.current, []);
      } catch {
        /* ignore */
      }
      cleanupsRef.current = drawAnalysis(
        candlesRef.current,
        analysis,
        candleSeriesRef.current,
        chartRef.current,
        volumeSeriesRef.current
      );
      return cleanupsRef.current;
    },
    clearAnalysis: () => {
      cleanupsRef.current = clearDrawings(cleanupsRef.current);
      if (candleSeriesRef.current) {
        try {
          createSeriesMarkers(candleSeriesRef.current, []);
        } catch {
          /* ignore */
        }
      }
    },
    setIndicators: (next) => {
      const s = indicatorState.current;
      if (next.ema !== undefined) s.ema = next.ema;
      if (next.rsi !== undefined) s.rsi = next.rsi;
      if (next.volume !== undefined) s.volume = next.volume;
      if (next.atr !== undefined) s.atr = next.atr;
      if (next.smartMoney !== undefined) s.smartMoney = next.smartMoney;
      applyVisibility(ema20Ref.current, s.ema);
      applyVisibility(ema50Ref.current, s.ema);
      applyVisibility(rsiSeriesRef.current, s.rsi);
      applyVisibility(rsiOverLineRef.current, s.rsi);
      applyVisibility(rsiUnderLineRef.current, s.rsi);
      applyVisibility(atrSeriesRef.current, s.atr);
      applyVisibility(volumeSeriesRef.current, s.volume);
    },
    getSeries: () => candleSeriesRef.current,
    getChart: () => chartRef.current,
  }));

  // Create/destroy the chart once.
  useEffect(() => {
    if (!containerRef.current) return undefined;

const chart = createChart(containerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: THEME.background },
        textColor: THEME.text,
        fontFamily: "'Inter', -apple-system, 'Segoe UI', sans-serif",
        fontSize: 11,
        panes: {
          separatorColor: THEME.border,
          separatorHoverColor: '#2A2E39',
          enableResize: true,
        },
      },
      grid: {
        vertLines: { color: THEME.grid },
        horzLines: { color: THEME.grid },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: THEME.crosshair,
          width: 1,
          style: LineStyle.LargeDashed,
          labelBackgroundColor: '#2A2E39',
        },
        horzLine: {
          color: THEME.crosshair,
          width: 1,
          style: LineStyle.LargeDashed,
          labelBackgroundColor: '#2A2E39',
        },
      },
      rightPriceScale: {
        borderColor: THEME.border,
        borderVisible: true,
        scaleMargins: { top: 0.08, bottom: 0.24 },
      },
      timeScale: {
        borderColor: THEME.border,
        borderVisible: true,
        rightOffset: 4,
        barSpacing: 7,
        minBarSpacing: 2,
        timeVisible: true,
        secondsVisible: false,
      },
      localization: {
        priceFormatter: (p) => {
          if (Number.isNaN(p)) return '';
          return p >= 1000 ? p.toFixed(2) : p.toFixed(4);
        },
      },
      autoSize: true,
    });

    // Reset zoom/pan defaults on creation.
    chart.applyOptions({ handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false }, handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true } });

    // Main candlestick series.
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: THEME.up,
      downColor: THEME.down,
      borderVisible: false,
      borderUpColor: THEME.up,
      borderDownColor: THEME.down,
      wickVisible: true,
      wickUpColor: THEME.up,
      wickDownColor: THEME.down,
      priceLineVisible: true,
      priceLineColor: THEME.crosshair,
      priceLineStyle: LineStyle.Dashed,
      lastValueVisible: true,
    });

    // Volume pane (docked below candles).
    const volumeSeries = chart.addSeries(
      HistogramSeries,
      {
        priceFormat: { type: 'volume' },
        priceScaleId: 'volume',
        lastValueVisible: false,
        priceLineVisible: false,
      },
      0
    );
    // Dock volume to the bottom of the main pane via scaleMargins.
    chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    // EMA overlays on the main pane.
    const ema20 = chart.addSeries(LineSeries, {
      color: THEME.ema20,
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    const ema50 = chart.addSeries(LineSeries, {
      color: THEME.ema50,
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    // ATR overlay on the main pane.
    const atrSeries = chart.addSeries(LineSeries, {
      color: THEME.atr,
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    // RSI indicator pane.
    const rsiPane = chart.addPane();
    const rsiSeries = rsiPane.addSeries(LineSeries, {
      color: THEME.rsiLine,
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: true,
    });
    const rsiOverLine = rsiPane.addSeries(LineSeries, {
      color: 'rgba(239,83,80,0.6)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    const rsiUnderLine = rsiPane.addSeries(LineSeries, {
      color: 'rgba(38,166,154,0.6)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    rsiPane.priceScale('right').applyOptions({
      scaleMargins: { top: 0.12, bottom: 0.12 },
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    rsiSeriesRef.current = rsiSeries;
    rsiOverLineRef.current = rsiOverLine;
    rsiUnderLineRef.current = rsiUnderLine;
    ema20Ref.current = ema20;
    ema50Ref.current = ema50;
    atrSeriesRef.current = atrSeries;

    return () => {
      cleanupsRef.current = clearDrawings(cleanupsRef.current);
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      rsiSeriesRef.current = null;
      rsiOverLineRef.current = null;
      rsiUnderLineRef.current = null;
      ema20Ref.current = null;
      ema50Ref.current = null;
      atrSeriesRef.current = null;
    };
// eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update data whenever candles change.
  useEffect(() => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current) return;
    const seriesData = candlesToSeriesData(candles);
    candleSeriesRef.current.setData(seriesData);

    const ind = buildIndicatorData(candles);
    if (ind) {
      volumeSeriesRef.current.setData(ind.volume);
      ema20Ref.current?.setData(ind.ema20);
      ema50Ref.current?.setData(ind.ema50);
      atrSeriesRef.current?.setData(ind.atr);
      rsiSeriesRef.current?.setData(ind.rsi);
      rsiOverLineRef.current?.setData(ind.rsi.map((p) => ({ time: p.time, value: 70 })));
      rsiUnderLineRef.current?.setData(ind.rsi.map((p) => ({ time: p.time, value: 30 })));
    }
    chartRef.current?.timeScale?.fitContent?.();
  }, [candles]);

  // Apply indicator visibility whenever the prop changes.
  useEffect(() => {
    const s = indicatorState.current;
    if (indicators.ema !== undefined) s.ema = indicators.ema;
    if (indicators.rsi !== undefined) s.rsi = indicators.rsi;
    if (indicators.volume !== undefined) s.volume = indicators.volume;
    if (indicators.atr !== undefined) s.atr = indicators.atr;
    if (indicators.smartMoney !== undefined) s.smartMoney = indicators.smartMoney;
    applyVisibility(ema20Ref.current, s.ema);
    applyVisibility(ema50Ref.current, s.ema);
    applyVisibility(rsiSeriesRef.current, s.rsi);
    applyVisibility(rsiOverLineRef.current, s.rsi);
    applyVisibility(rsiUnderLineRef.current, s.rsi);
    applyVisibility(atrSeriesRef.current, s.atr);
    applyVisibility(volumeSeriesRef.current, s.volume);
  }, [indicators]);

  return (
    <div className="relative w-full" style={{ height }}>
      {(!candles || candles.length === 0) && (
        <div className="absolute inset-0 flex items-center justify-center z-10 bg-surface/60">
          <Skeleton className="w-full h-full" />
        </div>
      )}
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
});

export default AdvancedChart;
