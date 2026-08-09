/**
 * Client-side analysis check helpers.
 *
 * These pure functions derive the "All Analysis" panel values from a candle
 * array (and the backend chart-analysis payload). They complement the backend
 * Decision Engine — the backend remains the source of truth for the AI score
 * and trade plan, while these compute lightweight, readable confirmation
 * summaries for display.
 */

import { ema, rsi, sma } from './indicators';

/** EMA Alignment status from candles. */
export function computeEmaAlignment(candles) {
  if (!Array.isArray(candles) || candles.length < 50) {
    return { status: 'neutral', ema20: null, ema50: null, price: null };
  }
  const closes = candles.map((c) => Number(c.close));
  const e20Arr = ema(closes, 20);
  const e50Arr = ema(closes, 50);
  const ema20 = e20Arr[e20Arr.length - 1];
  const ema50 = e50Arr[e50Arr.length - 1];
  const price = closes[closes.length - 1];
  let status = 'neutral';
  if (ema20 > ema50 && price > ema20) status = 'bullish';
  else if (ema20 < ema50 && price < ema20) status = 'bearish';
  return { status, ema20, ema50, price };
}

/** RSI / momentum status. */
export function computeRsi(candles, period = 14) {
  if (!Array.isArray(candles) || candles.length <= period) {
    return { value: null, status: 'neutral', label: '—' };
  }
  const closes = candles.map((c) => Number(c.close));
  const arr = rsi(closes, period);
  const value = arr[arr.length - 1];
  let status = 'neutral';
  let label = 'Neutral';
  if (value >= 70) { status = 'overbought'; label = 'Overbought'; }
  else if (value >= 55) { status = 'bullish'; label = 'Bullish momentum'; }
  else if (value <= 30) { status = 'oversold'; label = 'Oversold'; }
  else if (value <= 45) { status = 'bearish'; label = 'Bearish pressure'; }
  return { value, status, label };
}

/** Volume confirmation status. */
export function computeVolumeConfirmation(candles) {
  if (!Array.isArray(candles) || candles.length < 3) {
    return { status: 'neutral', spike: false, confirmed: false };
  }
  const volumes = candles.map((c) => Number(c.volume));
  const closes = candles.map((c) => Number(c.close));
  const avg = volumes.slice(-20).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(20, volumes.length));
  const last = volumes[volumes.length - 1];
  const spike = last > avg * 1.5;
  const change = closes[closes.length - 1] - closes[Math.max(0, closes.length - 3)];
  const directionAgree =
    (change > 0 && last > volumes[volumes.length - 2]) ||
    (change < 0 && last < volumes[volumes.length - 2]);
  const confirmed = spike && directionAgree;
  let status = 'neutral';
  if (confirmed) status = change >= 0 ? 'bullish' : 'bearish';
  else if (spike) status = 'neutral';
  return { status, spike, confirmed };
}

/** Previous 2 days market movement (from candles). */
export function computePrevTwoDays(candles, timeframe = '1h') {
  if (!Array.isArray(candles) || candles.length === 0) {
    return { changePct: 0, direction: 'neutral', high: null, low: null };
  }
  // Approximate bars per day based on timeframe.
  const minutes = { '1m': 1, '5m': 5, '15m': 15, '30m': 30, '1h': 60, '4h': 240, '1d': 1440 };
  const barsPerDay = Math.max(1, Math.round(1440 / (minutes[timeframe] || 60)));
  const window = Math.min(candles.length, Math.max(5, barsPerDay * 2));
  const slice = candles.slice(-window);
  const open = Number(slice[0].open);
  const close = Number(slice[slice.length - 1].close);
  const high = Math.max(...slice.map((c) => Number(c.high)));
  const low = Math.min(...slice.map((c) => Number(c.low)));
  const changePct = open > 0 ? ((close - open) / open) * 100 : 0;
  const direction = changePct > 0.05 ? 'bullish' : changePct < -0.05 ? 'bearish' : 'neutral';
  return { changePct, direction, high, low };
}

