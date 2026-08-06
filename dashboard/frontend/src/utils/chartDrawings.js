import {
  CandlestickSeries,
  HistogramSeries,
  LineSeries,
  AreaSeries,
  LineStyle,
  createSeriesMarkers,
} from 'lightweight-charts';

// v5 marker shapes are string literals.
const MarkerShape = {
  ArrowUp: 'arrowUp',
  ArrowDown: 'arrowDown',
  Square: 'square',
  Circle: 'circle',
};
import { getDrawingTheme, withAlpha } from './chartTheme';

/**
 * Convert a candle record (with string timestamp) into a
 * lightweight-charts time value.
 */
export function candleToTime(candle) {
  const raw = candle?.timestamp;
  if (raw === undefined || raw === null) return undefined;
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isNaN(num)) {
    // Backend returns ISO strings; if it's a big epoch in ms, convert to s.
    return num > 100000000000 ? Math.floor(num / 1000) : num;
  }
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return undefined;
  return Math.floor(date.getTime() / 1000);
}

/**
 * Convert an array of candle records into lightweight-charts UTCTimestamp data.
 */
export function candlesToSeriesData(candles) {
  if (!Array.isArray(candles)) return [];
  return candles
    .map((c) => {
      const time = candleToTime(c);
      if (time === undefined) return null;
      return {
        time,
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close: Number(c.close),
      };
    })
    .filter(Boolean);
}

/**
 * Convert candle data into histogram data for the volume pane.
 */
export function candlesToVolumeData(candles) {
  if (!Array.isArray(candles)) return [];
  return candles
    .map((c) => {
      const time = candleToTime(c);
      if (time === undefined) return null;
      const close = Number(c.close);
      const open = Number(c.open);
      return {
        time,
        value: Number(c.volume),
        color: close >= open ? 'rgba(34,197,94,0.4)' : 'rgba(239,68,68,0.4)',
      };
    })
    .filter(Boolean);
}

/**
 * Build a map from candle index -> time (UNIX seconds) so drawing
 * indices (which reference candle positions) can be converted to times.
 */
function buildIndexTimeMap(candles) {
  const map = new Map();
  candles.forEach((c, i) => {
    const t = candleToTime(c);
    if (t !== undefined) map.set(i, t);
  });
  return map;
}

function clampIndex(idx, max) {
  const n = Number(idx);
  if (Number.isNaN(n)) return null;
  return Math.max(0, Math.min(Math.round(n), max));
}

/**
 * A price line stored so it can be removed on re-analysis.
 */
function makePriceLine(series, price, color, title, lineStyle) {
  return series.createPriceLine({
    price,
    color,
    lineWidth: 1,
    lineStyle: lineStyle ?? LineStyle.Solid,
    axisLabelVisible: true,
    title: title || '',
  });
}

/**
 * Draw all analysis drawings onto the main candlestick series.
 * Returns an array of cleanup functions to remove overlays.
 *
 * @param {Array} candles           Candle records used to map indices -> times.
 * @param {object} analysis         The chart analysis payload (drawings + setup).
 * @param {object} candleSeries     The candlestick ISeriesApi (for price lines/markers).
 * @param {object} chart            The lightweight-charts ChartApi instance used to
 *                                  add/remove overlay line series (v5 API).
 * @param {object} [volumeSeries]   Unused histogram series, kept for call compatibility.
 */
