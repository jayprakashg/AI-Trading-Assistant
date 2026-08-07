/**
 * Technical indicator calculations for the chart.
 * Pure functions operating on candle arrays — no chart dependencies.
 */

/**
 * Compute an Exponential Moving Average over a series of numbers.
 * @param {number[]} values
 * @param {number} period
 * @returns {number[]} EMA aligned with input (leading nulls).
 */

// Premium volume colour palette (matches institutional-teal/red accents).
const VOLUME_UP = 'rgba(38,166,154,0.45)';
const VOLUME_DOWN = 'rgba(239,83,80,0.45)';
const VOLUME_UP_HOVER = 'rgba(38,166,154,0.7)';
const VOLUME_DOWN_HOVER = 'rgba(239,83,80,0.7)';
export function ema(values, period) {
  const k = 2 / (period + 1);
  const out = new Array(values.length).fill(null);
  if (values.length === 0) return out;
  let prev = values[0];
  out[0] = prev;
  for (let i = 1; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

/**
 * Compute a Simple Moving Average over a series of numbers.
 * @param {number[]} values
 * @param {number} period
 * @returns {number[]} SMA aligned with input (leading nulls).
 */
export function sma(values, period) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

/**
 * Compute Relative Strength Index (Wilder's smoothing).
 * @param {number[]} closes
 * @param {number} period
 * @returns {number[]} RSI aligned with input (leading nulls).
 */
export function rsi(closes, period = 14) {
  const out = new Array(closes.length).fill(null);
  if (closes.length <= period) return out;
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) avgGain += diff;
    else avgLoss -= diff;
  }
  avgGain /= period;
  avgLoss /= period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

/**
 * Compute Average True Range (Wilder's smoothing).
 * @param {Array<{high:number,low:number,close:number}>} candles
 * @param {number} period
 * @returns {number[]} ATR aligned with input (leading nulls).
 */
export function atr(candles, period = 14) {
  const out = new Array(candles.length).fill(null);
  if (candles.length <= 1) return out;
  const tr = new Array(candles.length).fill(0);
  tr[0] = candles[0].high - candles[0].low;
  for (let i = 1; i < candles.length; i++) {
    const h = candles[i].high;
    const l = candles[i].low;
    const pc = candles[i - 1].close;
    tr[i] = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
  }
  let at = tr.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = at;
  for (let i = period; i < candles.length; i++) {
    at = (at * (period - 1) + tr[i]) / period;
    out[i] = at;
  }
  return out;
}

/**
 * Build candle-derived series lists from the candles array.
 * Returns objects suitable for lightweight-charts setData.
 */
export function buildIndicatorData(candles) {
  if (!Array.isArray(candles) || candles.length === 0) return null;
  const closes = candles.map((c) => Number(c.close));
  const highs = candles.map((c) => Number(c.high));
  const lows = candles.map((c) => Number(c.low));
  const times = candles.map((c) => {
    const raw = c.timestamp;
    const num = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isNaN(num)) return num > 100000000000 ? Math.floor(num / 1000) : num;
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? undefined : Math.floor(d.getTime() / 1000);
  });

  const ema20 = ema(closes, 20);
  const ema50 = ema(closes, 50);
  const smaV = sma(closes, 20);
  const rsiArr = rsi(closes, 14);
  const atrArr = atr(candles, 14);

  const zip = (arr) =>
    arr
      .map((v, i) => (v === null || v === undefined || times[i] === undefined ? null : { time: times[i], value: Number(v) }))
      .filter(Boolean);

  const volume = candles
    .map((c, i) =>
      times[i] === undefined
        ? null
        : {
            time: times[i],
            value: Number(c.volume),
            color: Number(c.close) >= Number(c.open) ? VOLUME_UP : VOLUME_DOWN,
          }
    )
    .filter(Boolean);

  return { times, closes, ema20: zip(ema20), ema50: zip(ema50), sma20: zip(smaV), rsi: zip(rsiArr), atr: zip(atrArr), volume };
}
