import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw, Home, Trash2 } from 'lucide-react';
import { CapybaraMascot } from './CapybaraMascot';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[CodePath ErrorBoundary caught an error]:', error, errorInfo);
    this.setState({ error, errorInfo });
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetSession = () => {
    try {
      localStorage.removeItem('codepath_token');
      sessionStorage.clear();
    } catch {
      // Ignore storage errors
    }
    window.location.href = window.location.pathname;
  };

  private handleGoHome = () => {
    window.location.href = '/';
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F1E5] dark:bg-[#111827] text-[#263B35] dark:text-[#F5EBDD] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-[#D8B995]/60 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl text-center space-y-6">
            <div className="flex justify-center">
              <CapybaraMascot
                mood="confused"
                size="lg"
                speechBubble="Oops, sepertinya ada kendala teknis!"
                bubblePosition="top"
              />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#263B35] dark:text-white tracking-tight">
                Terjadi Kendala Tampilan
              </h2>
              <p className="text-xs sm:text-sm text-[#605043] dark:text-slate-400 leading-relaxed">
                Aplikasi mengalami kendala tak terduga saat memuat komponen ini. Kami menyediakan opsi pemulihan di bawah ini agar kamu dapat segera melanjutkan belajar dengan nyaman.
              </p>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full py-2.5 px-4 rounded-xl bg-[#263B35] hover:bg-[#1A2824] text-[#F7F1E5] dark:bg-[#20B8A6] dark:hover:bg-[#14B8A6] dark:text-[#111827] font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 shadow-sm"
              >
                <RotateCcw className="w-4 h-4" />
                Muat Ulang Halaman
              </button>

              <button
                type="button"
                onClick={this.handleResetSession}
                className="w-full py-2.5 px-4 rounded-xl bg-[#F7F1E5] dark:bg-slate-800 hover:bg-[#D8B995]/20 text-[#263B35] dark:text-slate-200 font-semibold text-xs sm:text-sm transition flex items-center justify-center gap-2 border border-[#D8B995]/60 dark:border-slate-700"
              >
                <Trash2 className="w-4 h-4 text-amber-500" />
                Bersihkan Sesi & Muat Ulang
              </button>

              <button
                type="button"
                onClick={this.handleGoHome}
                className="w-full py-2 px-4 rounded-xl text-[#8B654A] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-white font-medium text-xs transition flex items-center justify-center gap-1.5"
              >
                <Home className="w-3.5 h-3.5" />
                Kembali ke Beranda
              </button>
            </div>

            {this.state.error && (
              <details className="text-left pt-2 border-t border-slate-800/80">
                <summary className="text-[11px] font-mono text-slate-500 hover:text-slate-400 cursor-pointer select-none">
                  Lihat rincian teknis error
                </summary>
                <div className="mt-2 p-3 bg-slate-950 rounded-xl text-[10px] font-mono text-rose-300/90 overflow-x-auto max-h-32 border border-slate-900">
                  <div className="font-bold">{this.state.error.toString()}</div>
                  {this.state.errorInfo?.componentStack && (
                    <div className="mt-1 text-slate-500 whitespace-pre">
                      {this.state.errorInfo.componentStack}
                    </div>
                  )}
                </div>
              </details>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
