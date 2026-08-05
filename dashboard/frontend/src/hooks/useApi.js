import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Generic data-fetching hook with loading / error / refresh support.
 */
export function useApi(fetcher, initialArgs = [], { auto = true, deps = [] } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(auto);
  const [error, setError] = useState(null);
  const fetcherRef = useRef(fetcher);
  const argsRef = useRef(initialArgs);
  fetcherRef.current = fetcher;
  argsRef.current = initialArgs;

  const run = useCallback(async (...args) => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetcherRef.current(...args);
      setData(result);
      return result;
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || String(err));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (auto) {
      run(...argsRef.current);
    }
    // Re-run when the caller's deps change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, ...deps]);

  return { data, loading, error, setData, refetch: run };
}
