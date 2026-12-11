import React, { Suspense, lazy, useEffect } from 'react';
import { HomePage } from './components/home/HomePage';
import { SiteShell } from './components/layout/SiteShell';
import { AboutPage } from './components/pages/AboutPage';
import { EventsPage } from './components/pages/EventsPage';
import { GalleryPage } from './components/pages/GalleryPage';
import { GuestbookPage } from './components/pages/GuestbookPage';
import { ArticleDetailPage, NewsArchivePage } from './components/pages/NewsArchivePage';
import { StructurePage } from './components/pages/StructurePage';
import { StudentsPage } from './components/pages/StudentsPage';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { PillButton } from './components/ui/ReferencePrimitives';
import { resolveRouteMetaAndStatus } from './lib/cmsLogic';
import { RouterProvider, useRouter } from './lib/router';
import { useSiteData } from './lib/useSiteData';

const LazyAdminCmsApp = lazy(() =>
  import('./components/admin/AdminCmsApp').then((m) => ({ default: m.AdminCmsApp })),
);

function updatePageHead(opts: {
  title: string;
  description: string;
  canonical: string;
  ogImage?: string;
}) {
  document.title = opts.title;
  const descEl = document.querySelector('meta[name="description"]');
  if (descEl) descEl.setAttribute('content', opts.description);
  const ogTitleEl = document.querySelector('meta[property="og:title"]');
  if (ogTitleEl) ogTitleEl.setAttribute('content', opts.title);
  const ogDescEl = document.querySelector('meta[property="og:description"]');
  if (ogDescEl) ogDescEl.setAttribute('content', opts.description);
  const canonEl = document.querySelector('link[rel="canonical"]');
  if (canonEl) canonEl.setAttribute('href', opts.canonical);
  if (opts.ogImage) {
    const ogImgEl = document.querySelector('meta[property="og:image"]');
    if (ogImgEl) ogImgEl.setAttribute('content', opts.ogImage);
    const twImgEl = document.querySelector('meta[name="twitter:image"]');
    if (twImgEl) twImgEl.setAttribute('content', opts.ogImage);
  }
}

function PageLoadingSkeleton({ pathname }: { pathname: string }) {
  const isGallery = pathname.startsWith('/galeri');
  const isNews = pathname.startsWith('/berita');

  return (
    <div className="min-h-screen bg-white">
      <div className="h-20 border-b border-slate-100 bg-white px-6 lg:px-12 flex items-center justify-between max-w-[1280px] mx-auto">
        <div className="w-36 h-10 rounded-xl bg-slate-200 ixh-skeleton-pulse" />
        <div className="hidden md:flex gap-3">
          <div className="w-20 h-6 rounded-lg bg-slate-200 ixh-skeleton-pulse" />
          <div className="w-20 h-6 rounded-lg bg-slate-200 ixh-skeleton-pulse" />
          <div className="w-20 h-6 rounded-lg bg-slate-200 ixh-skeleton-pulse" />
        </div>
      </div>
      <div className="h-[320px] sm:h-[420px] bg-[#17365D] p-8 flex items-center">
        <div className="max-w-[1280px] w-full mx-auto space-y-4">
          <div className="w-40 h-5 rounded-lg bg-white/15 ixh-skeleton-pulse" />
          <div className="w-3/4 max-w-xl h-14 rounded-2xl bg-white/15 ixh-skeleton-pulse" />
          <div className="w-2/3 max-w-md h-8 rounded-xl bg-white/15 ixh-skeleton-pulse" />
        </div>
      </div>
      <div className="max-w-[1280px] mx-auto px-6 lg:px-12 py-12">
        {isGallery ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-6">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="aspect-[4/3] rounded-3xl bg-slate-200 ixh-skeleton-pulse" />
            ))}
          </div>
        ) : isNews ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-72 rounded-[28px] bg-slate-100 p-5 space-y-4 ixh-skeleton-pulse">
                <div className="h-36 rounded-2xl bg-slate-200" />
                <div className="h-5 w-3/4 rounded bg-slate-200" />
                <div className="h-4 w-1/2 rounded bg-slate-200" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-44 rounded-[28px] bg-slate-100 ixh-skeleton-pulse" />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AppRouterView() {
  const { pathname } = useRouter();
  const { data, loading, error, refresh } = useSiteData();

  useEffect(() => {
    if (!data) return;
    const meta = resolveRouteMetaAndStatus(pathname, data);
    updatePageHead({
      title: meta.title,
      description: meta.description,
      canonical: meta.canonical,
      ogImage: meta.ogImage,
    });
  }, [pathname, data]);

  if (pathname === '/admin') {
    return (
      <Suspense fallback={<PageLoadingSkeleton pathname={pathname} />}>
        <LazyAdminCmsApp onPublicDataChanged={refresh} />
      </Suspense>
    );
  }

  if (loading && !data) {
    return <PageLoadingSkeleton pathname={pathname} />;
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#EAF1F8] flex items-center justify-center p-6">
        <div className="max-w-md rounded-[28px] bg-white p-8 text-center ixh-shadow-card">
          <h1 className="text-xl font-extrabold text-[#17365D]">Gagal Memuat Situs</h1>
          <p className="mt-2 text-sm text-[#334155]">
            {error || 'Data situs belum dapat dimuat.'}
          </p>
          <div className="mt-6">
            <PillButton onClick={() => void refresh()} variant="amber">
              Coba Lagi
            </PillButton>
          </div>
        </div>
      </div>
    );
  }

  let content: React.ReactNode;
  if (pathname === '/') {
    content = <HomePage data={data} onRefresh={refresh} />;
  } else if (pathname === '/tentang-kami') {
    content = <AboutPage data={data} />;
  } else if (pathname === '/anggota') {
    content = <StudentsPage data={data} />;
  } else if (pathname === '/struktur') {
    content = <StructurePage data={data} />;
  } else if (pathname === '/galeri') {
    content = <GalleryPage data={data} />;
  } else if (pathname === '/berita') {
    content = <NewsArchivePage data={data} />;
  } else if (pathname.startsWith('/berita/')) {
    const slug = pathname.slice('/berita/'.length);
    content = <ArticleDetailPage data={data} slug={slug} />;
  } else if (pathname === '/agenda') {
    content = <EventsPage data={data} />;
  } else if (pathname === '/buku-tamu') {
    content = <GuestbookPage data={data} onRefresh={refresh} />;
  } else {
    content = (
      <section className="py-24 bg-[#EAF1F8]">
        <div className="max-w-xl mx-auto px-6 text-center">
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-[#9A5500]">
            404: HALAMAN TIDAK DITEMUKAN
          </p>
          <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold text-[#17365D]">
            Halaman Tidak Tersedia
          </h1>
          <p className="mt-3 text-sm sm:text-base text-[#334155]">
            Tautan yang Anda tuju tidak ditemukan pada situs resmi kelas IX-H SMPN 1 Bojongsari.
          </p>
          <div className="mt-8">
            <PillButton href="/" variant="navy">
              Kembali ke Beranda
            </PillButton>
          </div>
        </div>
      </section>
    );
  }

  return <SiteShell data={data}>{content}</SiteShell>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <RouterProvider>
        <AppRouterView />
      </RouterProvider>
    </ErrorBoundary>
  );
}
