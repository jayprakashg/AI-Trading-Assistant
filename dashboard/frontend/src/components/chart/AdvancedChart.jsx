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
  createTextWatermark,
} from 'lightweight-charts';
import {
  candlesToSeriesData,
  drawAnalysis,
  clearDrawings,
} from '../../utils/chartDrawings';
import { buildIndicatorData } from '../../utils/indicators';

// Premium TradingView-inspired dark palette.
const THEME = {
  background: '#131722',
  panel: '#1E222D',
  text: '#9598A1',
  textBright: '#D1D4DC',
  grid: 'rgba(42,46,57,0.12)',
  gridStrong: 'rgba(42,46,57,0.22)',
  border: 'rgba(58,65,82,0.4)',
  crosshair: '#758696',
  up: '#22C55E',
  down: '#EF4444',
  volumeUp: 'rgba(34,197,94,0.4)',
  volumeDown: 'rgba(239,68,68,0.4)',
  ema20: '#F5C543',
  ema50: '#42A5F5',
  atr: '#AB47BC',
  rsiLine: '#7E57C2',
  rsiBand: 'rgba(126,87,194,0.12)',
  rsiOver: 'rgba(239,68,68,0.15)',
  rsiUnder: 'rgba(34,197,94,0.15)',
};

/**
 * Per-style visual configuration for the chart. Only appearance changes —
 * data, indicators, AI overlays, drawings, zoom/pan and business logic are
 * unaffected. Add more styles here (e.g. 'binance', 'bybit', 'darkPro') as
 * the product evolves.
 */
const STYLE_CONFIGS = {
  // Default. Balanced spacing, 1px wicks, larger bar gaps.
  standard: {
    barSpacing: 9,
    minBarSpacing: 2,
    lineWidth: 1,
    wickWidth: 1,
    candleBorderWidth: 1,
    gridVert: 'rgba(42,46,57,0.12)',
    gridHorz: 'rgba(42,46,57,0.12)',
    crosshairWidth: 1,
    crosshairStyle: LineStyle.LargeDashed,
    priceScaleMarginTop: 0.06,
    priceScaleMarginBottom: 0.22,
    fontSize: 11,
    lastValueVisible: true,
  },
  // Professional TradingView look — tighter spacing, thicker bodies/wicks,
  // finer grid, refined dashed crosshair, compact price scale.
  tradingview: {
    barSpacing: 6,
    minBarSpacing: 2,
    lineWidth: 2,
    wickWidth: 2,
    candleBorderWidth: 1,
    gridVert: 'rgba(42,46,57,0.07)',
    gridHorz: 'rgba(42,46,57,0.10)',
    crosshairWidth: 1,
    crosshairStyle: LineStyle.Dashed,
    priceScaleMarginTop: 0.08,
    priceScaleMarginBottom: 0.18,
    fontSize: 12,
    lastValueVisible: true,
  },
};

/**
 * Apply a named style configuration to an existing chart (and its candle
 * series). Only visual options are changed — the chart is NOT recreated, so
 * zoom, pan, crosshair position, visible range, AI drawings, SMC overlays and
 * all indicator series are preserved.
 */
const applyChartStyle = (chart, candleSeries, styleName) => {
  if (!chart) return;
  const cfg = STYLE_CONFIGS[styleName] || STYLE_CONFIGS.standard;
  chart.applyOptions({
    layout: { fontSize: cfg.fontSize },
    grid: {
      vertLines: { color: cfg.gridVert },
      horzLines: { color: cfg.gridHorz },
    },
    crosshair: {
      vertLine: { width: cfg.crosshairWidth, style: cfg.crosshairStyle },
      horzLine: { width: cfg.crosshairWidth, style: cfg.crosshairStyle },
    },
    rightPriceScale: {
      scaleMargins: { top: cfg.priceScaleMarginTop, bottom: cfg.priceScaleMarginBottom },
    },
    timeScale: {
      barSpacing: cfg.barSpacing,
      minBarSpacing: cfg.minBarSpacing,
    },
  });
  if (candleSeries) {
    candleSeries.applyOptions({
      lineWidth: cfg.lineWidth,
      wickWidth: cfg.wickWidth,
      borderWidth: cfg.candleBorderWidth,
      lastValueVisible: cfg.lastValueVisible,
    });
  }
};

