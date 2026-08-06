import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  ColorType,
  CrosshairMode,
  createSeriesMarkers,
} from 'lightweight-charts';
import Skeleton from '../ui/Skeleton';
import {
  candlesToSeriesData,
  candlesToVolumeData,
  drawAnalysis,
  clearDrawings,
} from '../../utils/chartDrawings';

/**
 * Advanced GO-chart with candlestick + volume and programmatic overlay drawing.
 *
 * Exposes:
 *  - drawAnalysis(analysis)  -> render SMC/TA overlays on top of candles
 *  - clearAnalysis()         -> remove all overlays
 *  - getSeries()             -> access underlying candle series
 */
const AdvancedChart = forwardRef(function AdvancedChart(
  { candles = [], symbol = 'BTCUSDT', timeframe = '15m', height = 460 },
  ref
) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const candleSeriesRef = useRef(null);
  const volumeSeriesRef = useRef(null);
  const cleanupsRef = useRef([]);

  useImperativeHandle(ref, () => ({
drawAnalysis: (analysis) => {
      if (!candleSeriesRef.current) return [];
      // Clear previous overlays (price lines, line/area series) and markers.
      cleanupsRef.current = clearDrawings(cleanupsRef.current);
      createSeriesMarkers(candleSeriesRef.current, []);
      cleanupsRef.current = drawAnalysis(
        candles,
        analysis,
        candleSeriesRef.current,
        chartRef.current,
        volumeSeriesRef.current
      );
return cleanupsRef.current;
    },
    clearAnalysis: () => {
      cleanupsRef.current = clearDrawings(cleanupsRef.current);
      if (candleSeriesRef.current) {
        createSeriesMarkers(candleSeriesRef.current, []);
      }
    },
    getSeries: () => candleSeriesRef.current,
    getChart: () => chartRef.current,
  }));

  // Create/destroy the chart once.
  useEffect(() => {
    if (!containerRef.current) return undefined;
    const chart = createChart(containerRef.current, {
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#1E293B' },
        textColor: '#94A3B8',
        fontFamily: "'Inter', sans-serif",
      },
      grid: {
        vertLines: { color: 'rgba(51,65,85,0.25)' },
        horzLines: { color: 'rgba(51,65,85,0.25)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#3B82F6', labelBackgroundColor: '#2563EB' },
        horzLine: { color: '#3B82F6', labelBackgroundColor: '#2563EB' },
      },
      rightPriceScale: { borderColor: 'rgba(51,65,85,0.5)' },
      timeScale: { borderColor: 'rgba(51,65,85,0.5)', rightOffset: 4 },
      autoSize: true,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#22C55E',
      downColor: '#EF4444',
      borderVisible: true,
      borderUpColor: '#22C55E',
      borderDownColor: '#EF4444',
      wickVisible: true,
      wickUpColor: '#22C55E',
      wickDownColor: '#EF4444',
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    });
    chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;

    return () => {
      cleanupsRef.current = clearDrawings(cleanupsRef.current);
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
    };
  }, [height]);

  // Update candle data whenever candles change.
  useEffect(() => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current) return;
    const seriesData = candlesToSeriesData(candles);
    candleSeriesRef.current.setData(seriesData);
    volumeSeriesRef.current.setData(candlesToVolumeData(candles));
    chartRef.current?.timeScale?.fitContent?.();
  }, [candles]);

  return (
    <div className="relative" style={{ height }}>
      {(!candles || candles.length === 0) && (
        <div className="absolute inset-0 flex items-center justify-center z-10 bg-surface/60 rounded-xl">
          <Skeleton className="w-full h-full" />
        </div>
      )}
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
});

export default AdvancedChart;
