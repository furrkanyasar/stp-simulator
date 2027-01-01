import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error',
    };
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="h-screen w-screen bg-[#0b0f19] text-slate-100 flex items-center justify-center p-6 font-mono"
        >
          <div className="max-w-md w-full bg-[#111827] border border-rose-700 rounded-xl p-5 space-y-3 shadow-2xl">
            <h1 className="text-sm font-bold text-rose-400">
              STP Simulator — Runtime Recovery
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              An unexpected error interrupted the simulator view. Reload to recover safely.
            </p>
            <p className="text-[11px] text-rose-300 bg-[#0b0f19] border border-[#1f293d] rounded p-2 break-words select-text">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-4 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded text-xs font-bold"
            >
              Reload Simulator
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
