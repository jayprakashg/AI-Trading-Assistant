export function getWebSocketUrl(symbol, timeframe) {
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  const hostname = window.location.hostname === 'localhost' ? '127.0.0.1' : window.location.hostname;
  const port = window.location.port === '5173' ? '8000' : window.location.port;
  const host = port ? `${hostname}:${port}` : hostname;
  const query = `symbol=${encodeURIComponent(symbol)}&timeframe=${encodeURIComponent(timeframe)}`;
  return `${protocol}://${host}/ws/signals?${query}`;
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
