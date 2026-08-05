// Central metadata for the supported markets.
export const MARKET_META = {
  BTCUSDT: { name: 'Bitcoin', symbol: 'BTC', icon: '₿', color: '#F7931A', tvSymbol: 'BINANCE:BTCUSDT', digits: 2 },
  ETHUSDT: { name: 'Ethereum', symbol: 'ETH', icon: 'Ξ', color: '#627EEA', tvSymbol: 'BINANCE:ETHUSDT', digits: 2 },
  XRPUSDT: { name: 'Ripple', symbol: 'XRP', icon: '✕', color: '#25A768', tvSymbol: 'BINANCE:XRPUSDT', digits: 4 },
  XAUUSD: { name: 'Gold', symbol: 'XAU', icon: 'Au', color: '#D4AF37', tvSymbol: 'OANDA:XAUUSD', digits: 2 },
};

export const TIMEFRAME_LABELS = {
  '15m': '15 Min',
  '1h': '1 Hour',
  '4h': '4 Hours',
  '1d': '1 Day',
};

export function getMarketMeta(symbol) {
  return MARKET_META[symbol] || {
    name: symbol,
    symbol,
    icon: '●',
    color: '#3B82F6',
    tvSymbol: `BINANCE:${symbol}`,
    digits: 2,
  };
}

export function getTimeframeLabel(tf) {
  return TIMEFRAME_LABELS[tf] || tf;
}

export function getTradingViewInterval(timeframe) {
  switch (timeframe) {
    case '15m':
      return '15';
    case '1h':
      return '60';
    case '4h':
      return '240';
    case '1d':
      return 'D';
    default:
      return '60';
  }
}
