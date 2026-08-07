import React from 'react';
import { motion } from 'framer-motion';
import { FiCpu, FiLayers, FiSliders, FiArrowRight, FiClock } from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';

/**
 * BuildStrategy — Phase 11 "Coming Soon" page.
 * No functionality yet — only a polished placeholder with a modern
 * dark trading-terminal aesthetic.
 */
export default function BuildStrategy() {
  const navigate = useNavigate();

  return (
    <div className="relative min-h-full w-full flex flex-col items-center justify-center overflow-hidden bg-base">
      {/* Decorative gradient orbs */}
      <div className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-primary/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-buy/10 blur-3xl" />
      <div className="pointer-events-none absolute top-1/3 right-1/4 w-64 h-64 rounded-full bg-sell/10 blur-3xl" />

      <div className="relative max-w-xl w-full px-6 text-center">
        {/* Icon stack */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="flex items-center justify-center gap-3 mb-8"
        >
          <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/15 text-primary border border-primary/20">
            <FiSliders size={26} />
          </div>
          <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-buy/15 text-buy border border-buy/20">
            <FiCpu size={26} />
          </div>
          <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-sell/15 text-sell border border-sell/20">
            <FiLayers size={26} />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface border border-border/60 mb-4">
            <FiClock size={12} className="text-primary" />
            <span className="text-[11px] font-semibold text-muted uppercase tracking-widest">
              Coming in Phase 12
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white mb-4">
            Build Strategy
          </h1>
          <p className="text-muted text-sm sm:text-base leading-relaxed max-w-md mx-auto">
            Design, backtest, and deploy your own AI-driven trading strategies.
            This workspace is under construction — full strategy builder
            functionality arrives in the next phase.
          </p>
        </motion.div>

        {/* Feature preview chips */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-10"
        >
          {[
            { label: 'Visual Strategy Builder', icon: FiSliders },
            { label: 'Backtesting Engine', icon: FiLayers },
            { label: 'AI Optimisation', icon: FiCpu },
          ].map(({ label, icon: Icon }) => (
            <div
              key={label}
              className="flex flex-col items-center gap-2 px-4 py-5 rounded-card bg-surface/60 border border-border/60"
            >
              <Icon size={20} className="text-primary" />
              <span className="text-xs font-semibold text-white">{label}</span>
            </div>
          ))}
        </motion.div>

        {/* CTA back to dashboard */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          className="mt-10"
        >
          <button
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-hover text-white text-sm font-semibold transition-colors"
          >
            Back to Dashboard
            <FiArrowRight size={15} />
          </button>
        </motion.div>
      </div>
    </div>
  );
}

