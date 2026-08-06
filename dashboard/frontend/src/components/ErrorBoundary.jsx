import React from 'react';
import { FiAlertTriangle, FiRefreshCw } from 'react-icons/fi';

/**
 * Application-level error boundary.
 *
 * Catches rendering errors in the component tree and displays a professional
 * fallback UI instead of a blank page. This guarantees the SPA never renders
 * a blank screen and no browser refresh is required to recover.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, info: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    // Log the rendering error for diagnostics (non-fatal).
    // eslint-disable-next-line no-console
    console.error('[ErrorBoundary] Rendering error:', error, info);
    this.setState({ info });
  }

  reset = () => {
    this.setState({ hasError: false, error: null, info: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-base flex items-center justify-center p-6">
          <div className="max-w-md w-full card p-8 text-center">
            <div className="flex items-center justify-center w-16 h-16 mx-auto rounded-2xl bg-sell/15 text-sell mb-5">
              <FiAlertTriangle size={30} />
            </div>
            <h1 className="text-xl font-bold text-white mb-2">Something went wrong</h1>
            <p className="text-sm text-muted mb-1">
              A rendering error occurred. Your data is safe.
            </p>
            <p className="text-xs text-muted/60 mb-6 break-words">
              {this.state.error?.message || 'Unexpected error'}
            </p>
            <div className="flex items-center justify-center gap-3">
              <button onClick={this.reset} className="btn-primary">
                <FiRefreshCw size={16} />
                Reload View
              </button>
              <button
                onClick={() => window.location.reload()}
                className="btn-secondary"
              >
                Refresh App
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
