import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FiZap } from 'react-icons/fi';
import AdvancedChart from './AdvancedChart';
import AnalyzeButton from './AnalyzeButton';
import AnalysisPanel from './AnalysisPanel';
import { CardHeader } from '../ui/Card';
import { fetchMarketData } from '../../services/api';
import { fetchChartAnalysis } from '../../services/chartAnalysis';
import { getMarketMeta } from '../../utils/marketMeta';
import { useToast } from '../../context/ToastContext';

/**
 * Composer: candlestick chart + one-click Analyze + analysis panel.
 * Renders the chart and the analysis results side-by-side (or stacked).
 */
export default function ChartWithAnalysis({ symbol, timeframe, height = 460 }) {
  const chartRef = useRef(null);
  const { error: notifyError, success: notifySuccess } = useToast();

  const [candles, setCandles] = useState([]);
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [chartLoading, setChartLoading] = useState(true);

  const meta = getMarketMeta(symbol);

  // Load candle data whenever symbol/timeframe changes.
  useEffect(() => {
    let cancelled = false;
    setChartLoading(true);
    setAnalysis(null);
    fetchMarketData(symbol, timeframe, 300)
      .then((data) => {
        if (!cancelled) setCandles(data || []);
      })
      .catch(() => {
        if (!cancelled) setCandles([]);
      })
      .finally(() => {
        if (!cancelled) setChartLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [symbol, timeframe]);

  // Draw analysis whenever analysis result changes.
  useEffect(() => {
    if (analysis && chartRef.current) {
      chartRef.current.drawAnalysis(analysis);
    }
  }, [analysis]);

  const handleAnalyze = useCallback(async () => {
    if (loading) return;
    setLoading(true);
    try {
      const result = await fetchChartAnalysis(symbol, timeframe, 300);
      setAnalysis(result);
      if (chartRef.current) {
        chartRef.current.drawAnalysis(result);
      }
      notifySuccess('Analysis complete');
    } catch (err) {
      notifyError(err?.response?.data?.detail || err?.message || 'Analysis failed');
    } finally {
      setLoading(false);
    }
  }, [symbol, timeframe, loading, notifyError, notifySuccess]);

  const headerAction = useMemo(
    () => <AnalyzeButton onClick={handleAnalyze} loading={loading} />,
    [handleAnalyze, loading]
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <div className="xl:col-span-2">
        <div className="card overflow-hidden">
          <div className="p-5 pb-3">
            <CardHeader
              title={`${meta.name} Chart`}
              subtitle={`${meta.symbol} · ${timeframe} timeframe`}
              action={headerAction}
            />
          </div>

          <div className="relative px-5 pb-5">
            <div className="relative" style={{ height }}>
              {chartLoading && (
                <div className="absolute inset-0 bg-surface/60 rounded-2xl animate-pulse" />
              )}
              <AdvancedChart
                ref={chartRef}
                candles={candles}
                symbol={symbol}
                timeframe={timeframe}
                height={height}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="xl:col-span-1">
        <AnalysisPanel analysis={analysis} loading={loading} />
      </div>
    </div>
  );
}
