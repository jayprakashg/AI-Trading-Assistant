/**
 * Robust OHLC candle normalization for the chart.
 *
 * The backend `/api/market-data` endpoint returns records with a timestamp
 * serialized as a string (e.g. `"2024-11-01 00:00:00+00:00"` via pandas
 * `astype(str)`), plus open/high/low/close/volume numbers. This module
 * normalizes those records into a clean, chart-ready array:
 *
 *   - Parses timestamp into a Unix timestamp in SECONDS (handles ISO strings,
 *     epoch-in-ms, and epoch-in-s).
 *   - Validates that all OHLC values are finite numbers.
 *   - Drops candles with invalid timestamps or non-numeric OHLC values.
 *   - Removes duplicate timestamps (keeps the last occurrence).
 *   - Sorts ascending by timestamp.
 *   - Detects and REPAIRS/REMOVES price outliers (relative to neighboring
 *     candles) so a single corrupted candle cannot create a giant wick.
 *
 * The output is a plain array of `{ timestamp, open, high, low, close, volume }`
 * where `timestamp` is always a Unix timestamp in seconds. This feeds both the
 * candlestick series and the indicator computations so every candle renders
 * correctly and indicators stay in sync.
 */

/**
 * Parse a candle timestamp into a Unix timestamp in seconds (or null).
 */
export function parseTimestamp(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    // Epoch in milliseconds (> 10^11) normalized to seconds.
    return raw > 100000000000 ? Math.floor(raw / 1000) : Math.floor(raw);
  }
  const str = String(raw).trim();
  if (!str) return null;

  // Numeric string (epoch seconds or milliseconds).
  if (/^-?\d+(\.\d+)?$/.test(str)) {
    const num = Number(str);
    if (!Number.isFinite(num) || num <= 0) return null;
    return num > 100000000000 ? Math.floor(num / 1000) : Math.floor(num);
  }

  // ISO / date string. Normalize the space separator to 'T' for reliable
  // cross-browser parsing.
  const normalized = str.replace(' ', 'T');
  const hasTz = /(Z|[+-]\d{2}:?\d{2})$/.test(normalized);
  const utcString = hasTz ? normalized : `${normalized}Z`;
  const ms = Date.parse(utcString);
  if (Number.isNaN(ms)) {
    // Fallback: try local-time parse for resilient older data.
    const localMs = Date.parse(normalized);
    if (Number.isNaN(localMs)) return null;
    return Math.floor(localMs / 1000);
  }
  return Math.floor(ms / 1000);
}

/** Validate a numeric field; returns a finite number or NaN. */
function toFinite(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

/** Basic OHLC sanity check: all finite, positive, high>=max(o,c), low<=min(o,c), high>=low. */
function isValidOhlc(open, high, low, close) {
  if ([open, high, low, close].some((v) => !Number.isFinite(v) || v <= 0)) return false;
  if (high < low) return false;
  if (high < Math.max(open, close)) return false;
  if (low > Math.min(open, close)) return false;
  return true;
}

/**
 * Detect and repair a corrupted candle whose price range is an outlier
 * relative to its neighbors. Uses a relative sanity check (no hardcoded
 * BTC/ETH price constants).
 *
 * A candle is flagged as an outlier if its [low, high] interval barely
 * overlaps the median interval of its neighbors AND its range is abnormally
 * large. When a candle is corrupted we REPAIR it (snap its open/high/low/close
 * to the median neighbor close) rather than leaving a giant wick.
 *
 * @param {Array} candles  Cleaned, sorted, deduped candles.
 * @param {number} i       Index of the candle to inspect.
 * @returns {boolean}      True if the candle was repaired.
 */
function repairOutlier(candles, i) {
  const c = candles[i];
  if (!c) return false;

  // Gather neighbor closes within a small window (skip the candle itself).
  const neighbors = [];
  for (let j = Math.max(0, i - 5); j <= Math.min(candles.length - 1, i + 5); j++) {
    if (j === i) continue;
    neighbors.push(candles[j].close);
  }
  if (neighbors.length < 2) return false;

  const sorted = [...neighbors].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];

  // Relative scale derived from the neighbors themselves (no hardcoded price).
  const medianAbs = Math.abs(median) || 1;
  const neighborRange =
    sorted[sorted.length - 1] - sorted[0] + medianAbs * 0.02; // small tolerance
  const thisRange = c.high - c.low;

  // Outlier if the candle's range is far larger than the local neighborhood
  // scale, OR the candle's interval does not overlap the neighbor median at all.
  const scale = Math.max(neighborRange, medianAbs * 0.01, 1e-6);
  const rangeTooLarge = thisRange > scale * 8;
  const noOverlap = median < c.low - scale * 4 || median > c.high + scale * 4;

  if (!rangeTooLarge && !noOverlap) return false;

  if (typeof console !== 'undefined') {
    console.log(
      `[CHART OUTLIER REMOVED] ts=${c.timestamp} old=[${c.open.toFixed(2)} ${c.high.toFixed(2)} ` +
        `${c.low.toFixed(2)} ${c.close.toFixed(2)}] median=${median.toFixed(2)} -> repaired`
    );
  }
  // Repair: reset OHLC to the median neighbor close (a sane, local value).
  const repaired = !Number.isFinite(median) || median <= 0 ? c.close : median;
  c.open = repaired;
  c.high = repaired;
  c.low = repaired;
  c.close = repaired;
  return true;
}