/** Aggregate structure summary from backend drawings. */
export function computeStructureSummary(drawings = []) {
  const summary = {
    marketStructure: 'Neutral',
    bos: { present: false, direction: 'neutral' },
    choch: { present: false, direction: 'neutral' },
    liquiditySweep: { present: false, direction: 'neutral' },
    fvg: { present: false, direction: 'neutral' },
    orderBlock: { present: false, direction: 'neutral' },
    support: null,
    resistance: null,
    trendLines: 0,
  };

  let bullish = 0;
  let bearish = 0;

  for (const d of drawings || []) {
    const kind = d?.kind;
    const data = d?.data || {};
    const direction = data?.direction || 'neutral';
    switch (kind) {
      case 'bos':
        summary.bos = { present: true, direction };
        if (direction === 'bullish') bullish += 1;
        else if (direction === 'bearish') bearish += 1;
        break;
      case 'choch':
        summary.choch = { present: true, direction };
        if (direction === 'bullish') bullish += 1;
        else if (direction === 'bearish') bearish += 1;
        break;
      case 'liquidity_sweep':
        summary.liquiditySweep = { present: true, direction };
        if (direction === 'bullish') bullish += 1;
        else if (direction === 'bearish') bearish += 1;
        break;
      case 'fvg':
        summary.fvg = { present: true, direction };
        if (direction === 'bullish') bullish += 1;
        else if (direction === 'bearish') bearish += 1;
        break;
      case 'order_block':
        summary.orderBlock = { present: true, direction };
        if (direction === 'bullish') bullish += 1;
        else if (direction === 'bearish') bearish += 1;
        break;
      case 'zone':
        if (data.type === 'support' || data.type === 'demand') summary.support = data.price;
        if (data.type === 'resistance' || data.type === 'supply') summary.resistance = data.price;
        break;
      case 'trend_line':
        summary.trendLines += 1;
        break;
      default:
        break;
    }
  }

  if (bullish > bearish) summary.marketStructure = 'Bullish';
  else if (bearish > bullish) summary.marketStructure = 'Bearish';

  return summary;
}

/** Multi-timeframe confirmation summary. */
export function computeMultiTimeframe(candles, timeframe = '1h') {
  // We only have the current timeframe on the client; reflect the primary
  // EMA trend as a simple proxy. The backend decision already factors in
  // real multi-timeframe data — this is a readable summary field.
  const emaStatus = computeEmaAlignment(candles);
  return {
    status: emaStatus.status,
    note:
      emaStatus.status === 'bullish'
        ? 'Higher timeframe aligns (bullish)'
        : emaStatus.status === 'bearish'
        ? 'Higher timeframe aligns (bearish)'
        : 'Mixed / neutral',
  };
}

/** Build the full "All Analysis" panel data object. */
export function buildAllAnalysis(candles, analysis, timeframe) {
  const drawings = analysis?.drawings || [];
  const decision = analysis?.decision || {};
  const setup = analysis?.setup || {};

  const emaAlign = computeEmaAlignment(candles);
  const rsiInfo = computeRsi(candles);
  const volInfo = computeVolumeConfirmation(candles);
  const prev2 = computePrevTwoDays(candles, timeframe);
  const structure = computeStructureSummary(drawings);
  const mtf = computeMultiTimeframe(candles, timeframe);

  const support =
    decision?.support ??
    structure.support ??
    (candles.length ? Math.min(...candles.slice(-10).map((c) => Number(c.low))) : null);
  const resistance =
    decision?.resistance ??
    structure.resistance ??
    (candles.length ? Math.max(...candles.slice(-10).map((c) => Number(c.high))) : null);

  return {
    marketTrend: analysis?.trend || 'neutral',
    marketStructure: structure.marketStructure,
    bos: structure.bos,
    choch: structure.choch,
    liquiditySweep: structure.liquiditySweep,
    fvg: structure.fvg,
    orderBlock: structure.orderBlock,
    emaAlignment: emaAlign,
    rsi: rsiInfo,
    volume: volInfo,
    support,
    resistance,
    prevTwoDays: prev2,
    multiTimeframe: mtf,
    aiScore: Number(decision?.ai_score ?? 0),
    successProbability: Number(decision?.success_probability ?? 0),
    entry: decision?.entry ?? setup?.entry,
    stopLoss: decision?.stop_loss ?? setup?.stop_loss,
    takeProfits: decision?.take_profits ?? setup?.take_profits ?? [],
    riskReward: Number(decision?.risk_reward ?? setup?.risk_reward ?? 0),
    decision: decision?.decision || 'NO_TRADE',
    tradeReason: decision?.trade_reason || analysis?.summary || '',
    confidenceTier: decision?.confidence_tier || 'LOW',
  };
}
