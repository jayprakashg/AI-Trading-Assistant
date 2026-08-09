import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createSignalStream } from '../services/websocket';
import { useMarket } from './MarketContext';

const SignalMonitorContext = createContext(null);

const VOICE_PREF_KEY = 'signal_voice_enabled';

// Hard high-probability gate. Only signals that meet ALL of these are surfaced.
// These mirror the backend Decision Engine / Signal Engine thresholds.
const MIN_CONFIDENCE = 0.75; // backend confidence (SignalEngine)
const MIN_PROBABILITY = 0.75; // success probability (0.75 = 75%)
const MIN_RR = 2.0; // minimum risk/reward
const DEBOUNCE_MS = 30000; // avoid signal spam (30s between popups per pair)

function loadVoicePref() {
  try {
    const raw = window.localStorage.getItem(VOICE_PREF_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

/** Speak a voice alert using the Web Speech API. */
function speak(text) {
  try {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.95;
    utter.pitch = 1;
    utter.volume = 1;
    window.speechSynthesis.speak(utter);
  } catch {
    /* voice is best-effort */
  }
}

/**
 * Validates that a backend signal qualifies as a HIGH-PROBABILITY trade.
 * A signal is only considered confirmed when the backend produced a real
 * signal object AND it passes the confidence / probability / RR gates.
 *
 * Gates (unchanged):
 *   - signal must be non-null with a valid long/short direction
 *   - confidence >= 0.75
 *   - probability (or confidence-derived) >= 0.75
 *   - risk/reward >= 2.0
 */
function isHighProbabilitySignal(signal) {
  if (!signal || !signal.symbol) return false;
  if (signal.direction !== 'long' && signal.direction !== 'short') return false;

  const confidence = Number(signal.confidence ?? 0);
  const rr = Number(signal.risk_reward ?? 0);
  if (confidence < MIN_CONFIDENCE) return false;
  if (rr < MIN_RR) return false;

  // Probability: fall back to confidence-derived estimate when absent.
  const probability = Number(signal.metadata?.success_probability ?? signal.success_probability ?? 0);
  const effectiveProb = probability > 0 ? probability : confidence;
  if (effectiveProb < MIN_PROBABILITY) return false;

  return true;
}

/**
 * Global real-time high-probability signal monitor.
 *
 * Continuously listens ONLY to the currently selected symbol + timeframe
 * (from MarketContext). Whenever the symbol or timeframe changes, the old
 * WebSocket is closed and a single new connection is opened for the new pair —
 * never duplicates, never a stale pair.
 *
 * When the backend emits a non-null, confirmed high-probability LONG/SHORT
 * signal for the CURRENT pair, it:
 *   - opens the global popup (regardless of the active page)
 *   - plays a voice alert (if enabled)
 *   - records the recent signal for the "Recent Signals" feed
 *
 * Messages from any other symbol/timeframe are discarded. It never
 * auto-executes trades — signals only.
 */
export function SignalMonitorProvider({ children }) {
  const { symbol, timeframe } = useMarket();
  const [currentSignal, setCurrentSignal] = useState(null);
  const [recentSignals, setRecentSignals] = useState([]);
  const [voiceEnabled, setVoiceEnabledState] = useState(loadVoicePref);
  const [monitorStatus, setMonitorStatus] = useState('disconnected');

  // Live refs so the (stable) message handler always sees the CURRENT pair.
  const symbolRef = useRef(symbol);
  const timeframeRef = useRef(timeframe);
  symbolRef.current = symbol;
  timeframeRef.current = timeframe;

  // Track the single active WebSocket so we can guarantee no duplicates.
  const activeStreamRef = useRef(null);

  const lastEmitRef = useRef({});
  const voiceRef = useRef(voiceEnabled);
  voiceRef.current = voiceEnabled;

  useEffect(() => {
    try {
      window.localStorage.setItem(VOICE_PREF_KEY, String(voiceEnabled));
    } catch {
      /* ignore storage errors */
    }
  }, [voiceEnabled]);

  const setVoiceEnabled = useCallback((v) => setVoiceEnabledState(!!v), []);

  // Stable callback (no changing deps) so the effect only re-runs when the
  // symbol / timeframe actually change — preventing duplicate connections.
  const handleMessage = useCallback((payload) => {
    const signal = payload?.signal;

    // 1) A confirmed trade requires a real backend signal (non-null).
    if (!signal) return;

    // 2) Stale / foreign-pair guard — only accept signals matching the
    //    CURRENTLY selected symbol + timeframe.
    const curSym = symbolRef.current;
    const curTf = timeframeRef.current;
    if (!signal.symbol || signal.symbol !== curSym) return;
    if (signal.timeframe && signal.timeframe !== curTf) return;

    // 3) High-probability gates (confidence/probability/RR).
    if (!isHighProbabilitySignal(signal)) return;

    // 4) Debounce per pair to avoid signal spam.
    const key = `${curSym}:${curTf}:${signal.direction}`;
    const now = Date.now();
    const last = lastEmitRef.current[key] || 0;
    if (now - last < DEBOUNCE_MS) return;
    lastEmitRef.current[key] = now;

// Derive TP1/TP2/TP3 from entry + SL + RR (backend guarantees min 1:2 RR).
    const entry = Number(signal.entry_price);
    const stop = Number(signal.stop_loss);
    const rr = Number(signal.risk_reward ?? 0);
    const isLong = signal.direction === 'long';
    const risk = Math.abs(entry - stop);
    const takeProfits =
      (Array.isArray(signal.take_profits) && signal.take_profits.length
        ? signal.take_profits
        : [signal.take_profit].filter(Boolean)
      ).map(Number);
    // If only a single TP is provided, expand to TP1/TP2/TP3 at 1x / 2x / 3x risk.
    const expandedTPs =
      takeProfits.length >= 3
        ? takeProfits.slice(0, 3)
        : [1, Math.max(2, rr || 2), Math.max(3, (rr || 2) * 1.5)].map((m) =>
            isLong ? entry + risk * m : entry - risk * m
          );

    const enriched = {
      ...signal,
      symbol: signal.symbol,
      timeframe: signal.timeframe || curTf,
      tradeAllowed: true,
      probability: Number(
        signal.metadata?.success_probability ?? signal.success_probability ?? 0
      ) || Number(signal.confidence ?? 0),
      aiScore: Number(signal.metadata?.ai_score ?? signal.confidence * 100),
      support: signal.metadata?.support ?? null,
      resistance: signal.metadata?.resistance ?? null,
      entry,
      stopLoss: stop,
      takeProfits: expandedTPs,
      riskReward: rr,
      confirmations: Number(signal.metadata?.confirmations ?? 0),
      keyConfirmations: signal.metadata?.bullish_factors || signal.metadata?.bearish_factors || [],
      detectedAt: new Date().toISOString(),
    };

    setCurrentSignal(enriched);
    setRecentSignals((prev) => [enriched, ...prev].slice(0, 20));

    // Voice alert only for confirmed high-probability trades.
    if (voiceRef.current) {
      const side = signal.direction === 'long' ? 'Long' : 'Short';
      speak(`High probability trade confirmed. ${curSym} ${side}.`);
    }
  }, []);

  // Single connection per symbol/timeframe. When symbol or timeframe changes,
  // cleanup closes the previous stream and a brand-new one opens for the new
  // pair. handleMessage is stable, so it never causes a reconnection.
  useEffect(() => {
    if (!symbol || !timeframe) return undefined;

    // Defensive: close any lingering stream before opening the new one,
    // guaranteeing exactly ONE active connection at any time.
    if (activeStreamRef.current) {
      try {
        activeStreamRef.current.close();
      } catch {
        /* ignore */
      }
      activeStreamRef.current = null;
    }

    let stream;
    try {
      stream = createSignalStream({
        symbol,
        timeframe,
        onMessage: handleMessage,
        onStatusChange: setMonitorStatus,
      });
    } catch {
      return undefined;
    }
    activeStreamRef.current = stream;

    return () => {
      try {
        stream.close();
      } catch {
        /* ignore */
      }
      if (activeStreamRef.current === stream) activeStreamRef.current = null;
    };
  }, [symbol, timeframe, handleMessage]);

  // If the active stream reference ever becomes stale, drop it.
  useEffect(() => {
    return () => {
      if (activeStreamRef.current) {
        try {
          activeStreamRef.current.close();
        } catch {
          /* ignore */
        }
        activeStreamRef.current = null;
      }
    };
  }, []);

  const dismissSignal = useCallback(() => setCurrentSignal(null), []);
  const clearRecent = useCallback(() => setRecentSignals([]), []);

  const value = useMemo(
    () => ({
      currentSignal,
      recentSignals,
      voiceEnabled,
      setVoiceEnabled,
      dismissSignal,
      clearRecent,
      monitorStatus,
    }),
    [currentSignal, recentSignals, voiceEnabled, setVoiceEnabled, dismissSignal, clearRecent, monitorStatus]
  );

  return <SignalMonitorContext.Provider value={value}>{children}</SignalMonitorContext.Provider>;
}

export function useSignalMonitor() {
  const ctx = useContext(SignalMonitorContext);
  if (!ctx) throw new Error('useSignalMonitor must be used within a SignalMonitorProvider');
  return ctx;
}

export default SignalMonitorProvider;

