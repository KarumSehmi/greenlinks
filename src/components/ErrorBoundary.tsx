import { Component, type ReactNode } from 'react';
import { todayKey } from '../lib/data.ts';
import { clearDay } from '../lib/storage.ts';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash">
        <h1>Something went wrong</h1>
        <p className="muted">Sorry about that. Reloading usually fixes it, and your progress is saved.</p>
        <button type="button" className="btn primary big" onClick={() => location.reload()}>
          Reload GreenLinks
        </button>
        <button
          type="button"
          className="btn ghost"
          onClick={() => {
            clearDay(todayKey());
            location.reload();
          }}
        >
          Still broken? Reset today’s game
        </button>
      </div>
    );
  }
}
