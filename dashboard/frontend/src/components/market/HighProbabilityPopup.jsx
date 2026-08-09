import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FiTrendingUp,
  FiTrendingDown,
  FiX,
  FiCheckCircle,
  FiEye,
  FiTarget,
  FiShield,
  FiZap,
} from 'react-icons/fi';
import { useSignalMonitor } from '../../context/SignalMonitorContext';
import { useMarket } from '../../context/MarketContext';
import { getMarketMeta } from '../../utils/marketMeta';
import { formatPrice } from '../../utils/formatters';

/** Vote-style confirmation row used in key confirmations. */
function Confirmation({ label, value, status = 'ok' }) {
  return (
    <div className="flex items-start justify-between gap-2 py-1.5 border-b border-[#2A2E39]/50 last:border-0">
      <span className="text-[11px] text-[#9598A1]">{label}</span>
      <span
        className={`text-right text-[11px] font-semibold ${
          status === 'ok' ? 'text-[#22C55E]' : status === 'warn' ? 'text-[#F5C543]' : 'text-[#EF4444]'
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function Stat({ label, value, valueClass = 'text-white' }) {
  return (
    <div className="bg-[#1E222D]/70 border border-[#2A2E39]/50 rounded-md px-3 py-2">
      <div className="text-[9px] uppercase tracking-wider text-[#9598A1] mb-0.5">{label}</div>
      <div className={`text-sm font-bold truncate ${valueClass}`}>{value ?? '—'}</div>
    </div>
  );
}

/**
 * Global HIGH-PROBABILITY TRADE popup.
 *
 * Rendered at the app root so it appears on any page. Presents the confirmed
 * trade details (side, AI score, probability, entry, SL, TP1-3, S/R, RR, key
 * confirmations) plus "TRADE ALLOWED", "View on Chart", and "Dismiss".
 *
 * Signals only — never executes trades.
 */
export default function HighProbabilityPopup() {
  const { currentSignal, dismissSignal } = useSignalMonitor();
  const { setSymbol, setTimeframe } = useMarket();
  const navigate = useNavigate();

  const s = currentSignal;
  if (!s) return null;

  const meta = getMarketMeta(s.symbol);
  const isLong = s.direction === 'long';
  const sideColor = isLong ? '#22C55E' : '#EF4444';
  const tps = s.takeProfits && s.takeProfits.length ? s.takeProfits : [s.take_profit].filter(Boolean);

  const handleViewOnChart = () => {
    try {
      setSymbol(s.symbol);
      setTimeframe(s.timeframe);
    } catch {
      /* ignore */
    }
    dismissSignal();
    navigate('/markets');
  };

  return (
    <AnimatePresence>
      <motion.div
        key="hp-popup"
        className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        role="dialog"
        aria-modal="true"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 24 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          transition={{ type: 'spring', stiffness: 260, damping: 26 }}
          className="w-full max-w-lg bg-[#131722] border rounded-2xl overflow-hidden shadow-[0_0_60px_rgba(34,197,94,0.25)]"
          style={{ borderColor: `${sideColor}55` }}
        >
          {/* Header */}
          <div className="relative px-5 pt-5 pb-4 text-center" style={{ background: `linear-gradient(180deg, ${sideColor}22, transparent)` }}>
            <button
              onClick={dismissSignal}
              className="absolute top-3 right-3 flex items-center justify-center w-8 h-8 rounded-lg text-[#9598A1] hover:text-white hover:bg-[#2A2E39]/70 transition-colors"
              aria-label="Dismiss"
            >
              <FiX size={18} />
            </button>
            <div
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-widest mb-2"
              style={{ backgroundColor: `${sideColor}22`, color: sideColor, border: `1px solid ${sideColor}55` }}
            >
              <FiZap size={13} /> High-Probability Trade Confirmed
            </div>
            <div className="flex items-center justify-center gap-2.5">
              <span className="w-9 h-9 rounded-lg flex items-center justify-center font-bold text-lg"
                style={{ backgroundColor: `${meta.color}22`, color: meta.color }}>
                {meta.icon}
              </span>
              <h2 className="text-2xl font-black text-white tracking-tight">
                {s.symbol}{' '}
                <span style={{ color: sideColor }}>
                  {isLong ? 'LONG' : 'SHORT'}
                </span>
              </h2>
            </div>
            <p className="text-[11px] text-[#9598A1] mt-1 font-semibold tracking-wide">
              {s.timeframe} · Real-time confirmation complete
            </p>
          </div>

          {/* Score & Probability */}
          <div className="grid grid-cols-2 gap-3 px-5 mt-4">
            <Stat
              label="AI Score"
              value={
                <span style={{ color: sideColor }}>
                  {Number(s.aiScore ?? 0).toFixed(1)}
                  <span className="text-[11px] text-[#9598A1] font-medium">/100</span>
                </span>
              }
              valueClass=""
            />
            <Stat
              label="Probability"
              value={<span style={{ color: sideColor }}>{formatPrice(s.probability, 1)}%</span>}
              valueClass=""
            />
          </div>

          {/* Entry / SL / TP */}
          <div className="px-5 mt-3">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#9598A1] mb-2">
              <FiTarget size={12} /> Trade Plan
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Entry" value={formatPrice(s.entry)} valueClass="text-[#22C55E]" />
              <Stat label="Stop Loss" value={formatPrice(s.stopLoss)} valueClass="text-[#EF4444]" />
            </div>
            <div className="grid grid-cols-3 gap-3 mt-3">
              {(Array.isArray(tps) ? tps : []).slice(0, 3).map((tp, i) => (
                <Stat key={i} label={`TP${i + 1}`} value={formatPrice(tp)} valueClass="text-[#3B82F6]" />
              ))}
            </div>
          </div>

          {/* Support / Resistance / RR */}
          <div className="grid grid-cols-3 gap-3 px-5 mt-3">
            <Stat label="Support" value={formatPrice(s.support)} valueClass="text-[#22C55E]" />
            <Stat label="Resistance" value={formatPrice(s.resistance)} valueClass="text-[#EF4444]" />
            <Stat
              label="Risk/Reward"
              value={`1 : ${formatPrice(s.riskReward)}`}
              valueClass="text-[#F5C543]"
            />
          </div>

          {/* Key confirmations */}
          {s.keyConfirmations && s.keyConfirmations.length > 0 && (
            <div className="px-5 mt-4">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#9598A1] mb-2">
                <FiShield size={12} /> Key Confirmations
              </div>
              <div className="bg-[#1E222D]/50 border border-[#2A2E39]/50 rounded-lg px-3 py-1">
                {s.keyConfirmations.slice(0, 6).map((c, i) => (
                  <Confirmation key={i} label={c} value="✓" status="ok" />
                ))}
              </div>
            </div>
          )}

          {/* Trade allowed */}
          <div className="px-5 mt-4">
            <div
              className="flex items-center gap-2 px-3 py-2.5 rounded-lg font-bold text-sm tracking-wide"
              style={{ backgroundColor: 'rgba(34,197,94,0.15)', color: '#22C55E', border: '1px solid rgba(34,197,94,0.4)' }}
            >
              <FiCheckCircle size={16} /> TRADE ALLOWED
              <span className="ml-auto text-[11px] font-medium text-[#9598A1]">Signal only · no auto-execution</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 px-5 py-4">
            <button
              onClick={handleViewOnChart}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#2962FF] hover:bg-[#1E4BD8] text-white text-sm font-bold transition-colors"
            >
              <FiEye size={15} /> View on Chart
            </button>
            <button
              onClick={dismissSignal}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#2A2E39] hover:bg-[#3a3f4d] text-white text-sm font-bold transition-colors"
            >
              <FiX size={15} /> Dismiss
            </button>
          </div>

          <div className="flex items-center justify-center gap-1.5 px-5 pb-4">
            {isLong ? <FiTrendingUp className="text-[#22C55E]" size={13} /> : <FiTrendingDown className="text-[#EF4444]" size={13} />}
            <span className="text-[10px] text-[#9598A1]">
              {isLong ? 'Bullish' : 'Bearish'} confirmation complete — high-probability setup detected
            </span>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
