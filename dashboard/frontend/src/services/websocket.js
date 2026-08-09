export function getWebSocketUrl(symbol, timeframe) {
  // Use a RELATIVE WebSocket URL so the request goes through the current
  // host/port (e.g. the Vite dev server proxy at any port it runs on). This
  // avoids ERR_CONNECTION_REFUSED when the app is served from a non-5173 port.
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  const query = `symbol=${encodeURIComponent(symbol)}&timeframe=${encodeURIComponent(timeframe)}`;
  return `${protocol}://${window.location.host}/ws/signals?${query}`;
}

/**
 * Creates a WebSocket signal stream with automatic reconnection.
 * @param {string} symbol
 * @param {string} timeframe
 * @param {(data: object) => void} onMessage
 * @param {(status: 'connecting'|'connected'|'disconnected') => void} onStatusChange
 * @returns {{ close: () => void }}
 */
export function createSignalStream({ symbol, timeframe, onMessage, onStatusChange }) {
  let socket = null;
  let reconnectTimer = null;
  let closed = false;

  const connect = () => {
    if (closed) return;
    onStatusChange?.('connecting');
    socket = new WebSocket(getWebSocketUrl(symbol, timeframe));

    socket.onopen = () => onStatusChange?.('connected');

    socket.onmessage = async (event) => {
      const raw = typeof event.data === 'string' ? event.data : await event.data.text();
      const parsed = raw ? JSON.parse(raw) : null;
      const payload = parsed?.data ?? parsed;
      onMessage?.(payload);
    };

    socket.onclose = () => {
      onStatusChange?.('disconnected');
      if (!closed) {
        reconnectTimer = window.setTimeout(connect, 3000);
      }
    };

    socket.onerror = () => {
      socket?.close();
    };
  };

  connect();

  return {
    close: () => {
      closed = true;
      socket?.close();
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
    },
  };
}
