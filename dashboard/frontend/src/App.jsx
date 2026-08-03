import React, { useEffect, useMemo, useRef, useState } from 'react';

const API_BASE = '';

function getWebSocketUrl(symbol, timeframe) {
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  const hostname = window.location.hostname === 'localhost' ? '127.0.0.1' : window.location.hostname;
  const port = window.location.port === '5173' ? '8000' : window.location.port;
  const host = port ? `${hostname}:${port}` : hostname;
  const query = `symbol=${encodeURIComponent(symbol)}&timeframe=${encodeURIComponent(timeframe)}`;
  return `${protocol}://${host}/ws/signals?${query}`;
}

async function fetchJSON(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, options);
  if (!response.ok) {
    throw new Error(`API error ${response.status}: ${response.statusText}`);
  }
  return response.json();
}

function TradingViewChart({ symbol, timeframe }) {
  const containerRef = useRef(null);
  const widgetRef = useRef(null);
  const interval = useMemo(() => {
    switch (timeframe) {
      case '1h':
        return '60';
      case '4h':
        return '240';
      case '1d':
        return 'D';
      default:
        return timeframe;
    }
  }, [timeframe]);

  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    function createWidget() {
      if (window.TradingView && containerRef.current) {
        widgetRef.current = new window.TradingView.widget({
          autosize: true,
          symbol: symbol || 'BINANCE:BTCUSDT',
          interval: interval || '60',
          timezone: 'Etc/UTC',
          theme: 'dark',
          style: '1',
          locale: 'en',
          toolbar_bg: '#1f2937',
          enable_publishing: false,
          hide_side_toolbar: false,
          allow_symbol_change: true,
          container_id: containerRef.current.id,
          studies: ['MASimple@tv-basicstudies'],
        });
      }
    }

    const existingScript = document.getElementById('tradingview-widget-script');
    if (window.TradingView) {
      createWidget();
      return () => {
        if (widgetRef.current && widgetRef.current.remove) {
          widgetRef.current.remove();
        }
      };
    }

    if (!existingScript) {
      const script = document.createElement('script');
      script.id = 'tradingview-widget-script';
      script.src = 'https://s3.tradingview.com/tv.js';
      script.async = true;
      script.onload = createWidget;
      document.body.appendChild(script);
    } else {
      const interval = setInterval(() => {
        if (window.TradingView) {
          clearInterval(interval);
          createWidget();
        }
      }, 250);
      return () => clearInterval(interval);
    }

    return undefined;
  }, [symbol, interval]);

  return <div className="chart-frame" ref={containerRef} id={`tv-chart-${symbol}-${interval}`} />;
}