export function drawAnalysis(candles, analysis, candleSeries, chart, volumeSeries) {
  if (!candles || !analysis || !candleSeries) return [];
  const cleanups = [];
  const indexTime = buildIndexTimeMap(candles);
  const maxIndex = candles.length - 1;

  const drawings = analysis.drawings || [];

  // Track which (kind, price) combos have been drawn to reduce overlap.
  const drawnAt = new Set();

// Local markers array managed via the v5 createSeriesMarkers API.
  let markers = [];

  const commitMarkers = () => {
    try {
      createSeriesMarkers(candleSeries, markers);
    } catch {
      /* ignore marker update errors */
    }
  };

  // Clear any previously rendered markers before drawing the new set.
  try {
    createSeriesMarkers(candleSeries, []);
  } catch {
    /* ignore reset errors */
  }

  const addPriceLine = (price, color, label, style) => {
    if (price === null || price === undefined || Number.isNaN(Number(price))) return;
    const key = `${label}|${Number(price).toFixed(4)}`;
    if (drawnAt.has(key)) return;
    drawnAt.add(key);
    const line = makePriceLine(candleSeries, Number(price), color, label, style);
    cleanups.push(() => candleSeries.removePriceLine(line));
  };

  const addMarker = (index, price, color, shape, text) => {
    const t = index === null || index === undefined ? null : indexTime.get(index);
    if (t === undefined || t === null) return;
    const marker = {
      time: t,
      position: 'belowBar',
      color,
      shape,
      text: text || '',
      size: 1,
    };
    if (price !== null && price !== undefined) {
      marker.price = Number(price);
    }
    markers = [...markers, marker];
    commitMarkers();
  };

  const addTimedSeries = (points, color, width, lineStyle) => {
    const valid = points.filter((p) => p && p.time !== undefined && p.time !== null);
    if (valid.length < 2) return;
    if (!chart) return;
    const lineSeries = chart.addSeries(LineSeries, {
      color,
      lineWidth: width || 1,
      lineStyle: lineStyle ?? LineStyle.Solid,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    lineSeries.setData(valid);
    cleanups.push(() => chart.removeSeries(lineSeries));
  };

  const addBox = (startIndex, endIndex, top, bottom, color, title) => {
    const s = clampIndex(startIndex, maxIndex);
    const e = clampIndex(endIndex, maxIndex);
    if (s === null || e === null) return;
    const t0 = indexTime.get(s);
    const t1 = indexTime.get(e);
    if (t0 === undefined || t1 === undefined) return;
    if (!chart) return;
const fillColor = withAlpha(color, 0.18);
    const boxSeries = chart.addSeries(AreaSeries, {
      lineColor: color,
      topColor: fillColor,
      bottomColor: fillColor,
      lineWidth: 1,
      lineStyle: LineStyle.Solid,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    boxSeries.setData([
      { time: t0, value: top },
      { time: t1, value: top },
    ]);
    // Use a second series to render the bottom boundary so the translucent
    // fill sits between the top and bottom edges (TradingView-style zone).
    const bottomSeries = chart.addSeries(LineSeries, {
      color,
      lineWidth: 1,
      lineStyle: LineStyle.Solid,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });
    bottomSeries.setData([
      { time: t0, value: bottom },
      { time: t1, value: bottom },
    ]);
    makePriceLine(candleSeries, top, color, title, LineStyle.Solid);
    makePriceLine(candleSeries, bottom, color, title, LineStyle.Solid);
    cleanups.push(() => chart.removeSeries(boxSeries));
    cleanups.push(() => chart.removeSeries(bottomSeries));
  };

  // ---- Render each drawing kind ----
  for (const drawing of drawings) {
    const kind = drawing?.kind;
    const data = drawing?.data || {};
    const theme = getDrawingTheme(kind, data);
    const color = theme.color;
    const label = theme.label;

    switch (kind) {
      case 'support':
      case 'resistance':
        addPriceLine(data.price, color, label);
        break;

case 'zone': {
        const zoneType = data.type;
        // Draw a filled, translucent zone box across the chart history.
        addBox(0, maxIndex, data.price + (data.width || 0), data.price - (data.width || 0), color, label);
        // Keep a dashed center line for the zone mid-price.
        addPriceLine(data.price, color, label, LineStyle.Dashed);
        break;
      }

      case 'trend_line': {
        const s = clampIndex(data.start_index, maxIndex);
        const e = clampIndex(data.end_index, maxIndex);
        if (s !== null && e !== null) {
          const t0 = indexTime.get(s);
          const t1 = indexTime.get(e);
          if (t0 !== undefined && t1 !== undefined) {
            addTimedSeries(
              [
                { time: t0, value: Number(data.start_price) },
                { time: t1, value: Number(data.end_price) },
              ],
              color,
              1
            );
          }
        }
        break;
      }

      case 'order_block':
        if (data.start_index !== undefined && data.end_index !== undefined) {
          addBox(data.start_index, data.end_index, data.top, data.bottom, color, label);
        } else {
          addPriceLine(data.price, color, label);
        }
        break;

      case 'fvg':
        if (data.index !== undefined) {
          addBox(data.index, data.index, data.top, data.bottom, color, label);
        }
        break;

      case 'liquidity_sweep':
        addMarker(data.index, data.wick, color, MarkerShape.ArrowDown, 'LX');
        addPriceLine(data.swept_level, color, label, LineStyle.Dashed);
        break;

      case 'bos':
        addMarker(
          data.index,
          data.price,
          color,
          data.direction === 'bullish' ? MarkerShape.ArrowUp : MarkerShape.ArrowDown,
          'BOS'
        );
        break;

      case 'choch':
        addMarker(
          data.index,
          data.price,
          color,
          data.direction === 'bullish' ? MarkerShape.ArrowUp : MarkerShape.ArrowDown,
          'CHoCH'
        );
        break;

      case 'equal_high':
      case 'equal_low':
        addPriceLine(data.price, color, label, LineStyle.Dotted);
        break;

      case 'premium_discount':
        addPriceLine(data.price, color, label, LineStyle.Dashed);
        break;

      case 'swing_high':
        addMarker(data.index, data.price, color, MarkerShape.ArrowDown, data.label || 'SH');
        break;

      case 'swing_low':
        addMarker(data.index, data.price, color, MarkerShape.ArrowUp, data.label || 'SL');
        break;

      case 'fibonacci': {
        const levels = data.levels || [];
        levels.forEach((lv) => {
          addPriceLine(lv, color, label, LineStyle.Dotted);
        });
        break;
      }

      case 'session_high':
        addPriceLine(data.price, color, label, LineStyle.Dashed);
        break;

      case 'session_low':
        addPriceLine(data.price, color, label, LineStyle.Dashed);
        break;

      default:
        if (data.price !== undefined) {
          addPriceLine(data.price, color, label);
        }
        break;
    }
  }

  // ---- Trade setup overlays (entry / SL / TP1-3 / RR) ----
  const setup = analysis.setup;
  if (setup) {
    if (setup.entry !== null && setup.entry !== undefined) {
      addPriceLine(setup.entry, '#22C55E', 'ENTRY', LineStyle.Dashed);
    }
    if (setup.stop_loss !== null && setup.stop_loss !== undefined) {
      addPriceLine(setup.stop_loss, '#EF4444', 'SL', LineStyle.Dashed);
    }
    (setup.take_profits || []).forEach((tp, i) => {
      addPriceLine(tp, '#3B82F6', `TP${i + 1}`, LineStyle.Dashed);
    });

// Risk/reward visualization: price lines already show levels; add a
    // directional BUY/SELL marker at the latest candle for the entry.
    const lastIndex = candles.length - 1;
    const lastTime = indexTime.get(lastIndex);
    if (setup.entry !== null && setup.entry !== undefined && lastTime !== undefined) {
      const isLong = String(setup.direction).toLowerCase() === 'long';
      const signalColor = isLong ? '#22C55E' : '#EF4444';
      const shape = isLong ? MarkerShape.ArrowUp : MarkerShape.ArrowDown;
      addMarker(lastIndex, setup.entry, signalColor, shape, isLong ? 'BUY' : 'SELL');
    }

// Draw an entry/SL/TP zone box (filled) spanning the recent candles.
    if (setup.entry !== null && setup.entry !== undefined && setup.stop_loss !== null && setup.stop_loss !== undefined) {
      const zoneStart = Math.max(0, lastIndex - 8);
      addBox(zoneStart, lastIndex, setup.entry, setup.stop_loss, '#22C55E', 'ENTRY ZONE');
    }
  }

  return cleanups;
}

/**
 * Remove all overlays from the chart by applying cleanup functions.
 */
export function clearDrawings(cleanups) {
  (cleanups || []).forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore removal errors */
    }
  });
  return [];
}
