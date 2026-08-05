import React, { useEffect, useMemo, useRef } from 'react';
import { getMarketMeta, getTradingViewInterval } from '../../utils/marketMeta';
import { CardHeader } from '../ui/Card';
import Skeleton from '../ui/Skeleton';

/**
 * Isolated TradingView chart widget.
 */
export default function ChartPanel({ symbol, timeframe, height = 480 }) {
  const containerRef = useRef(null);
  const widgetRef = useRef(null);
  const meta = getMarketMeta(symbol);
  const interval = getTradingViewInterval(timeframe);

  const tvSymbol = useMemo(() => meta.tvSymbol, [meta.tvSymbol]);

  useEffect(() => {
    if (!containerRef.current) return undefined;

    function createWidget() {
      if (window.TradingView && containerRef.current) {
        widgetRef.current = new window.TradingView.widget({
          autosize: true,
          symbol: tvSymbol,
          interval,
          timezone: 'Etc/UTC',
          theme: 'dark',
          style: '1',
          locale: 'en',
          toolbar_bg: '#1E293B',
          bgColor: '#0F172A',
          enable_publishing: false,
          allow_symbol_change: true,
          container_id: 'tv-chart-container',
          studies: ['MASimple@tv-basicstudies'],
          disabled_features: ['header_widget_add', 'header_legend_remove'],
        });
      }
    }

    if (window.TradingView) {
      createWidget();
      return () => {
        widgetRef.current?.remove?.();
        widgetRef.current = null;
      };
    }

    const container = containerRef.current;
    const existingScript = document.getElementById('tradingview-widget-script');
    const onLoad = () => createWidget();

    if (!existingScript) {
      const script = document.createElement('script');
      script.id = 'tradingview-widget-script';
      script.src = 'https://s3.tradingview.com/tv.js';
      script.async = true;
      script.onload = onLoad;
      document.body.appendChild(script);
    } else {
      const intervalId = window.setInterval(() => {
        if (window.TradingView) {
          window.clearInterval(intervalId);
          createWidget();
        }
      }, 250);
      return () => {
        window.clearInterval(intervalId);
        widgetRef.current?.remove?.();
        widgetRef.current = null;
      };
    }

    return () => {
      widgetRef.current?.remove?.();
      widgetRef.current = null;
      if (!container) return;
    };
  }, [tvSymbol, interval]);

  return (
    <div className="card overflow-hidden">
      <div className="p-5 pb-3">
        <CardHeader title="Market Chart" subtitle={`${meta.name} · Live price action`} />
      </div>
      <div className="relative px-5 pb-5">
        <div className="relative" style={{ height }}>
          <div className="absolute inset-0 flex items-center justify-center -z-10">
            <Skeleton className="w-full h-full" />
          </div>
          <div
            ref={containerRef}
            id="tv-chart-container"
            className="absolute inset-0 rounded-2xl overflow-hidden"
          />
        </div>
      </div>
    </div>
  );
}