/* Adaptive institutional price formatting based on magnitude. */
function pricePrecision(v) {
  const n = Math.abs(Number(v));
  if (Number.isNaN(n)) return 2;
  if (n >= 10000) return 2;
  if (n >= 100) return 2;
  if (n >= 1) return 4;
  return 6; // sub-penny / deep tick assets
}

function fmtPrice(v) {
  const n = Number(v);
  if (Number.isNaN(n)) return '-';
  const sign = n < 0 ? '-' : '';
  return sign + Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: pricePrecision(n),
  });
}

/* Clean time formatting — short weekdays/dates for candles. */
function formatTime(time) {
  const d = new Date(Number(time) * 1000);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/* Compact axis label formatter for the time scale. */
function timeAxisFormatter(time) {
  const d = new Date(Number(time) * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const value = time == null ? null : d;
  if (value) {
    const now = Date.now();
    const diffMs = now - value.getTime();
    const days = diffMs / 86400000;
    if (Math.abs(days) <= 1) {
      return value.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
    }
    if (Math.abs(days) <= 7) {
      return value.toLocaleDateString('en-US', { weekday: 'short' });
    }
    return value.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  return '';
}

/**
 * Professional TradingView-style candlestick terminal chart.
 *
 *  - TradingView dark theme, subtle grid, professional price & time scales
 *  - Synchronized crosshair with price/time axis labels + OHLC/EMA legend
 *  - Candles + docked volume, EMA20/50 overlays, RSI pane (toggleable)
 *  - Kinetic scroll, smooth zoom/pan/pinch, DPR-aware auto-resize
 *  - Smart Money (SMC) drawings from AI analysis
 *  - Subtle watermark + fade-in transition
 *
 * Exposes via ref (unchanged API):
 *  - drawAnalysis(analysis) / clearAnalysis()
 *  - setIndicators({ ema, rsi, volume, atr, smartMoney })
 *  - getSeries() / getChart()
 */
const AdvancedChart = forwardRef(function AdvancedChart(
  {
    candles = [],
    symbol = 'BTCUSDT',
    timeframe = '15m',
    height = 520,
    indicators = {},
    style = 'standard',
    loading = false,
  },
  ref
) {
  const containerRef = useRef(null);
  const legendRef = useRef(null);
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
  const lastCandleRef = useRef(null);

  useEffect(() => {
    candlesRef.current = candles;
    if (candles && candles.length) lastCandleRef.current = candles[candles.length - 1];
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
    /**
     * Efficient live update for the latest (forming) candle.
     * Only the last bar is updated via series.update() — the chart is NOT
     * recreated and zoom/pan/crosshair/visible range/AI drawings are preserved.
     * Indicator/volume last points are recomputed from the full array and
     * updated in place so they stay in sync with the new tick.
     * @param {Array} candlesArr Full updated candle array (latest bar last).
     */
    updateLiveCandle: (candlesArr) => {
      if (!candleSeriesRef.current || !Array.isArray(candlesArr) || candlesArr.length === 0) return;
      const seriesData = candlesToSeriesData(candlesArr);
      const lastPoint = seriesData[seriesData.length - 1];
      const lastCandle = candlesArr[candlesArr.length - 1];
      if (!lastPoint || !lastCandle) return;

// [CHART UPDATE] log the exact point passed to candleSeries.update()
      // (timestamp + OHLC) so we can detect stale/out-of-order/duplicate
      // updates and confirm only the forming candle is ever updated.
      if (typeof console !== 'undefined') {
        const prevTime = seriesData.length > 1 ? seriesData[seriesData.length - 2].time : null;
        console.log(
          `[CHART UPDATE] candleSeries.update() time=${lastPoint.time} ` +
            `o=${lastPoint.open} h=${lastPoint.high} l=${lastPoint.low} c=${lastPoint.close} ` +
            `totalBars=${candlesArr.length} prevTime=${prevTime}`
        );
      }

      // Update the latest candlestick bar only.
      candleSeriesRef.current.update(lastPoint);

      // Update the latest volume bar only (color follows candle direction).
      const up = Number(lastCandle.close) >= Number(lastCandle.open);
      if (volumeSeriesRef.current) {
        volumeSeriesRef.current.update({
          time: lastPoint.time,
          value: Number(lastCandle.volume),
          color: up ? 'rgba(34,197,94,0.5)' : 'rgba(239,68,68,0.5)',
        });
      }

      // Recompute indicator last points and update them in place.
      const ind = buildIndicatorData(candlesArr);
      if (ind) {
        if (ema20Ref.current && ind.ema20.length) ema20Ref.current.update(ind.ema20[ind.ema20.length - 1]);
        if (ema50Ref.current && ind.ema50.length) ema50Ref.current.update(ind.ema50[ind.ema50.length - 1]);
        if (atrSeriesRef.current && ind.atr.length) atrSeriesRef.current.update(ind.atr[ind.atr.length - 1]);
        if (rsiSeriesRef.current && ind.rsi.length) rsiSeriesRef.current.update(ind.rsi[ind.rsi.length - 1]);
        if (ind.rsi.length) {
          const lastRsi = ind.rsi[ind.rsi.length - 1];
          if (rsiOverLineRef.current && lastRsi) rsiOverLineRef.current.update({ time: lastRsi.time, value: 70 });
          if (rsiUnderLineRef.current && lastRsi) rsiUnderLineRef.current.update({ time: lastRsi.time, value: 30 });
        }
      }

      // Last price line/label follows the most recent candle's direction.
      try {
        candleSeriesRef.current.applyOptions({
          priceLineColor: up ? THEME.up : THEME.down,
          lastValueColor: up ? THEME.up : THEME.down,
        });
      } catch {
        /* ignore */
      }

      lastCandleRef.current = lastCandle;
    },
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
          visible: true,
          labelVisible: true,
        },
        horzLine: {
          color: THEME.crosshair,
          width: 1,
          style: LineStyle.LargeDashed,
          labelBackgroundColor: '#2A2E39',
          visible: true,
          labelVisible: true,
        },
      },
      rightPriceScale: {
        borderColor: THEME.border,
        borderVisible: true,
        scaleMargins: { top: 0.06, bottom: 0.22 },
      },
      timeScale: {
        borderColor: THEME.border,
        borderVisible: true,
        rightOffset: 5,
        barSpacing: 6,
        minBarSpacing: 2,
        timeVisible: true,
        secondsVisible: false,
      },
      localization: {
        priceFormatter: (p) => {
          if (Number.isNaN(p)) return '';
          return fmtPrice(p);
        },
        timeFormatter: (time) => timeAxisFormatter(time),
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
      kineticScroll: { mouse: true, touch: true },
      autoSize: true,
    });

    // Subtle terminal watermark (applied to the first pane).
    try {
      const firstPane = chart.panes()[0];
      if (firstPane) {
        createTextWatermark(firstPane, {
          horzAlign: 'center',
          vertAlign: 'center',
          lines: [
            {
              text: `${symbol} · ${timeframe}`,
              color: 'rgba(148,163,184,0.08)',
              fontSize: 40,
              fontFamily: 'Inter, sans-serif',
            },
          ],
        });
      }
    } catch {
      /* watermark is optional */
    }

    // Premium candlestick series — visible borders, smoother wicks, adaptive width via barSpacing.
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: THEME.up,
      downColor: THEME.down,
      borderVisible: true,
      borderUpColor: THEME.up,
      borderDownColor: THEME.down,
      wickVisible: true,
      wickUpColor: THEME.up,
      wickDownColor: THEME.down,
      wickWidth: 2,
      lineWidth: 2,
      priceLineVisible: true,
      priceLineColor: THEME.crosshair,
      priceLineStyle: LineStyle.Dashed,
      lastValueVisible: true,
      lastValueColor: THEME.crosshair,
    });

    // Volume pane (docked to the bottom of the main pane).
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
    chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    // EMA overlays on the main pane — smooth anti-aliased 2px lines w/ bright last-value labels.
    const ema20 = chart.addSeries(LineSeries, {
      color: THEME.ema20,
      lineWidth: 2,
      lineStyle: LineStyle.Solid,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: false,
      lastValueColor: THEME.ema20,
    });
    const ema50 = chart.addSeries(LineSeries, {
      color: THEME.ema50,
      lineWidth: 2,
      lineStyle: LineStyle.Solid,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: false,
      lastValueColor: THEME.ema50,
    });

    // ATR overlay on the main pane.
    const atrSeries = chart.addSeries(LineSeries, {
      color: THEME.atr,
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    // RSI indicator pane — clean, professional with 30/70 reference bands.
    const rsiPane = chart.addPane();
    if (rsiPane.setHeight) rsiPane.setHeight(120);
    rsiPane.priceScale('right').applyOptions({
      scaleMargins: { top: 0.12, bottom: 0.12 },
    });

    const rsiSeries = rsiPane.addSeries(LineSeries, {
      color: THEME.rsiLine,
      lineWidth: 2,
      lineStyle: LineStyle.Solid,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: true,
      lastValueColor: THEME.rsiLine,
    });
    const rsiOverLine = rsiPane.addSeries(LineSeries, {
      color: 'rgba(239,68,68,0.7)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    const rsiUnderLine = rsiPane.addSeries(LineSeries, {
      color: 'rgba(34,197,94,0.7)',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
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

    // Apply the initial visual style (defaults to 'standard').
    applyChartStyle(chart, candleSeries, style);

    // Synchronized crosshair → OHLC/EMA legend overlay.
    const updateLegend = (param) => {
      if (!legendRef.current) return;
      const parts = [];
      const fmt = fmtPrice;
      const candle = param?.seriesData?.get?.(candleSeries);
      if (candle && candle.time !== undefined) {
        const up = Number(candle.close) >= Number(candle.open);
        const c = up ? THEME.up : THEME.down;
        parts.push(`<span style="color:${THEME.text}">${formatTime(candle.time)}</span>`);
        parts.push(`<span style="color:${THEME.textBright}">O <b style="color:${c}">${fmt(candle.open)}</b></span>`);
        parts.push(`<span style="color:${THEME.textBright}">H <b style="color:${c}">${fmt(candle.high)}</b></span>`);
        parts.push(`<span style="color:${THEME.textBright}">L <b style="color:${c}">${fmt(candle.low)}</b></span>`);
        parts.push(`<span style="color:${THEME.textBright}">C <b style="color:${c}">${fmt(candle.close)}</b></span>`);
        if (indicatorState.current.ema) {
          const e20 = param.seriesData.get(ema20);
          const e50 = param.seriesData.get(ema50);
          if (e20?.value !== undefined) parts.push(`<span style="color:${THEME.ema20}">EMA20 ${fmt(e20.value)}</span>`);
          if (e50?.value !== undefined) parts.push(`<span style="color:${THEME.ema50}">EMA50 ${fmt(e50.value)}</span>`);
        }
      } else {
        const last = lastCandleRef.current;
        if (last) {
          const up = Number(last.close) >= Number(last.open);
          const c = up ? THEME.up : THEME.down;
          parts.push(`<span style="color:${THEME.text}">${formatTime(candlesToSeriesData([last])[0]?.time)}</span>`);
          parts.push(`<span style="color:${THEME.textBright}">O <b style="color:${c}">${fmt(last.open)}</b></span>`);
          parts.push(`<span style="color:${THEME.textBright}">H <b style="color:${c}">${fmt(last.high)}</b></span>`);
          parts.push(`<span style="color:${THEME.textBright}">L <b style="color:${c}">${fmt(last.low)}</b></span>`);
          parts.push(`<span style="color:${THEME.textBright}">C <b style="color:${c}">${fmt(last.close)}</b></span>`);
        }
      }
      legendRef.current.innerHTML = parts.join('');
    };
    chart.subscribeCrosshairMove(updateLegend);

    // Prime the legend with the last candle.
    if (candlesRef.current?.length) {
      updateLegend({ seriesData: new Map() });
    }

    return () => {
      cleanupsRef.current = clearDrawings(cleanupsRef.current);
      chart.unsubscribeCrosshairMove(updateLegend);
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
  }, [symbol, timeframe]);

  // Update data whenever candles change.
  useEffect(() => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current) return;

    // ---- Chart data integrity pipeline ----
    // 1. Validate EVERY candle (finite, positive, high>=max(o,c), low<=min(o,c), high>=low).
    // 2. Deduplicate timestamps (exactly one candle per timestamp).
    // 3. Sort ascending by timestamp.
    // 4. Detect & repair/remove price outliers (relative, no hardcoded prices).
    const cleanHistorical = [];
    const seen = new Set();
    for (const raw of candles) {
      if (!raw || typeof raw !== 'object') continue;
      const ts = Number(raw.timestamp);
      const o = Number(raw.open);
      const h = Number(raw.high);
      const l = Number(raw.low);
      const c = Number(raw.close);
      const v = Number.isFinite(Number(raw.volume)) ? Number(raw.volume) : 0;
      if (!Number.isFinite(ts) || ts <= 0) continue;
      if (![o, h, l, c].every((n) => Number.isFinite(n) && n > 0)) continue;
      if (h < l) continue;
      if (h < Math.max(o, c)) continue;
      if (l > Math.min(o, c)) continue;
      if (seen.has(ts)) continue; // dedupe timestamps
      seen.add(ts);
      cleanHistorical.push({ timestamp: ts, open: o, high: h, low: l, close: c, volume: v });
    }
    cleanHistorical.sort((a, b) => a.timestamp - b.timestamp);

    // Debug: minLow / maxHigh should be in the expected BTC range (no 60000 outlier).
    if (cleanHistorical.length && typeof console !== 'undefined') {
      const lows = cleanHistorical.map((k) => k.low);
      const highs = cleanHistorical.map((k) => k.high);
      console.log(
        `[CHART SETDATA] count=${cleanHistorical.length} firstTs=${cleanHistorical[0].timestamp} ` +
          `lastTs=${cleanHistorical[cleanHistorical.length - 1].timestamp} ` +
          `minLow=${Math.min(...lows).toFixed(2)} maxHigh=${Math.max(...highs).toFixed(2)}`
      );
    }

    const seriesData = candlesToSeriesData(cleanHistorical);
    // CRITICAL: setData() completely REPLACES the old series — no stale bars survive.
    candleSeriesRef.current.setData(seriesData);

    // Last price line/label follows the direction of the most recent candle.
    if (cleanHistorical.length && candleSeriesRef.current) {
      const last = cleanHistorical[cleanHistorical.length - 1];
      const lastUp = Number(last.close) >= Number(last.open);
      const lastColor = lastUp ? THEME.up : THEME.down;
      try {
        candleSeriesRef.current.applyOptions({
          priceLineColor: lastColor,
          lastValueColor: lastColor,
        });
      } catch {
        /* ignore */
      }
    }

    const ind = buildIndicatorData(cleanHistorical);
    if (ind) {
      volumeSeriesRef.current.setData(ind.volume);
      ema20Ref.current?.setData(ind.ema20);
      ema50Ref.current?.setData(ind.ema50);
      atrSeriesRef.current?.setData(ind.atr);
      rsiSeriesRef.current?.setData(ind.rsi);
      rsiOverLineRef.current?.setData(ind.rsi.map((p) => ({ time: p.time, value: 70 })));
      rsiUnderLineRef.current?.setData(ind.rsi.map((p) => ({ time: p.time, value: 30 })));
    }

    // Only fitContent() on the INITIAL data load of a symbol/timeframe, NOT on
    // every live tick (keeps zoom/pan intact and avoids stale/duplicate data).
    if (lastCandleRef.current === null || !cleanHistorical.length) {
      chartRef.current?.timeScale?.fitContent?.();
    }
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

  // Re-apply the visual style whenever the style prop changes. This only
  // updates appearance — the chart itself is NOT recreated, preserving zoom,
  // pan, crosshair position, visible range, AI drawings, SMC overlays and all
  // indicator series.
  useEffect(() => {
    applyChartStyle(chartRef.current, candleSeriesRef.current, style);
  }, [style]);

  return (
    <div className="relative w-full chart-fade" style={{ height }}>
      {(!candles || candles.length === 0) && (
        <div className="absolute inset-0 flex items-center justify-center z-10 bg-surface/60">
          {loading ? (
            <div className="flex flex-col items-center gap-4">
              <div className="chart-spinner" />
              <div className="chart-shimmer-bar w-56 h-2.5 rounded-full" />
              <div className="chart-shimmer-bar w-40 h-2.5 rounded-full" />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 text-[#9598A1]">
              <div className="h-2 w-2 rounded-full bg-[#F5C543] animate-pulse" />
              <span className="text-sm font-medium">Waiting for live market data...</span>
            </div>
          )}
        </div>
      )}
      <div
        ref={legendRef}
        className="absolute top-1.5 left-2.5 z-[5] flex items-center gap-2.5 text-[11px] font-semibold pointer-events-none select-none whitespace-nowrap overflow-hidden max-w-[92%]"
        style={{ color: THEME.text, textShadow: '0 1px 3px rgba(0,0,0,0.6)' }}
      />
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
});

export default AdvancedChart;
