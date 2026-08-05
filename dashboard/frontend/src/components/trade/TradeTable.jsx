import React, { useMemo, useState } from 'react';
import { FiSearch, FiChevronUp, FiChevronDown, FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { AnimatePresence, motion } from 'framer-motion';
import { formatPrice, formatCurrency, formatDateTime, formatNumber } from '../../utils/formatters';
import { getMarketMeta } from '../../utils/marketMeta';
import EmptyState from '../ui/EmptyState';
import Skeleton from '../ui/Skeleton';

const SORTS = [
  { key: 'id', label: 'Newest', dir: 'desc' },
  { key: 'pnl', label: 'P&L', dir: 'desc' },
  { key: 'symbol', label: 'Symbol', dir: 'asc' },
  { key: 'opened_at', label: 'Date', dir: 'desc' },
];

function DirectionBadge({ direction }) {
  const d = (direction || '').toLowerCase();
  const isLong = d === 'long' || d === 'buy';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
        isLong ? 'bg-buy/15 text-buy' : 'bg-sell/15 text-sell'
      }`}
    >
      {isLong ? 'Long' : 'Short'}
    </span>
  );
}

function StatusBadge({ status }) {
  const s = (status || '').toLowerCase();
  const isClosed = s === 'closed';
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
        isClosed ? 'bg-buy/15 text-buy' : 'bg-warning/15 text-warning'
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${isClosed ? 'bg-buy' : 'bg-warning'}`} />
      {isClosed ? 'Closed' : 'Open'}
    </span>
  );
}

export default function TradeTable({
  trades = [],
  loading = false,
  pageSize = 8,
  showSearch = true,
  compact = false,
}) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('id');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    let items = trades;
    if (search.trim()) {
      const q = search.toLowerCase();
      items = items.filter(
        (t) =>
          (t.symbol || '').toLowerCase().includes(q) ||
          (t.direction || '').toLowerCase().includes(q) ||
          (t.status || '').toLowerCase().includes(q)
      );
    }
    const sorted = [...items].sort((a, b) => {
      const av = a[sortKey] ?? '';
      const bv = b[sortKey] ?? '';
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
    return sorted;
  }, [trades, search, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paged = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const toggleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'symbol' || key === 'opened_at' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const SortIcon = ({ col }) => {
    if (sortKey !== col) return <FiChevronUp size={13} className="opacity-30" />;
    return sortDir === 'asc' ? <FiChevronUp size={13} /> : <FiChevronDown size={13} />;
  };

  const Th = ({ col, children }) => (
    <th>
      <button
        onClick={() => toggleSort(col)}
        className="inline-flex items-center gap-1 hover:text-white transition-colors uppercase"
      >
        {children}
        <SortIcon col={col} />
      </button>
    </th>
  );

  return (
    <div>
      {/* Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
        {showSearch ? (
          <div className="relative w-full sm:max-w-xs">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" size={16} />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search symbol, side, status…"
              className="input !pl-9"
            />
          </div>
        ) : <div />}

        <div className="flex items-center gap-2">
          <span className="text-xs text-muted">
            {filtered.length} {filtered.length === 1 ? 'trade' : 'trades'}
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-border">
        <table className="table-base">
          <thead>
            <tr>
              <Th col="symbol">Symbol</Th>
              <th>Side</th>
              <Th col="entry_price">Entry</Th>
              <Th col="exit_price">Exit</Th>
              <Th col="pnl">P&L</Th>
              <th>Status</th>
              <Th col="opened_at">Opened</Th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}>
                  {Array.from({ length: 7 }).map((_, c) => (
                    <td key={c}><Skeleton className="h-4 w-full" /></td>
                  ))}
                </tr>
              ))
            ) : paged.length === 0 ? (
              <tr>
                <td colSpan={7}>
                  <EmptyState
                    message={search ? 'No trades match your search.' : 'No trades recorded yet. Paper trading will populate this table.'}
                  />
                </td>
              </tr>
            ) : (
              <AnimatePresence initial={false}>
                {paged.map((trade, i) => {
                  const meta = getMarketMeta(trade.symbol);
                  const pnl = Number(trade.pnl);
                  return (
                    <motion.tr
                      key={trade.id ?? i}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                    >
                      <td className="font-medium">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="flex items-center justify-center w-6 h-6 rounded-md text-[10px] font-bold"
                            style={{ backgroundColor: `${meta.color}22`, color: meta.color }}
                          >
                            {meta.icon}
                          </span>
                          {trade.symbol}
                        </span>
                      </td>
                      <td><DirectionBadge direction={trade.direction} /></td>
                      <td>{formatPrice(trade.entry_price)}</td>
                      <td>{trade.exit_price != null ? formatPrice(trade.exit_price) : '-'}</td>
                      <td
                        className={`font-semibold ${
                          pnl > 0 ? 'text-buy' : pnl < 0 ? 'text-sell' : 'text-muted'
                        }`}
                      >
                        {trade.pnl != null ? formatCurrency(pnl) : '-'}
                      </td>
                      <td><StatusBadge status={trade.status} /></td>
                      <td className="text-muted">{formatDateTime(trade.opened_at)}</td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm text-muted hover:text-white hover:bg-surface2 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <FiChevronLeft size={16} /> Prev
          </button>
          <span className="text-sm text-muted">
            Page {currentPage} of {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
            className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm text-muted hover:text-white hover:bg-surface2 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Next <FiChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
