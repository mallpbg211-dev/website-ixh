import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Images, ZoomIn } from 'lucide-react';
import { formatIndonesianDate } from '../../lib/cmsLogic';
import { useRouter } from '../../lib/router';
import type { PublicSitePayload } from '../../lib/types';
import { GalleryLightbox } from '../media/GalleryLightbox';
import { GalleryMarquee } from '../media/GalleryMarquee';
import { InnerPageBanner, PillButton } from '../ui/ReferencePrimitives';

function getPageFromSearch(search: string): number {
  const raw = new URLSearchParams(search).get('hal');
  const num = raw ? Number.parseInt(raw, 10) : 1;
  return Number.isFinite(num) && num >= 1 ? num : 1;
}

export function GalleryPage({ data }: { data: PublicSitePayload }) {
  const { settings, gallery } = data;
  const { search, navigate } = useRouter();
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [lightboxSource, setLightboxSource] = useState<'marquee' | 'grid'>('grid');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 1024,
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const categories = useMemo(() => {
    const set = new Set(gallery.map((g) => g.category).filter(Boolean));
    return ['Semua', ...Array.from(set)];
  }, [gallery]);

  const filtered = useMemo(() => {
    if (selectedCategory === 'Semua') return gallery;
    return gallery.filter((g) => g.category === selectedCategory);
  }, [gallery, selectedCategory]);

  // 2 baris: 2x2 (4) agar foto tampil besar dan leluasa
  const perPage = isDesktop ? 4 : 4;
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const rawPage = getPageFromSearch(search);
  const currentPage = Math.min(rawPage, totalPages);

  const pagedItems = useMemo(() => {
    const start = (currentPage - 1) * perPage;
    return filtered.slice(start, start + perPage);
  }, [filtered, currentPage, perPage]);

  const setPage = (nextPage: number) => {
    const bounded = Math.max(1, Math.min(totalPages, nextPage));
    const params = new URLSearchParams(search);
    if (bounded <= 1) params.delete('hal');
    else params.set('hal', String(bounded));
    const qs = params.toString();
    navigate(qs ? `/galeri?${qs}` : '/galeri', { preserveScroll: true });
  };

  const handleSelectCategory = (cat: string) => {
    setSelectedCategory(cat);
    const params = new URLSearchParams(search);
    if (params.has('hal')) {
      params.delete('hal');
      const qs = params.toString();
      navigate(qs ? `/galeri?${qs}` : '/galeri', { preserveScroll: true });
    }
  };

  const activeLightboxItems = lightboxSource === 'marquee' ? gallery : filtered;

  return (
    <>
      <InnerPageBanner
        title="Galeri Foto IX-H"
        subtitle="Dokumentasi kegiatan belajar, acara sekolah, dan momen kebersamaan kelas IX-H."
        breadcrumbs={[{ label: 'Galeri' }]}
        backgroundImage={settings.pageBanners?.gallery || settings.heroSlides[0]?.imageUrl}
      />

      <section className="py-16 lg:py-20 ixh-night">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12 space-y-16">
          {gallery.length === 0 ? (
            <div className="max-w-2xl mx-auto ixh-night-card p-10 text-center">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center mb-5">
                <Images size={28} aria-hidden="true" />
              </div>
              <h2 className="text-2xl font-extrabold text-white">
                Galeri Foto Kelas Belum Diisi
              </h2>
              <p className="mt-3 text-sm sm:text-base text-white/80 leading-relaxed">
                Foto kegiatan kelas akan ditampilkan di sini segera setelah ditambahkan melalui Panel Admin CMS.
              </p>
              <div className="mt-7">
                <PillButton href="/" variant="amber">
                  Kembali ke Beranda
                </PillButton>
              </div>
            </div>
          ) : (
            <>
              {/* Marquee Vertikal hanya tampil bila terdapat >= 6 foto unik agar tidak menduplikasi arsip */}
              {gallery.length >= 6 && (
                <div>
                  <div className="mb-8">
                    <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#F5A31A] mb-2">
                      Sorotan momen
                    </p>
                    <h2 className="ixh-night-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                      Kilas Dokumentasi <span className="text-[#F5A31A]">IX-H</span>
                    </h2>
                  </div>

                  <GalleryMarquee
                    items={gallery}
                    onSelect={(originalIdx) => {
                      setLightboxSource('marquee');
                      setLightboxIdx(originalIdx);
                    }}
                  />
                </div>
              )}

              {/* Grid 2 baris berhalaman + filter kategori */}
              <div>
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
                  <div>
                    <h2 className="ixh-night-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                      Arsip <span className="text-[#F5A31A]">Foto Kelas</span>
                    </h2>
                    <p className="mt-2.5 text-xs tabular-nums text-white/75">
                      Menampilkan {pagedItems.length} dari {filtered.length} foto
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => handleSelectCategory(cat)}
                        aria-pressed={selectedCategory === cat}
                        className={`px-4 min-h-[44px] rounded-xl text-xs font-semibold tracking-[0.02em] transition-colors cursor-pointer ${
                          selectedCategory === cat
                            ? 'bg-[#F5A31A] text-[#17365D]'
                            : 'bg-white/8 text-white border border-white/12 hover:bg-white/16'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 lg:gap-8">
                  {pagedItems.map((item, localIdx) => {
                    const filteredIndex = (currentPage - 1) * perPage + localIdx;
                    const hasFooter = Boolean(item.title || item.caption || item.dateTaken);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setLightboxSource('grid');
                          setLightboxIdx(filteredIndex);
                        }}
                        aria-label={`Lihat foto: ${item.title || item.imageAlt || 'Dokumentasi IX-H'}`}
                        className="group rounded-[24px] bg-white/[0.06] border border-white/10 overflow-hidden text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F5A31A] transition-colors hover:border-white/25"
                      >
                        <div className="relative aspect-[4/3] overflow-hidden">
                          <img
                            src={item.thumbUrl || item.imageUrl}
                            alt={item.imageAlt}
                            width={1200}
                            height={900}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          {item.category && (
                            <span className="hidden sm:inline-block absolute top-4 right-4 rounded-full bg-[#0F2542]/90 border border-white/15 text-white px-3.5 py-1 text-xs font-semibold tracking-[0.02em]">
                              {item.category}
                            </span>
                          )}
                          <div className="absolute inset-0 bg-[#0F2542]/0 group-hover:bg-[#0F2542]/45 transition-colors flex items-center justify-center">
                            <span className="w-12 h-12 rounded-full bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                              <ZoomIn size={20} aria-hidden="true" />
                            </span>
                          </div>
                        </div>
                        {hasFooter && (
                          <div className="p-5 sm:p-6">
                            {item.title && (
                              <h3 className="text-base sm:text-lg font-extrabold text-white truncate">
                                {item.title}
                              </h3>
                            )}
                            {item.caption && (
                              <p className={`${item.title ? 'mt-1.5' : ''} text-sm text-white/80 line-clamp-2`}>
                                {item.caption}
                              </p>
                            )}
                            {item.dateTaken && (
                              <p className="mt-2 text-xs tabular-nums text-[#F5A31A]">
                                {formatIndonesianDate(item.dateTaken)}
                              </p>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {totalPages > 1 && (
                  <nav
                    aria-label="Navigasi halaman galeri"
                    className="mt-10 flex flex-wrap items-center justify-center gap-2"
                  >
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setPage(currentPage - 1)}
                      className="min-h-[44px] min-w-[44px] px-4 rounded-xl border border-white/15 bg-white/8 text-xs font-semibold text-white hover:bg-white/16 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ChevronLeft size={15} aria-hidden="true" />
                      <span>Sebelumnya</span>
                    </button>

                    {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => {
                      const active = pageNum === currentPage;
                      return (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setPage(pageNum)}
                          aria-current={active ? 'page' : undefined}
                          className={`min-h-[44px] min-w-[44px] px-3.5 rounded-xl text-xs font-mono font-bold tabular-nums transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#F5A31A] text-[#17365D]'
                              : 'border border-white/15 bg-white/8 text-white hover:bg-white/16'
                          }`}
                        >
                          {pageNum}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => setPage(currentPage + 1)}
                      className="min-h-[44px] min-w-[44px] px-4 rounded-xl border border-white/15 bg-white/8 text-xs font-semibold text-white hover:bg-white/16 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Berikutnya</span>
                      <ChevronRight size={15} aria-hidden="true" />
                    </button>
                  </nav>
                )}
              </div>
            </>
          )}
        </div>
      </section>

      <GalleryLightbox
        items={activeLightboxItems}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={setLightboxIdx}
      />
    </>
  );
}