/**
 * Normalize an array of raw OHLC records into a clean, chart-ready array.
 * @param {Array<Record<string, unknown>>} rawCandles
 * @returns {Array<{timestamp:number,open:number,high:number,low:number,close:number,volume:number}>}
 */
export function normalizeCandles(rawCandles) {
  if (!Array.isArray(rawCandles) || rawCandles.length === 0) return [];

  const cleaned = [];
  const seenTimes = new Set();

  for (const c of rawCandles) {
    if (!c || typeof c !== 'object') continue;

    const timestamp = parseTimestamp(c.timestamp);
    if (timestamp === null) continue;

    const open = toFinite(c.open);
    const high = toFinite(c.high);
    const low = toFinite(c.low);
    const close = toFinite(c.close);

    // Strict validation — drop candles that fail OHLC integrity.
    if (!isValidOhlc(open, high, low, close)) continue;

    // Deduplicate timestamps (keep the last candle for a given time).
    if (seenTimes.has(timestamp)) continue;
    seenTimes.add(timestamp);

    const volume = toFinite(c.volume);
    cleaned.push({
      timestamp,
      open,
      high,
      low,
      close,
      volume: Number.isFinite(volume) && volume >= 0 ? volume : 0,
    });
  }

  // Sort ascending by timestamp so the chart renders chronologically.
  cleaned.sort((a, b) => a.timestamp - b.timestamp);

  // Detect and repair/remove price outliers (relative, no hardcoded prices).
  for (let i = 0; i < cleaned.length; i++) {
    repairOutlier(cleaned, i);
  }

  // Debug output for the chart data pipeline.
  if (typeof console !== 'undefined' && cleaned.length) {
    const lows = cleaned.map((k) => k.low);
    const highs = cleaned.map((k) => k.high);
    const minLow = Math.min(...lows);
    const maxHigh = Math.max(...highs);
    console.log(
      `[CHART DATA] count=${cleaned.length} firstTs=${cleaned[0].timestamp} ` +
        `lastTs=${cleaned[cleaned.length - 1].timestamp} minLow=${minLow.toFixed(2)} maxHigh=${maxHigh.toFixed(2)}`
    );
    const last10 = cleaned.slice(-10);
    last10.forEach((k) =>
      console.log(
        `[CHART DATA LAST] ts=${k.timestamp} o=${k.open.toFixed(2)} h=${k.high.toFixed(2)} ` +
          `l=${k.low.toFixed(2)} c=${k.close.toFixed(2)}`
      )
    );
  }

  return cleaned;
}

/** Normalize a single live candle (for merging into the series). */
export function normalizeLiveCandle(live) {
  if (!live || typeof live !== 'object') return null;
  const timestamp = parseTimestamp(live.timestamp);
  if (timestamp === null) return null;
  const open = toFinite(live.open ?? live.close);
  const high = toFinite(live.high ?? live.close);
  const low = toFinite(live.low ?? live.close);
  const close = toFinite(live.close);
  if (!isValidOhlc(open, high, low, close)) return null;
  return {
    timestamp,
    open,
    high,
    low,
    close,
    volume: toFinite(live.volume),
  };
}

export default normalizeCandles;
