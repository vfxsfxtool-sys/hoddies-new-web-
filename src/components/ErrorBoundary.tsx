import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    void error;
  }

  private handleReset = () => {
    try {
      localStorage.removeItem('zorvique_bag_v1');
    } catch {
      // Ignore storage cleanup errors
    }
    this.setState({ hasError: false });
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F7F5] text-[#111111] flex items-center justify-center px-6 py-12">
          <div className="max-w-md w-full bg-[#FFFFFF] border border-[#E5E5DF] rounded-3xl p-8 text-center space-y-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#6E6E68]">
              ZORVIQUE
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight">
              Something interrupted initialization
            </h1>
            <p className="text-[13px] text-[#52524E] leading-relaxed">
              Reset the storefront session to restore your fresh catalog and settings.
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="px-6 py-2.5 text-[13px] font-semibold bg-[#111111] text-[#F7F7F5] rounded-full hover:bg-[#2A2A27] transition-colors"
            >
              Reload ZORVIQUE
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
