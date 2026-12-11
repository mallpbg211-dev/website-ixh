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

  componentDidCatch(error: unknown): void {
    console.error('Terjadi kesalahan render pada antarmuka IX-H:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#EAF1F8] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-[28px] bg-white p-8 text-center ixh-shadow-card border border-[#17365D]/12">
            <p className="font-mono text-xs font-bold uppercase tracking-widest text-[#9A5500]">
              GANGGUAN TAMPILAN
            </p>
            <h1 className="mt-2 text-2xl font-extrabold text-[#17365D]">
              Halaman Gagal Ditampilkan
            </h1>
            <p className="mt-3 text-sm text-[#334155] leading-relaxed">
              Maaf, terjadi gangguan saat memuat komponen halaman ini. Silakan muat ulang halaman untuk melanjutkan.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-full bg-[#F5A31A] hover:bg-[#e5940d] text-[#17365D] min-h-[44px] px-6 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Muat Ulang Halaman
              </button>
              <a
                href="/"
                className="rounded-full bg-[#17365D] hover:bg-[#0F2542] text-white min-h-[44px] px-6 text-xs font-bold uppercase tracking-wider inline-flex items-center"
              >
                Beranda
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