function App() {
  const [settings, setSettings] = useState(null);
  const [settingsForm, setSettingsForm] = useState(null);
  const [summary, setSummary] = useState(null);
  const [trades, setTrades] = useState([]);
  const [signalInfo, setSignalInfo] = useState(null);
  const [liveData, setLiveData] = useState(null);
  const [error, setError] = useState(null);
  const [infoMessage, setInfoMessage] = useState(null);
  const [selectedSymbol, setSelectedSymbol] = useState('BTCUSDT');
  const [selectedTimeframe, setSelectedTimeframe] = useState('1h');
  const wsRef = useRef(null);
  const reconnectTimer = useRef(null);

  useEffect(() => {
    async function loadInitial() {
      try {
        const settingsData = await fetchJSON('/api/settings');
        const normalizedSettings = {
          ...settingsData,
          telegram_enabled: settingsData.telegram_enabled ?? false,
          use_demo_data: settingsData.use_demo_data ?? true,
        };
        setSettings(normalizedSettings);
        setSettingsForm(normalizedSettings);
        setSelectedSymbol(settingsData.symbol);
        setSelectedTimeframe(settingsData.timeframe);
        setSummary(await fetchJSON('/api/summary'));
        setTrades(await fetchJSON('/api/trades?limit=20'));
        setSignalInfo(await fetchJSON(`/api/signal?symbol=${settingsData.symbol}&timeframe=${settingsData.timeframe}`));
      } catch (err) {
        setError(err.message || String(err));
      }
    }
    loadInitial();
  }, []);

  useEffect(() => {
    if (!selectedSymbol || !selectedTimeframe) {
      return;
    }

    async function updateSettings() {
      try {
        const updatedSettings = await fetchJSON('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ symbol: selectedSymbol, timeframe: selectedTimeframe }),
        });
        setSettings(updatedSettings);
        setSignalInfo(await fetchJSON(`/api/signal?symbol=${selectedSymbol}&timeframe=${selectedTimeframe}`));
        setSummary(await fetchJSON('/api/summary'));
        setTrades(await fetchJSON('/api/trades?limit=20'));
      } catch (err) {
        setError(err.message);
      }
    }

    updateSettings();
  }, [selectedSymbol, selectedTimeframe]);

  const handleSettingsChange = (key, value) => {
    setSettingsForm((current) => ({ ...current, [key]: value }));
  };

  const saveSettings = async () => {
    if (!settingsForm) {
      return;
    }
    try {
      const updatedSettings = await fetchJSON('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settingsForm),
      });
      setSettings(updatedSettings);
      setSettingsForm({ ...settingsForm, ...updatedSettings });
      setInfoMessage('Settings saved successfully.');
      setTimeout(() => setInfoMessage(null), 3500);
    } catch (err) {
      setError(err.message || String(err));
    }
  };

  useEffect(() => {
    function closeSocket() {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    }

    function createSocket() {
      const socket = new WebSocket(getWebSocketUrl(selectedSymbol, selectedTimeframe));
      socket.onopen = () => setError(null);
      socket.onmessage = async (event) => {
        const rawMessage = typeof event.data === 'string' ? event.data : await event.data.text();
        const parsed = rawMessage ? JSON.parse(rawMessage) : null;
        const payload = parsed?.data ?? parsed;
        setLiveData(payload);
        setSummary(payload?.summary);
        setTrades(payload?.trades || []);
      };
      socket.onclose = () => {
        reconnectTimer.current = window.setTimeout(createSocket, 3000);
      };
      socket.onerror = (event) => {
        setError('Realtime stream disconnected.');
        socket.close();
      };
      wsRef.current = socket;
    }

    if (selectedSymbol && selectedTimeframe) {
      closeSocket();
      createSocket();
    }

    return () => {
      closeSocket();
      if (reconnectTimer.current) {
        window.clearTimeout(reconnectTimer.current);
      }
    };
  }, [selectedSymbol, selectedTimeframe]);

  const signal = useMemo(() => {
    return liveData?.signal || signalInfo?.signal || null;
  }, [liveData, signalInfo]);

  const explanation = useMemo(() => {
    return liveData?.explanation || signalInfo?.explanation || 'No explanation available yet.';
  }, [liveData, signalInfo]);

  const stats = useMemo(() => {
    return summary || { total_trades: 0, total_pnl: 0, average_pnl: 0, best_trade: 0, worst_trade: 0 };
  }, [summary]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <h1>AI Trading Assistant</h1>
          <p className="subtitle">Live dashboard, signals, strategy insights, and P&amp;L tracking.</p>
        </div>
        <div className="selector-row">
          <label>
            Symbol
            <select value={selectedSymbol} onChange={(event) => setSelectedSymbol(event.target.value)}>
              {settings?.symbols?.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
          <label>
            Timeframe
            <select value={selectedTimeframe} onChange={(event) => setSelectedTimeframe(event.target.value)}>
              {settings?.timeframes?.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
        </div>
      </header>

      {error && <div className="notification error">{error}</div>}

      <main className="dashboard-grid">
        <section className="card chart-card">
          <div className="card-header">
            <div>
              <h2>TradingView Chart</h2>
              <p>Live price and technical view for {selectedSymbol}</p>
            </div>
          </div>
          <TradingViewChart symbol={`BINANCE:${selectedSymbol}`} timeframe={selectedTimeframe} />
        </section>

        <section className="card metrics-card">
          <div className="card-header">
            <h2>Performance Snapshot</h2>
          </div>
          <div className="stats-grid">
            <div className="stat"><span>Total Trades</span><strong>{stats.total_trades}</strong></div>
            <div className="stat"><span>Total P&amp;L</span><strong>{stats.total_pnl.toFixed(2)}</strong></div>
            <div className="stat"><span>Average P&amp;L</span><strong>{stats.average_pnl.toFixed(2)}</strong></div>
            <div className="stat"><span>Best Trade</span><strong>{stats.best_trade.toFixed(2)}</strong></div>
            <div className="stat"><span>Worst Trade</span><strong>{stats.worst_trade.toFixed(2)}</strong></div>
          </div>
        </section>

        <section className="card signal-card">
          <div className="card-header">
            <div>
              <h2>Real-Time Signal</h2>
              <p>Latest automated trade signal and AI explanation.</p>
            </div>
            <span className={`badge ${signal?.direction || 'neutral'}`}>{(signal?.direction || 'neutral').toUpperCase()}</span>
          </div>
          <div className="signal-content">
            <div className="signal-row">
              <span>Price</span>
              <strong>{liveData?.price?.toFixed(2) ?? signal?.entry_price?.toFixed(2) ?? '-'}</strong>
            </div>
            <div className="signal-row">
              <span>Entry</span>
              <strong>{signal?.entry_price?.toFixed(2) ?? '-'}</strong>
            </div>
            <div className="signal-row">
              <span>Stop Loss</span>
              <strong>{signal?.stop_loss?.toFixed(2) ?? '-'}</strong>
            </div>
            <div className="signal-row">
              <span>Take Profit</span>
              <strong>{signal?.take_profit?.toFixed(2) ?? '-'}</strong>
            </div>
            <div className="signal-row">
              <span>Confidence</span>
              <strong>{signal?.confidence ? `${(signal.confidence * 100).toFixed(0)}%` : '-'}</strong>
            </div>
            <div className="explanation-block">
              <h3>AI Explanation</h3>
              <p>{explanation}</p>
            </div>
          </div>
        </section>

        <section className="card history-card">
          <div className="card-header">
            <div>
              <h2>Trade History</h2>
              <p>Closed trades, P&amp;L and execution details.</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Side</th>
                  <th>Entry</th>
                  <th>Exit</th>
                  <th>P&amp;L</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {trades.length > 0 ? trades.map((trade) => (
                  <tr key={trade.id}>
                    <td>{trade.symbol}</td>
                    <td>{trade.direction}</td>
                    <td>{trade.entry_price?.toFixed(2) ?? '-'}</td>
                    <td>{trade.exit_price?.toFixed(2) ?? '-'}</td>
                    <td>{trade.pnl?.toFixed(2) ?? '-'}</td>
                    <td>{trade.status}</td>
                  </tr>
                )) : (
                  <tr><td colSpan="6">No trade history yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

            <section className="card settings-card">
          <div className="card-header">
            <div>
              <h2>Settings</h2>
              <p>Configure runtime options and Telegram alerts.</p>
            </div>
          </div>
          <div className="settings-grid">
            <div>
              <label>Use demo data</label>
              <select
                value={settingsForm?.use_demo_data ? 'true' : 'false'}
                onChange={(event) => handleSettingsChange('use_demo_data', event.target.value === 'true')}
              >
                <option value="true">Enabled</option>
                <option value="false">Disabled</option>
              </select>
            </div>
            <div>
              <label>Telegram alerts</label>
              <select
                value={settingsForm?.telegram_enabled ? 'true' : 'false'}
                onChange={(event) => handleSettingsChange('telegram_enabled', event.target.value === 'true')}
              >
                <option value="true">Enabled</option>
                <option value="false">Disabled</option>
              </select>
              <span>{settings?.telegram_configured ? 'Configured' : 'Not configured'}</span>
            </div>
            <div>
              <label>Risk per trade</label>
              <input
                type="number"
                step="0.01"
                value={settingsForm?.risk_per_trade ?? ''}
                onChange={(event) => handleSettingsChange('risk_per_trade', parseFloat(event.target.value) || 0)}
              />
            </div>
            <div>
              <label>Minimum confidence</label>
              <input
                type="number"
                step="0.01"
                value={settingsForm?.min_confidence ?? ''}
                onChange={(event) => handleSettingsChange('min_confidence', parseFloat(event.target.value) || 0)}
              />
            </div>
            <div>
              <label>Max position size</label>
              <input
                type="number"
                step="0.01"
                value={settingsForm?.max_position_size ?? ''}
                onChange={(event) => handleSettingsChange('max_position_size', parseFloat(event.target.value) || 0)}
              />
            </div>
            <div>
              <label>Real-time stream</label>
              <span>{liveData ? 'Connected' : 'Connecting...'}</span>
            </div>
            <div className="settings-actions">
              <button type="button" onClick={saveSettings}>Save settings</button>
              <a className="report-link" href="/reports/performance_dashboard.html" target="_blank" rel="noreferrer">Open performance report</a>
            </div>
            {infoMessage && <div className="notification success">{infoMessage}</div>}
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
