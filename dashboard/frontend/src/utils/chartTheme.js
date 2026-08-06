/**
 * Per-drawing color palette and labels for the Smart Chart Analysis overlays.
 * Each kind maps to a distinct color so drawings are easy to distinguish.
 */

export const DRAWING_THEME = {
  support: { color: '#22C55E', label: 'Support' },
  resistance: { color: '#EF4444', label: 'Resistance' },
  trend_line: { color: '#F59E0B', label: 'Trend Line' },
  zone: { color: '#8B5CF6', label: 'Zone' },
  order_block: { color: '#EC4899', label: 'Order Block' },
  fvg: { color: '#06B6D4', label: 'Fair Value Gap' },
  liquidity_sweep: { color: '#A855F7', label: 'Liquidity Sweep' },
  bos: { color: '#3B82F6', label: 'Break of Structure' },
  choch: { color: '#F97316', label: 'Change of Character' },
  equal_high: { color: '#14B8A6', label: 'Equal High' },
  equal_low: { color: '#14B8A6', label: 'Equal Low' },
  premium_discount: { color: '#EAB308', label: 'Premium / Discount' },
  swing_high: { color: '#FB7185', label: 'Swing High' },
  swing_low: { color: '#34D399', label: 'Swing Low' },
  fibonacci: { color: '#6366F1', label: 'Fibonacci' },
  session_high: { color: '#FBBF24', label: 'Session High' },
  session_low: { color: '#60A5FA', label: 'Session Low' },
  entry: { color: '#22C55E', label: 'Entry' },
  stop_loss: { color: '#EF4444', label: 'Stop Loss' },
  take_profit: { color: '#3B82F6', label: 'Take Profit' },
};

export function getDrawingTheme(kind, data = {}) {
  // Zone type further differentiates support/resistance/supply/demand.
  if (kind === 'zone') {
    const zoneType = data?.type;
    if (zoneType === 'support' || zoneType === 'demand') {
      return { color: '#22C55E', label: zoneType === 'demand' ? 'Demand' : 'Support' };
    }
    if (zoneType === 'resistance' || zoneType === 'supply') {
      return { color: '#EF4444', label: zoneType === 'supply' ? 'Supply' : 'Resistance' };
    }
  }
  return DRAWING_THEME[kind] || { color: '#94A3B8', label: kind };
}

// Fallback hex -> rgba helper for translucent fills.
export function withAlpha(hex, alpha) {
  if (!hex) return 'rgba(148,163,184,0.2)';
  const h = hex.replace('#', '');
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
