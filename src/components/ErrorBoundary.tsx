import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Terjadi kesalahan runtime yang tidak terduga.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary menangkap kesalahan:', error, info.componentStack);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  handleResetState = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="glass-panel rounded-3xl max-w-lg w-full p-8 text-center">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mb-5">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 mb-2">
              Terjadi Gangguan Tampilan Aplikasi
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed mb-5">
              Sistem mendeteksi kendala saat merender halaman. Data Anda tetap aman.
              Silakan muat ulang aplikasi untuk melanjutkan.
            </p>
            {this.state.errorMessage && (
              <div className="mb-6 rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 text-left">
                <p className="text-xs font-medium text-slate-500 mb-1">Detail Teknis</p>
                <p className="text-xs font-mono-tabular text-rose-700 break-words">
                  {this.state.errorMessage}
                </p>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={this.handleResetState}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                Coba Lanjutkan
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Muat Ulang Aplikasi
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
