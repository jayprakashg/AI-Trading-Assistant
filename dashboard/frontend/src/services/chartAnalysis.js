import api from './api';

/**
 * Fetch the full Smart Chart Analysis for a symbol/timeframe.
 * Returns { symbol, timeframe, trend, confidence, setup, summary, drawings[] }.
 */
export const fetchChartAnalysis = async (symbol, timeframe, limit = 300) => {
  const { data } = await api.get('/api/chart-analysis', {
    params: { symbol, timeframe, limit },
    timeout: 30000,
  });
  return data;
};

export default fetchChartAnalysis;
