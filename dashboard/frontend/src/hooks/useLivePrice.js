import { useEffect, useRef, useState } from 'react';
import { fetchMarketPrices } from '../services/api';
import { parseTimestamp } from '../utils/candleCleaner';

/**
 * Real-time price hook for the current (forming) candle.
 *
 * The backend exposes the real live forming candle via `/api/market-prices`
 * (built from the exchange ticker through `fetch_live_tick`). This hook polls
 * that endpoint every ~1 second and passes the FULL live candle
 * `{ price, timestamp, open, high, low, close, volume }` to `onPrice`.
 *
 * The connection re-subscribes whenever `symbol` or `timeframe` changes and
 * fully cleans up (clears the interval) on change/unmount so only ONE live
 * updater is ever active at a time.
 *
 * `status` is `'connected'` ONLY when a live price request succeeds and
 * returns a valid price + timestamp; otherwise `'connecting'`/`'disconnected'`.
 *
 * @param {object}   opts
 * @param {string}   opts.symbol
 * @param {string}   opts.timeframe
 * @param {(data:{price:number,timestamp:number,open:number,high:number,low:number,close:number,volume:number})=>void} opts.onPrice
 * @param {number}   [opts.intervalMs=1000]
 * @returns {{ status: 'connected'|'connecting'|'disconnected' }}
 */
export function useLivePrice({ symbol, timeframe, onPrice, intervalMs = 1000 }) {
  const [status, setStatus] = useState('connecting');
  const onPriceRef = useRef(onPrice);
  onPriceRef.current = onPrice;

  useEffect(() => {
    if (!symbol || !timeframe) return undefined;

    let cancelled = false;
    let timer = null;

const poll = async () => {
      try {
        const data = await fetchMarketPrices(symbol, timeframe, 2);
        if (cancelled || !data) return;

        const price = Number(data.price);
        const timestamp = data.timestamp;
        const dataSource = data.data_source ?? data.source ?? 'UNKNOWN';
        const ts = parseTimestamp(timestamp);

        // [LIVE TRACE] log every incoming live response (symbol, timeframe,
        // data_source, price, OHLC, raw timestamp) so we can spot DEMO/LIVE
        // mixing, stale responses, or wrong-bucket values.
        if (typeof console !== 'undefined') {
          console.log(
            `[LIVE TRACE] symbol=${symbol} timeframe=${timeframe} data_source=${dataSource} ` +
              `price=${price} rawTs=${timestamp} parsedTs=${ts} ` +
              `open=${Number(data.open)} high=${Number(data.high)} low=${Number(data.low)} ` +
              `close=${Number(data.close)} volume=${Number(data.volume)}`
          );
        }

        if (Number.isFinite(price) && timestamp !== undefined && timestamp !== null && ts !== null) {
          // Pass the FULL live forming candle + data_source so the consumer can
          // update close/high/low (open unchanged), roll a new candle at the
          // timeframe boundary, and guard against source/bucket mismatches.
          onPriceRef.current?.({
            symbol,
            timeframe,
            data_source: dataSource,
            price,
            timestamp: ts,
            open: Number(data.open),
            high: Number(data.high),
            low: Number(data.low),
            close: Number(data.close),
            volume: Number(data.volume),
          });
          setStatus('connected');
          return;
        }
        // No valid price/timestamp yet — stay connecting.
        setStatus('connecting');
      } catch {
        if (!cancelled) setStatus('disconnected');
      }
    };

    // Poll immediately, then on the interval.
    poll();
    timer = setInterval(poll, intervalMs);

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [symbol, timeframe, intervalMs]);

  return { status };
}

export default useLivePrice;
