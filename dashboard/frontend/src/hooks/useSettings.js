import { useCallback, useEffect, useState } from 'react';
import { fetchSettings, updateSettings } from '../services/api';

/**
 * Global settings hook that loads config and allows updates.
 */
export function useSettings() {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    fetchSettings()
      .then((data) => {
        if (active) setSettings(data);
      })
      .catch((err) => {
        if (active) setError(err?.response?.data?.detail || err?.message || String(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const save = useCallback(async (payload) => {
    const updated = await updateSettings(payload);
    setSettings(updated);
    return updated;
  }, []);

  return { settings, loading, error, save, setSettings };
}
