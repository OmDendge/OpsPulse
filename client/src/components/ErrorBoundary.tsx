import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

interface Props { children: ReactNode; /** Changing this value (e.g. the route) clears a previous error. */ resetKey?: string }
interface State { error: Error | null }

/** Catches render-time crashes so one broken page never leaves the whole app blank. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State { return { error }; }

  componentDidCatch(error: Error, info: ErrorInfo) { console.error('[ui] render error', error, info.componentStack); }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="fatal" role="alert">
        <div className="card marked">
          <AlertTriangle size={30} strokeWidth={1.5} style={{ color: 'var(--bad)' }} />
          <h2 style={{ margin: '10px 0 6px' }}>This page hit an unexpected error</h2>
          <p className="muted">Nothing was lost. Try again, or reload the page. If it keeps happening, report the details below.</p>
          {import.meta.env.DEV && <pre>{this.state.error.message}</pre>}
          <div className="actions" style={{ marginTop: 16 }}>
            <button className="btn primary" onClick={() => this.setState({ error: null })}>Try again</button>
            <button className="btn" onClick={() => window.location.reload()}>Reload page</button>
          </div>
        </div>
      </div>
    );
  }
}
