import React from 'react';
import { resetSaveStorage } from '../game/save';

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
      message: error?.message || 'Unexpected runtime error.',
    };
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetSave = () => {
    resetSaveStorage();
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center p-6 bg-[#280f0f] text-[#f4e6c3]">
          <div className="w-full max-w-md bg-[#3a1616] border border-[#aa6b3f] rounded-lg p-6">
            <h1 className="text-xl font-bold text-[#d8b773] mb-2">CHAINBURST encountered an error</h1>
            <p className="text-sm text-[#f4e6c3]/85 mb-4 leading-relaxed">
              Something went wrong while running the game. You can reload immediately, or reset local save data if storage became corrupted.
            </p>
            <div className="text-xs font-mono-num text-[#d8b773] bg-[#280f0f] border border-[#aa6b3f]/70 rounded p-2.5 mb-5 break-words">
              {this.state.message}
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={this.handleReload}
                className="min-h-[44px] flex-1 bg-[#d8b773] hover:bg-[#f4e6c3] text-[#280f0f] font-bold text-sm rounded-md px-4 cursor-pointer"
              >
                Reload Game
              </button>
              <button
                type="button"
                onClick={this.handleResetSave}
                className="min-h-[44px] px-4 bg-[#552222] hover:bg-[#692b2b] border border-[#aa6b3f] text-[#f4e6c3] font-semibold text-sm rounded-md cursor-pointer"
              >
                Reset Save &amp; Reload
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
