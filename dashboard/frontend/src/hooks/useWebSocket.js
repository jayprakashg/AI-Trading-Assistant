import { useEffect, useRef, useState } from 'react';
import { createSignalStream } from '../services/websocket';

/**
 * Hook that subscribes to the live signal WebSocket stream.
 */
export function useWebSocket({ symbol, timeframe, onMessage }) {
  const [status, setStatus] = useState('disconnected'); // connecting | connected | disconnected
  const streamRef = useRef(null);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    if (!symbol || !timeframe) return undefined;

    const stream = createSignalStream({
      symbol,
      timeframe,
      onMessage: (payload) => onMessageRef.current?.(payload),
      onStatusChange: setStatus,
    });

    streamRef.current = stream;
    return () => stream.close();
  }, [symbol, timeframe]);

  return { status, stream: streamRef.current };
}
