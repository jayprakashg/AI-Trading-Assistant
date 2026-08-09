import React from 'react';
import {
  FiTrendingUp,
  FiTrendingDown,
  FiMinus,
  FiTarget,
  FiShield,
  FiActivity,
  FiBarChart2,
  FiLayers,
  FiZap,
  FiCpu,
} from 'react-icons/fi';
import { formatPrice, formatNumber } from '../../utils/formatters';
import { buildAllAnalysis } from '../../utils/analysisChecks';

function scoreColor(score) {
  if (score >= 75) return '#22C55E';
  if (score >= 50) return '#F5C543';
  return '#EF4444';
}

function tone(value) {
  if (value === 'bullish' || value === 'long' || value === true) return '#22C55E';
  if (value === 'bearish' || value === 'short') return '#EF4444';
  return '#9598A1';
}

function StatusRow({ label, value, status }) {
  const c = status === 'bullish' ? '#22C55E' : status === 'bearish' ? '#EF4444' : '#F5C543';
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-[#2A2E39]/40 last:border-0">
      <span className="text-[11px] text-[#9598A1]">{label}</span>
      <span className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: c }}>
        {status === 'bullish' ? <FiTrendingUp size={12} /> : status === 'bearish' ? <FiTrendingDown size={12} /> : <FiMinus size={12} />}
        {value}
      </span>
    </div>
  );
}

function ValueRow({ label, value, valueClass = 'text-white' }) {
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-[#2A2E39]/40 last:border-0">
      <span className="text-[11px] text-[#9598A1]">{label}</span>
      <span className={`text-[12px] font-bold truncate ${valueClass}`}>{value ?? '—'}</span>
    </div>
  );
}

function SectionHeader({ icon: Icon, title }) {
  return (
    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#3B82F6] mb-1 pt-3 first:pt-0">
      <Icon size={12} /> {title}
    </div>
  );
}

/**
 * All Analysis panel — fixed right-hand column.
 *
 * Shows the complete, easy-to-read breakdown of the analysis:
 * market trend, structure, BOS/CHOCH, liquidity sweep, FVG/order block, EMA,
 * RSI, volume, support, resistance, previous 2 days, multi-timeframe, AI score,
 * probability, entry, SL, TP1-3, and risk/reward.
 */
