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

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || '应用运行时遇到意外错误',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-[100dvh] w-full bg-[#0D0A09] text-[#F0EAE1] flex items-center justify-center p-4">
          <div className="max-w-md w-full p-5 rounded-[4px] chamber-panel space-y-4 text-center">
            <div className="text-[11px] font-mono-tabular tracking-[0.18em] text-[#C67B5C] uppercase">
              SYSTEM RECOVERY
            </div>
            <h1 className="text-lg font-display font-bold text-[#F0EAE1]">
              页面渲染遇到异常
            </h1>
            <p className="text-xs text-[#A8998F] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="chamber-btn px-4 py-2 rounded-[3px] bg-[#9E3E30] hover:bg-[#B24737] border border-[#C86A59] text-[#FAF5EE] text-xs font-bold cursor-pointer"
            >
              重新加载页面
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
