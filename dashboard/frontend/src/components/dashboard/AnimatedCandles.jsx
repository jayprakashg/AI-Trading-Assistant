import React, { useEffect, useRef } from 'react';

/**
 * AnimatedCandles — decorative full-screen candlestick background (NOT a real chart).
 *
 * Renders procedurally-generated candles on a <canvas> that continuously scroll
 * from right to left with realistic random-walk market movement. Injected
 * candlestick patterns (Hammer, Shooting Star, Bullish Engulfing, Bearish
 * Engulfing) appear periodically and are lightly annotated.
 *
 * Optimised for 60fps with DPR-aware sizing, a ResizeObserver for responsive
 * resizing, and an internal random-walk generator (no network calls).
 */

const UP = '#26A69A';
const DOWN = '#EF5350';
const GRID = 'rgba(42, 46, 57, 0.35)';
const GRID_STRONG = 'rgba(42, 46, 57, 0.6)';
const TEXT = '#9AA5B8';
const PRICE_LINE = 'rgba(148, 163, 184, 0.4)';
const WATERMARK = 'rgba(148, 163, 184, 0.06)';

/* ------------------------------------------------------------------ *
 * Procedural candle generator (random walk + injected patterns)
 * ------------------------------------------------------------------ */

function buildPattern(prevClose) {
  const p = [];
  const r = Math.random();
  if (r < 0.25) {
    // Hammer — long lower wick, small body near the high
    const open = prevClose;
    const close = prevClose + (Math.random() - 0.5) * 0.3;
    const bodyHigh = Math.max(open, close);
    const low = bodyHigh - (1.6 + Math.random() * 1.4);
    const high = bodyHigh + Math.random() * 0.12;
    p.push({ open, high, low, close, pattern: 'Hammer' });
  } else if (r < 0.5) {
    // Shooting Star — long upper wick, small body near the low
    const open = prevClose;
    const close = prevClose + (Math.random() - 0.5) * 0.3;
    const bodyLow = Math.min(open, close);
    const high = bodyLow + (1.6 + Math.random() * 1.4);
    const low = bodyLow - Math.random() * 0.12;
    p.push({ open, high, low, close, pattern: 'Shooting Star' });
  } else if (r < 0.75) {
    // Bullish Engulfing — small red body followed by a large green body
    const o1 = prevClose;
    const c1 = prevClose - (0.35 + Math.random() * 0.4);
    p.push({ open: o1, high: Math.max(o1, c1) + 0.1, low: Math.min(o1, c1) - 0.1, close: c1 });
    const o2 = c1;
    const c2 = o2 + (1.1 + Math.random() * 0.9);
    p.push({
      open: o2,
      high: Math.max(o2, c2) + 0.25,
      low: Math.min(o2, c2) - 0.05,
      close: c2,
      pattern: 'Bullish Engulfing',
    });
  } else {
    // Bearish Engulfing — small green body followed by a large red body
    const o1 = prevClose;
    const c1 = prevClose + (0.35 + Math.random() * 0.4);
    p.push({ open: o1, high: Math.max(o1, c1) + 0.1, low: Math.min(o1, c1) - 0.1, close: c1 });
    const o2 = c1;
    const c2 = o2 - (1.1 + Math.random() * 0.9);
    p.push({
      open: o2,
      high: Math.max(o2, c2) + 0.05,
      low: Math.min(o2, c2) - 0.25,
      close: c2,
      pattern: 'Bearish Engulfing',
    });
  }
  return p;
}

function createGenerator() {
  let close = 120 + Math.random() * 60;
  let trend = 0;
  let pending = [];

  const next = () => {
    if (pending.length) return pending.shift();

    // Mean-reverting trend with occasional volatility bursts.
    trend = trend * 0.94 + (Math.random() - 0.5) * 0.4;
    const vol = 0.5 + Math.random() * 1.1;
    const burst = Math.random() < 0.05 ? 2.8 : 1;

    const open = close;
    const closeP = open + trend + (Math.random() - 0.5) * 2 * vol * burst;
    const high = Math.max(open, closeP) + Math.random() * vol * 0.9;
    const low = Math.min(open, closeP) - Math.random() * vol * 0.9;
    close = closeP;

    if (Math.random() < 0.12) pending = buildPattern(close);

    return { open, high, low, close: closeP };
  };

  return next;
}

/* ------------------------------------------------------------------ *
 * Canvas renderer
 * ------------------------------------------------------------------ */

