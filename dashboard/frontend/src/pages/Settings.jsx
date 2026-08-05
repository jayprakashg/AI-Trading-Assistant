import React, { useEffect, useState } from 'react';
import { FiSave, FiShield, FiSend, FiKey, FiSettings, FiCheck, FiX } from 'react-icons/fi';
import { useSettings } from '../hooks/useSettings';
import { fetchTelegramStatus } from '../services/api';
import PageHeader from '../components/ui/PageHeader';
import { CardHeader } from '../components/ui/Card';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../context/ThemeContext';
import { getTimeframeLabel } from '../utils/marketMeta';

function Toggle({ checked, onChange, label, description }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex items-center justify-between w-full text-left"
    >
      <div>
        <p className="text-sm font-medium text-white">{label}</p>
        {description && <p className="text-xs text-muted mt-0.5">{description}</p>}
      </div>
      <span
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
          checked ? 'bg-buy' : 'bg-surface2'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}

function Field({ label, children, hint }) {
  return (
    <div>
      <label className="block text-sm font-medium text-white mb-1.5">{label}</label>
      {children}
      {hint && <p className="text-xs text-muted mt-1">{hint}</p>}
    </div>
  );
}

export default function Settings() {
  const { settings, loading, save } = useSettings();
  const { success, error } = useToast();
  const { theme, toggleTheme } = useTheme();

  const [form, setForm] = useState(null);
  const [telegram, setTelegram] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) setForm(settings);
    fetchTelegramStatus()
      .then(setTelegram)
      .catch(() => setTelegram(null));
  }, [settings]);

  if (loading || !form) {
    return (
      <div className="space-y-6">
        <PageHeader title="Settings" subtitle="Configure your trading preferences." />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[0, 1].map((i) => (
            <div key={i} className="card p-5 space-y-4">
              <div className="h-5 w-32 bg-surface2 rounded animate-pulse" />
              {Array.from({ length: 4 }).map((_, j) => (
                <div key={j} className="h-10 bg-surface2 rounded-lg animate-pulse" />
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const handleSave = async () => {
    setSaving(true);
    try {
      await save({
        symbol: form.symbol,
        timeframe: form.timeframe,
        use_demo_data: form.use_demo_data,
        telegram_enabled: form.telegram_enabled,
        risk_per_trade: Number(form.risk_per_trade),
        min_confidence: Number(form.min_confidence),
        max_position_size: Number(form.max_position_size),
      });
      success('Settings saved successfully.');
    } catch (err) {
      error(err?.response?.data?.detail || err?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const telegramConfigured = telegram?.telegram_configured || settings?.telegram_configured;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Manage risk, notifications, and trading preferences."
        action={
          <button onClick={handleSave} disabled={saving} className="btn-primary">
            <FiSave size={16} /> {saving ? 'Saving…' : 'Save Changes'}
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Risk Settings */}
        <div className="card">
          <div className="p-5">
            <CardHeader title="Risk Management" subtitle="Control position sizing and confidence thresholds" icon={<FiShield size={20} />} />
            <div className="space-y-5">
              <Field label="Risk per trade (%)" hint="Percentage of capital risked per trade.">
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={form.risk_per_trade ?? ''}
                  onChange={(e) => set('risk_per_trade', e.target.value)}
                  className="input"
                />
              </Field>
              <Field label="Minimum confidence (%)" hint="Signals below this threshold are ignored.">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="1"
                  value={form.min_confidence ?? ''}
                  onChange={(e) => set('min_confidence', e.target.value)}
                  className="input"
                />
              </Field>
              <Field label="Max position size" hint="Maximum fraction of capital per position.">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.max_position_size ?? ''}
                  onChange={(e) => set('max_position_size', e.target.value)}
                  className="input"
                />
              </Field>
            </div>
          </div>
        </div>

        {/* Defaults */}
        <div className="card">
          <div className="p-5">
            <CardHeader title="Trading Defaults" subtitle="Default pair and timeframe" icon={<FiSettings size={20} />} />
            <div className="space-y-5">
              <Field label="Default Pair">
                <select value={form.symbol} onChange={(e) => set('symbol', e.target.value)} className="select">
                  {(settings.symbols || []).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </Field>
              <Field label="Default Timeframe">
                <select value={form.timeframe} onChange={(e) => set('timeframe', e.target.value)} className="select">
                  {(settings.timeframes || []).map((tf) => (
                    <option key={tf} value={tf}>{getTimeframeLabel(tf)}</option>
                  ))}
                </select>
              </Field>
              <Field label="Data Source">
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-base border border-border">
                  <span className={`w-2 h-2 rounded-full ${form.use_demo_data ? 'bg-warning' : 'bg-buy'}`} />
                  <span className="text-sm text-white">
                    {form.use_demo_data ? 'Demo Data' : 'Live Data'}
                  </span>
                  <span className="text-xs text-muted ml-auto">
                    {settings.data_source}
                  </span>
                </div>
              </Field>
              <div className="pt-2">
                <Toggle
                  checked={form.use_demo_data}
                  onChange={(v) => set('use_demo_data', v)}
                  label="Use demo data"
                  description="Simulate market data when real feed is unavailable."
                />
              </div>
            </div>
          </div>
        </div>

        {/* Telegram */}
        <div className="card">
          <div className="p-5">
            <CardHeader title="Telegram Notifications" subtitle="Receive signal alerts via Telegram" icon={<FiSend size={20} />} />
            <div className="space-y-5">
              <div className={`flex items-center gap-2 px-3 py-3 rounded-xl border ${
                telegramConfigured ? 'bg-buy/10 border-buy/30' : 'bg-warning/10 border-warning/30'
              }`}>
                {telegramConfigured ? <FiCheck className="text-buy" size={18} /> : <FiX className="text-warning" size={18} />}
                <span className={`text-sm font-medium ${telegramConfigured ? 'text-buy' : 'text-warning'}`}>
                  {telegramConfigured ? 'Telegram configured' : 'Not configured'}
                </span>
              </div>
              <div className="pt-2">
                <Toggle
                  checked={form.telegram_enabled}
                  onChange={(v) => set('telegram_enabled', v)}
                  label="Enable Telegram alerts"
                  description="Send signal alerts and trade updates."
                />
              </div>
              <Field label="Exchange">
                <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-base border border-border capitalize">
                  <FiSettings size={16} className="text-muted" />
                  <span className="text-sm text-white">{settings.exchange || 'binance'}</span>
                </div>
              </Field>
            </div>
          </div>
        </div>

        {/* API Keys */}
        <div className="card">
          <div className="p-5">
            <CardHeader title="API Keys" subtitle="Integration credentials (stored server-side)" icon={<FiKey size={20} />} />
            <div className="space-y-5">
              <Field label="Telegram Bot Token" hint="Configured in the server environment (.env).">
                <input
                  type="password"
                  placeholder={telegramConfigured ? '••••••••••••••••' : 'Not configured'}
                  disabled
                  className="input opacity-60 cursor-not-allowed"
                />
              </Field>
              <Field label="Telegram Chat ID" hint="Configured in the server environment (.env).">
                <input
                  type="password"
                  placeholder={telegram?.chat_id ? telegram.chat_id : 'Not configured'}
                  disabled
                  className="input opacity-60 cursor-not-allowed"
                />
              </Field>
              <div className="flex items-center justify-between pt-2">
                <div>
                  <p className="text-sm font-medium text-white">Appearance</p>
                  <p className="text-xs text-muted mt-0.5">Toggle between dark and light theme.</p>
                </div>
                <button onClick={toggleTheme} className="btn-secondary">
                  {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
