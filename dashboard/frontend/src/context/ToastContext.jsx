import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FiCheckCircle, FiAlertCircle, FiInfo, FiXCircle } from 'react-icons/fi';

const ToastContext = createContext(null);

let seed = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (type, message, options = {}) => {
      const id = ++seed;
      setToasts((current) => [...current, { id, type, message, ...options }]);
      const duration = options.duration ?? (type === 'error' ? 6000 : 4000);
      if (duration > 0) {
        window.setTimeout(() => dismiss(id), duration);
      }
      return id;
    },
    [dismiss]
  );

  const value = useMemo(
    () => ({
      toast: (message, options = {}) => push('info', message, options),
      success: (message, options = {}) => push('success', message, options),
      error: (message, options = {}) => push('error', message, options),
      warning: (message, options = {}) => push('warning', message, options),
      dismiss,
    }),
    [push, dismiss]
  );

  const icons = {
    success: <FiCheckCircle className="text-buy" size={20} />,
    error: <FiXCircle className="text-sell" size={20} />,
    warning: <FiAlertCircle className="text-warning" size={20} />,
    info: <FiInfo className="text-primary" size={20} />,
  };

  const borders = {
    success: 'border-buy/40',
    error: 'border-sell/40',
    warning: 'border-warning/40',
    info: 'border-primary/40',
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed top-4 right-4 z-[100] flex flex-col gap-3 w-[320px] max-w-[calc(100vw-2rem)] pointer-events-none">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 60, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 60, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 300, damping: 24 }}
              className={`pointer-events-auto flex items-start gap-3 rounded-card bg-surface border ${borders[toast.type]} p-4 shadow-card`}
            >
              <div className="mt-0.5 shrink-0">{icons[toast.type]}</div>
              <p className="flex-1 text-sm text-white leading-snug">{toast.message}</p>
              <button
                onClick={() => dismiss(toast.id)}
                className="text-muted hover:text-white transition-colors shrink-0"
                aria-label="Dismiss notification"
              >
                &times;
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within a ToastProvider');
  return ctx;
}
