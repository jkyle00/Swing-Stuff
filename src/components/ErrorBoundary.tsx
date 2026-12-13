import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const rawMessage = error instanceof Error ? error.message : String(error);
    return {
      hasError: true,
      message: rawMessage,
    };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('Application error caught by ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0A08] text-[#F5EEDB] flex items-center justify-center p-6">
          <div className="max-w-lg w-full deco-frame deco-sunburst-panel p-8 space-y-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F3DE9D]">
              Swing Haven
            </p>
            <h1 className="font-display text-3xl font-semibold deco-gold-text">
              Something went wrong
            </h1>
            <p className="text-sm text-[#C8BCA2] leading-relaxed">
              We ran into an unexpected error loading this section. Please refresh or return to the
              home page.
            </p>
            <div className="pt-2 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.assign('/')}
                className="px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 cursor-pointer"
              >
                Return Home
              </button>
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] bg-[#0B0A08] text-[#F3DE9D] border border-[#D4AF37]/60 cursor-pointer"
              >
                Try Again
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