function draw(ctx, width, height, candles, scroll, barSpacing, rightPad, topPad, bottomPad) {
  ctx.clearRect(0, 0, width, height);

  const plotW = width - rightPad;
  const plotH = height - topPad - bottomPad;
  if (plotW <= 0 || plotH <= 0 || candles.length === 0) return;

  // Price range from the visible window.
  let min = Infinity;
  let max = -Infinity;
  for (const c of candles) {
    if (c.low < min) min = c.low;
    if (c.high > max) max = c.high;
  }
  const range = max - min || 1;
  min -= range * 0.08;
  max += range * 0.08;
  const scale = plotH / (max - min);
  const y = (price) => topPad + (max - price) * scale;

  const n = candles.length;
  const rightEdge = width - rightPad;
  const xOf = (i) => rightEdge - (n - 1 - i) * barSpacing + scroll;

  // Grid
  ctx.lineWidth = 1;
  ctx.strokeStyle = GRID;
  ctx.beginPath();
  for (let gx = rightEdge; gx > 0; gx -= 60) {
    ctx.moveTo(gx, topPad);
    ctx.lineTo(gx, height - bottomPad);
  }
  const steps = 6;
  for (let i = 0; i <= steps; i++) {
    const gy = topPad + (plotH / steps) * i;
    ctx.moveTo(0, gy);
    ctx.lineTo(rightEdge, gy);
  }
  ctx.stroke();

  // Candles
  const cw = Math.max(2.5, Math.min(6, barSpacing * 0.62));
  for (let i = 0; i < n; i++) {
    const c = candles[i];
    const x = xOf(i);
    if (x + cw < 0 || x - cw > width) continue;
    const isUp = c.close >= c.open;
    const color = isUp ? UP : DOWN;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1;
    // Wick
    ctx.beginPath();
    ctx.moveTo(x, y(c.high));
    ctx.lineTo(x, y(c.low));
    ctx.stroke();
    // Body
    const bodyTop = Math.min(y(c.open), y(c.close));
    const bodyH = Math.max(1, Math.abs(y(c.close) - y(c.open)));
    ctx.fillRect(x - cw / 2, bodyTop, cw, bodyH);
    // Pattern annotation
    if (c.pattern) {
      ctx.fillStyle = 'rgba(59,130,246,0.55)';
      ctx.font = '600 9px Inter, sans-serif';
      const label = c.pattern;
      const tw = ctx.measureText(label).width;
      const lx = Math.min(width - tw - 8, Math.max(4, x - tw / 2));
      const ly = Math.max(topPad + 8, y(c.high) - 8);
      ctx.fillText(label, lx, ly);
    }
  }

  // Last price line + label
  const last = candles[n - 1];
  const lastY = y(last.close);
  ctx.strokeStyle = PRICE_LINE;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(0, lastY);
  ctx.lineTo(rightEdge, lastY);
  ctx.stroke();
  ctx.setLineDash([]);

  const label = last.close.toFixed(2);
  ctx.font = '700 10px Inter, sans-serif';
  const tw = ctx.measureText(label).width + 10;
  const color = last.close >= last.open ? UP : DOWN;
  ctx.fillStyle = 'rgba(11,14,20,0.85)';
  ctx.fillRect(rightEdge, lastY - 9, tw, 18);
  ctx.strokeStyle = `${color}55`;
  ctx.strokeRect(rightEdge, lastY - 9, tw, 18);
  ctx.fillStyle = color;
  ctx.fillText(label, rightEdge + 5, lastY + 3);

  // Price scale labels
  ctx.fillStyle = TEXT;
  ctx.font = '10px Inter, sans-serif';
  for (let i = 0; i <= steps; i++) {
    const gy = topPad + (plotH / steps) * i;
    const price = max - (gy - topPad) / scale;
    ctx.fillText(price.toFixed(2), rightEdge + tw + 6, gy + 3);
  }

  // Watermark
  ctx.fillStyle = WATERMARK;
  ctx.font = '800 42px Inter, sans-serif';
  const wm = 'AI TRADING';
  const ww = ctx.measureText(wm).width;
  ctx.fillText(wm, (width - ww) / 2, height / 2);
}

/* ------------------------------------------------------------------ *
 * Component
 * ------------------------------------------------------------------ */

export default function AnimatedCandles({ className = '' }) {
  const canvasRef = useRef(null);
  const stateRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const barSpacing = 9;
    const rightPad = 84;
    const topPad = 12;
    const bottomPad = 12;
    const SCROLL_SPEED = 20; // px per second

    // Generator + prefilled candles (enough to cover any screen width).
    const gen = createGenerator();
    const count = Math.ceil((window.innerWidth || 1400) / barSpacing) + 16;
    const candles = [];
    for (let i = 0; i < count; i++) candles.push(gen());

    let width = 0;
    let height = 0;
    let scroll = 0;
    let lastTime = performance.now();
    let raf = 0;

    const resize = () => {
      width = canvas.clientWidth || canvas.parentElement?.clientWidth || 0;
      height = canvas.clientHeight || canvas.parentElement?.clientHeight || 0;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    ro.observe(canvas.parentElement);

    const frame = (time) => {
      const dt = Math.min(0.05, (time - lastTime) / 1000);
      lastTime = time;

      scroll -= SCROLL_SPEED * dt;
      while (scroll <= -barSpacing) {
        candles.shift();
        candles.push(gen());
        scroll += barSpacing;
      }

      if (width > 0 && height > 0) {
        draw(ctx, width, height, candles, scroll, barSpacing, rightPad, topPad, bottomPad);
      }
      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className}
      style={{ width: '100%', height: '100%', display: 'block' }}
    />
  );
}

