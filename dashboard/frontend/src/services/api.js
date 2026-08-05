import axios from 'axios';

const api = axios.create({
  baseURL: '',
  timeout: 20000,
});

export const fetchSettings = async () => {
  const { data } = await api.get('/api/settings');
  return data;
};

export const updateSettings = async (payload) => {
  const { data } = await api.post('/api/settings', payload);
  return data;
};

export const fetchMarketData = async (symbol, timeframe, limit = 200) => {
  const { data } = await api.get('/api/market-data', {
    params: { symbol, timeframe, limit },
  });
  return data;
};

export const fetchMarketPrices = async (symbol, timeframe, limit = 120) => {
  const { data } = await api.get('/api/market-prices', {
    params: { symbol, timeframe, limit },
  });
  return data;
};

export const fetchSignal = async (symbol, timeframe) => {
  const { data } = await api.get('/api/signal', {
    params: { symbol, timeframe },
  });
  return data;
};

export const fetchTrades = async (limit = 100) => {
  const { data } = await api.get('/api/trades', { params: { limit } });
  return data;
};

export const fetchSummary = async () => {
  const { data } = await api.get('/api/summary');
  return data;
};

export const clearTrades = async () => {
  const { data } = await api.post('/api/clear-trades');
  return data;
};

export const fetchTelegramStatus = async () => {
  const { data } = await api.get('/api/telegram-status');
  return data;
};

export const fetchReport = async () => {
  const { data } = await api.get('/api/report');
  return data;
};

export default api;