export default function AllAnalysisPanel({ analysis, candles, timeframe, loading = false }) {
  if (loading) {
    return (
      <div className="bg-[#131722] border border-[#2A2E39]/80 rounded-lg p-4 space-y-3 sticky top-2">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <FiCpu size={15} className="text-[#3B82F6]" /> All Analysis
        </div>
        {Array.from({ length: 14 }).map((_, i) => (
          <div key={i} className="h-8 rounded-lg bg-[#1E222D] animate-pulse" />
        ))}
      </div>
    );
  }

  const a = analysis || {};
  const decision = a.decision || {};
  const setup = a.setup || {};
  const drawings = a.drawings || [];

  // --- Derive structural checks from backend drawings ---
  const structure = {
    bos: { present: false, direction: 'neutral' },
    choch: { present: false, direction: 'neutral' },
    liquiditySweep: { present: false, direction: 'neutral' },
    fvg: { present: false, direction: 'neutral' },
    orderBlock: { present: false, direction: 'neutral' },
    support: null,
    resistance: null,
  };
  let bullishStruct = 0;
  let bearishStruct = 0;
  for (const d of drawings) {
    const kind = d?.kind;
    const data = d?.data || {};
    const dir = data?.direction || 'neutral';
    if (kind === 'bos') {
      structure.bos = { present: true, direction: dir };
      if (dir === 'bullish') bullishStruct += 1; else if (dir === 'bearish') bearishStruct += 1;
    } else if (kind === 'choch') {
      structure.choch = { present: true, direction: dir };
      if (dir === 'bullish') bullishStruct += 1; else if (dir === 'bearish') bearishStruct += 1;
    } else if (kind === 'liquidity_sweep') {
      structure.liquiditySweep = { present: true, direction: dir };
      if (dir === 'bullish') bullishStruct += 1; else if (dir === 'bearish') bearishStruct += 1;
    } else if (kind === 'fvg') {
      structure.fvg = { present: true, direction: dir };
      if (dir === 'bullish') bullishStruct += 1; else if (dir === 'bearish') bearishStruct += 1;
    } else if (kind === 'order_block') {
      structure.orderBlock = { present: true, direction: dir };
      if (dir === 'bullish') bullishStruct += 1; else if (dir === 'bearish') bearishStruct += 1;
    } else if (kind === 'zone') {
      if (data.type === 'support' || data.type === 'demand') structure.support = data.price;
      if (data.type === 'resistance' || data.type === 'supply') structure.resistance = data.price;
    }
  }

  const trend = a.trend || 'neutral';
  const marketStructure = bullishStruct > bearishStruct ? 'Bullish' : bearishStruct > bullishStruct ? 'Bearish' : 'Neutral';

  // Client-side computed confirmations from candles (real EMA/RSI/volume/prev-2-days/multi-TF).
  const checks = buildAllAnalysis(candles, analysis, timeframe);

  const score = Number(decision?.ai_score ?? 0);
  const color = scoreColor(score);
  const successProb = Number(decision?.success_probability ?? 0);
  const riskReward = Number(decision?.risk_reward ?? setup?.risk_reward ?? 0);
  const entry = decision?.entry ?? setup?.entry;
  const stopLoss = decision?.stop_loss ?? setup?.stop_loss;
  const takeProfits = decision?.take_profits ?? setup?.take_profits ?? [];
  const isTrade = decision?.decision === 'BUY' || decision?.decision === 'SELL';

  // Support / resistance from drawings or candles.
  const lastCandles = Array.isArray(candles) ? candles.slice(-10) : [];
  const support = structure.support ?? (lastCandles.length ? Math.min(...lastCandles.map((c) => Number(c.low))) : null);
  const resistance = structure.resistance ?? (lastCandles.length ? Math.max(...lastCandles.map((c) => Number(c.high))) : null);

  // Previous 2 days movement.
  let prev2 = { changePct: 0, direction: 'neutral' };
  if (Array.isArray(candles) && candles.length) {
    const minutes = { '1m': 1, '5m': 5, '15m': 15, '30m': 30, '1h': 60, '4h': 240, '1d': 1440 };
    const barsPerDay = Math.max(1, Math.round(1440 / (minutes[timeframe] || 60)));
    const window = Math.min(candles.length, Math.max(5, barsPerDay * 2));
    const slice = candles.slice(-window);
    const open = Number(slice[0].open);
    const close = Number(slice[slice.length - 1].close);
    prev2.changePct = open > 0 ? ((close - open) / open) * 100 : 0;
    prev2.direction = prev2.changePct > 0.05 ? 'bullish' : prev2.changePct < -0.05 ? 'bearish' : 'neutral';
  }

  return (
    <div className="bg-[#131722] border border-[#2A2E39]/80 rounded-lg p-4 sticky top-2 max-h-[calc(100vh-100px)] overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <FiCpu size={15} className="text-[#3B82F6]" /> All Analysis
        </div>
        <span className="text-[10px] uppercase tracking-wider text-[#9598A1]">{a.timeframe || timeframe}</span>
      </div>

      {/* AI Score */}
      <div className="rounded-lg bg-[#1E222D]/70 border border-[#2A2E39]/50 p-3 mb-1">
        <div className="flex items-end justify-between mb-1.5">
          <span className="text-[10px] uppercase tracking-wider text-[#9598A1]">AI Score</span>
          <span className="text-3xl font-black leading-none" style={{ color }}>
            {Number.isFinite(score) ? score.toFixed(1) : '-'}
            <span className="text-sm font-semibold text-[#9598A1]">/100</span>
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-[#2A2E39] overflow-hidden">
          <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, Math.max(0, score))}%`, backgroundColor: color }} />
        </div>
        <div className="flex items-center gap-2 mt-2 text-[11px] font-bold" style={{ color: tone(decision?.decision === 'SELL' ? 'bearish' : decision?.decision === 'BUY' ? 'bullish' : 'neutral') }}>
          {decision?.decision === 'BUY' ? <FiTrendingUp size={13} /> : decision?.decision === 'SELL' ? <FiTrendingDown size={13} /> : <FiMinus size={13} />}
          {(decision?.decision || 'NO TRADE').replace('_', ' ')}
        </div>
      </div>

      {/* Trend & Structure */}
      <SectionHeader icon={FiTrendingUp} title="Market Trend" />
      <StatusRow label="Primary trend" value={trend.charAt(0).toUpperCase() + trend.slice(1)} status={trend} />

      <SectionHeader icon={FiLayers} title="Market Structure" />
      <StatusRow label="Structure bias" value={marketStructure} status={marketStructure.toLowerCase()} />

      <SectionHeader icon={FiShield} title="BOS / CHOCH" />
      <StatusRow
        label="Break of structure"
        value={structure.bos.present ? `BOS ${structure.bos.direction}` : 'None'}
        status={structure.bos.present ? (structure.bos.direction === 'bullish' ? 'bullish' : 'bearish') : 'neutral'}
      />
      <StatusRow
        label="Change of character"
        value={structure.choch.present ? `CHOCH ${structure.choch.direction}` : 'None'}
        status={structure.choch.present ? (structure.choch.direction === 'bullish' ? 'bullish' : 'bearish') : 'neutral'}
      />

      <SectionHeader icon={FiActivity} title="Liquidity & Imbalance" />
      <StatusRow
        label="Liquidity sweep"
        value={structure.liquiditySweep.present ? `Sweep ${structure.liquiditySweep.direction}` : 'None'}
        status={structure.liquiditySweep.present ? (structure.liquiditySweep.direction === 'bullish' ? 'bullish' : 'bearish') : 'neutral'}
      />
      <StatusRow
        label="Fair value gap"
        value={structure.fvg.present ? `FVG ${structure.fvg.direction}` : 'None'}
        status={structure.fvg.present ? (structure.fvg.direction === 'bullish' ? 'bullish' : 'bearish') : 'neutral'}
      />
      <StatusRow
        label="Order block"
        value={structure.orderBlock.present ? `OB ${structure.orderBlock.direction}` : 'None'}
        status={structure.orderBlock.present ? (structure.orderBlock.direction === 'bullish' ? 'bullish' : 'bearish') : 'neutral'}
      />

<SectionHeader icon={FiBarChart2} title="Momentum & Volume" />
      <StatusRow
        label="EMA 20/50 alignment"
        value={checks.emaAlignment.status === 'neutral' ? 'Mixed' : checks.emaAlignment.status.charAt(0).toUpperCase() + checks.emaAlignment.status.slice(1)}
        status={checks.emaAlignment.status}
      />
      <StatusRow
        label="RSI / momentum"
        value={checks.rsi.status === 'neutral' ? 'Neutral' : checks.rsi.label}
        status={checks.rsi.status === 'overbought' || checks.rsi.status === 'oversold' ? 'neutral' : checks.rsi.status}
      />
      <StatusRow
        label="Volume confirmation"
        value={checks.volume.status === 'neutral' ? 'Neutral' : checks.volume.status.charAt(0).toUpperCase() + checks.volume.status.slice(1)}
        status={checks.volume.status}
      />

      <SectionHeader icon={FiTarget} title="Key Levels" />
      <ValueRow label="Support" value={formatPrice(support)} valueClass="text-[#22C55E]" />
      <ValueRow label="Resistance" value={formatPrice(resistance)} valueClass="text-[#EF4444]" />

      <SectionHeader icon={FiCpu} title="Context" />
      <StatusRow
        label="Prev 2 days"
        value={`${checks.prevTwoDays.changePct >= 0 ? '+' : ''}${formatNumber(checks.prevTwoDays.changePct, 2)}%`}
        status={checks.prevTwoDays.direction}
      />
      <StatusRow
        label="Multi-timeframe"
        value={checks.multiTimeframe.status === 'neutral' ? 'Mixed' : checks.multiTimeframe.status.charAt(0).toUpperCase() + checks.multiTimeframe.status.slice(1)}
        status={checks.multiTimeframe.status}
      />

      {/* Trade probability */}
      <div className="rounded-lg bg-[#1E222D]/70 border border-[#2A2E39]/50 p-3 mt-3">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] uppercase tracking-wider text-[#9598A1]">Trade Probability</span>
          <span className="text-xl font-black text-[#3B82F6]">{successProb ? `${formatNumber(successProb, 1)}%` : '—'}</span>
        </div>
        <div className="h-1.5 rounded-full bg-[#2A2E39] overflow-hidden">
          <div className="h-full rounded-full bg-[#3B82F6] transition-all" style={{ width: `${Math.min(100, Math.max(0, successProb))}%` }} />
        </div>
      </div>

      {/* Trade plan */}
      <SectionHeader icon={FiTarget} title="Trade Plan" />
      {isTrade ? (
        <>
          <ValueRow label="Entry" value={formatPrice(entry)} valueClass="text-[#22C55E]" />
          <ValueRow label="Stop Loss" value={formatPrice(stopLoss)} valueClass="text-[#EF4444]" />
          {(Array.isArray(takeProfits) ? takeProfits : []).map((tp, i) => (
            <ValueRow key={i} label={`Take Profit ${i + 1}`} value={formatPrice(tp)} valueClass="text-[#3B82F6]" />
          ))}
          <ValueRow label="Risk : Reward" value={riskReward ? `1 : ${formatNumber(riskReward)}` : '—'} valueClass="text-[#F5C543]" />
        </>
      ) : (
        <div className="text-[11px] text-[#9598A1] py-1">
          No trade plan — AI score {Number.isFinite(score) ? score.toFixed(1) : '-'}/100 did not meet the 75/100 threshold.
        </div>
      )}

      {/* AI Explanation */}
      {(decision?.trade_reason || a?.summary) && (
        <div className="rounded-lg bg-[#1E222D]/50 border border-[#2A2E39]/50 p-3 mt-3">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#3B82F6] mb-1.5">
            <FiZap size={12} /> AI Explanation
          </div>
          <p className="text-[11px] text-[#9598A1] leading-relaxed">
            {decision?.trade_reason || a?.summary}
          </p>
        </div>
      )}
    </div>
  );
}
