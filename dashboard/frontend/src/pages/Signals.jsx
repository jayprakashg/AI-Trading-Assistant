import React, { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { FiRefreshCw } from 'react-icons/fi';
import { useWebSocket } from '../hooks/useWebSocket';
import { useApi } from '../hooks/useApi';
import { fetchSignal } from '../services/api';
import PageHeader from '../components/ui/PageHeader';
import SignalCard from '../components/dashboard/SignalCard';
import AIExplanationCard from '../components/dashboard/AIExplanationCard';
import { useToast } from '../context/ToastContext';

export default function Signals() {
  const { selectedSymbol, selectedTimeframe, settings } = useOutletContext();
  const { success } = useToast();

  const [live, setLive] = useState(null);
  const { status } = useWebSocket({
    symbol: selectedSymbol,
    timeframe: selectedTimeframe,
    onMessage: setLive,
  });

  const { data: restSignal, loading, refetch } = useApi(
    fetchSignal,
    [selectedSymbol, selectedTimeframe],
    { deps: [selectedSymbol, selectedTimeframe] }
  );

  const signal = useMemo(() => live?.signal || restSignal?.signal || null, [live, restSignal]);
  const explanation = useMemo(
    () => live?.explanation || restSignal?.explanation || 'No actionable trade signal was generated.',
    [live, restSignal]
  );
  const livePrice = live?.price;

  const expectedProfit = useMemo(() => {
    if (!signal) return 0;
    const rr = Number(signal.risk_reward) || 0;
    return rr * Number(settings?.risk_per_trade || 0.01) * 100;
  }, [signal, settings]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Signals"
        subtitle="Live AI-generated trade signals with full rationale."
        action={
          <button onClick={() => refetch()} className="btn-secondary">
            <FiRefreshCw size={16} /> Refresh
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SignalCard
          signal={signal}
          price={livePrice ?? signal?.entry_price}
          expectedProfit={expectedProfit}
          symbol={selectedSymbol}
          timeframe={selectedTimeframe}
          loading={loading && !live}
        />
        <AIExplanationCard
          explanation={explanation}
          direction={signal?.direction}
          confidence={signal?.confidence}
          loading={loading && !live}
        />
      </div>

      {status === 'connected' ? (
        <p className="text-sm text-muted">
          <span className="inline-block w-2 h-2 rounded-full bg-buy mr-2 animate-pulse" />
          Live signal stream connected. Updates arrive automatically.
        </p>
      ) : (
        <p className="text-sm text-muted">
          <span className="inline-block w-2 h-2 rounded-full bg-warning mr-2" />
          Connecting to live signal stream…
        </p>
      )}
    </div>
  );
}
