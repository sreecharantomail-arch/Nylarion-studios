import React from 'react';
import { Link } from 'react-router-dom';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  public state: State = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected rendering issue occurred.' };
  }

  public render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-6 py-16">
        <div className="ny-panel-gold max-w-lg w-full rounded-2xl p-8 text-center">
          <p className="font-sub text-xs tracking-[0.3em] text-gold uppercase mb-3">
            Realm Recovery
          </p>
          <h2 className="font-display text-2xl font-bold text-white mb-3">
            A Visual Layer Interrupted
          </h2>
          <p className="text-sm text-slate-300 mb-6">{this.state.message}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-5 py-2.5 rounded-lg bg-cyan-electric text-obsidian font-sub font-bold tracking-wider uppercase text-sm hover:bg-cyan-mist transition"
            >
              Reload View
            </button>
            <Link
              to="/"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-5 py-2.5 rounded-lg border border-gold/40 text-gold font-sub font-semibold tracking-wider uppercase text-sm hover:bg-gold/10 transition"
            >
              Return Home
            </Link>
          </div>
        </div>
      </div>
    );
  }
}

