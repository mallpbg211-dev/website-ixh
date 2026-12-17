import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Film, Images, Play, Video, ZoomIn } from 'lucide-react';
import {
  filterGalleryItems,
  formatIndonesianDate,
  getCanonicalPublicUrl,
  getGalleryMediaType,
  getGalleryThumbnailUrl,
  VIDEO_CATEGORY_LABELS,
  type GalleryTypeFilter,
} from '../../lib/cmsLogic';
import { useRouter } from '../../lib/router';
import type { PublicSitePayload } from '../../lib/types';
import { GalleryLightbox } from '../media/GalleryLightbox';
import { GalleryMarquee } from '../media/GalleryMarquee';
import { InnerPageBanner, PillButton } from '../ui/ReferencePrimitives';
import { ShareControl } from '../ui/ShareControl';

function getPageFromSearch(search: string): number {
  const raw = new URLSearchParams(search).get('hal');
  const num = raw ? Number.parseInt(raw, 10) : 1;
  return Number.isFinite(num) && num >= 1 ? num : 1;
}

export function GalleryPage({ data }: { data: PublicSitePayload }) {
  const { settings, gallery } = data;
  const { search, navigate } = useRouter();
  const [typeFilter, setTypeFilter] = useState<GalleryTypeFilter>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [lightboxSource, setLightboxSource] = useState<'marquee' | 'grid' | 'all'>('grid');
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

  const photoGallery = useMemo(
    () => gallery.filter((g) => getGalleryMediaType(g) === 'photo'),
    [gallery],
  );
  const videoGallery = useMemo(
    () => gallery.filter((g) => getGalleryMediaType(g) === 'video'),
    [gallery],
  );

  // Dukungan deep-link ?item=<id> dari tombol Bagikan
  const deepLinkedItemId = useMemo(
    () => new URLSearchParams(search).get('item') || '',
    [search],
  );

  useEffect(() => {
    if (!deepLinkedItemId || gallery.length === 0) return;
    const foundIdx = gallery.findIndex((g) => g.id === deepLinkedItemId);
    if (foundIdx >= 0) {
      setLightboxSource('all');
      setLightboxIdx(foundIdx);
    }
  }, [deepLinkedItemId, gallery]);

  const categories = useMemo(() => {
    if (typeFilter === 'video') {
      const videoCats = new Set(
        videoGallery
          .map((g) => (g.videoCategory ? VIDEO_CATEGORY_LABELS[g.videoCategory] : ''))
          .filter(Boolean),
      );
      return ['Semua', ...Array.from(videoCats)];
    }
    const photoCats = new Set(photoGallery.map((g) => g.category).filter(Boolean));
    return ['Semua', ...Array.from(photoCats)];
  }, [typeFilter, photoGallery, videoGallery]);

  const filtered = useMemo(
    () => filterGalleryItems(gallery, typeFilter, selectedCategory),
    [gallery, typeFilter, selectedCategory],
  );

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

  const handleSelectType = (nextType: GalleryTypeFilter) => {
    setTypeFilter(nextType);
    setSelectedCategory('Semua');
    const params = new URLSearchParams(search);
    if (params.has('hal')) {
      params.delete('hal');
      const qs = params.toString();
      navigate(qs ? `/galeri?${qs}` : '/galeri', { preserveScroll: true });
    }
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

  const handleCloseLightbox = () => {
    setLightboxIdx(null);
    if (deepLinkedItemId) {
      const params = new URLSearchParams(search);
      params.delete('item');
      const qs = params.toString();
      navigate(qs ? `/galeri?${qs}` : '/galeri', { preserveScroll: true });
    }
  };

  const activeLightboxItems =
    lightboxSource === 'marquee'
      ? photoGallery
      : lightboxSource === 'all'
        ? gallery
        : filtered;

  return (
    <>
      <InnerPageBanner
        title="Galeri & Dokumentasi IX-H"
        subtitle="Dokumentasi foto, video kegiatan belajar, acara sekolah, dan momen kebersamaan kelas IX-H."
        breadcrumbs={[{ label: 'Galeri' }]}
        backgroundImage={settings.pageBanners?.gallery || settings.heroSlides[0]?.imageUrl}
      />

      <section className="py-8 sm:py-14 lg:py-18 ixh-night">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-12 space-y-8 sm:space-y-14">
          {gallery.length === 0 ? (
            <div className="max-w-2xl mx-auto ixh-night-card p-7 sm:p-10 text-center">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center mb-5">
                <Images size={28} aria-hidden="true" />
              </div>
              <h2 className="text-2xl font-extrabold text-white">
                Galeri Kelas Belum Diisi
              </h2>
              <p className="mt-3 text-sm sm:text-base text-white/80 leading-relaxed">
                Foto dan video kegiatan kelas akan ditampilkan di sini segera setelah ditambahkan melalui Panel Admin CMS.
              </p>
              <div className="mt-7">
                <PillButton href="/" variant="amber">
                  Kembali ke Beranda
                </PillButton>
              </div>
            </div>
          ) : (
            <>
              {/* Marquee Vertikal khusus foto (>= 6 foto unik) */}
              {photoGallery.length >= 6 && (
                <div>
                  <div className="mb-5 sm:mb-8">
                    <p className="text-xs font-bold uppercase tracking-[0.08em] text-[#F5A31A] mb-1.5 sm:mb-2">
                      Sorotan momen
                    </p>
                    <h2 className="ixh-night-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                      Kilas Foto <span className="text-[#F5A31A]">IX-H</span>
                    </h2>
                  </div>

                  <GalleryMarquee
                    items={photoGallery}
                    onSelect={(originalIdx) => {
                      setLightboxSource('marquee');
                      setLightboxIdx(originalIdx);
                    }}
                  />
                </div>
              )}

              {/* Grid Arsip Foto & Video + Filter Jenis & Kategori */}
              <div>
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-6 mb-5 sm:mb-8">
                  <div>
                    <h2 className="ixh-night-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                      Arsip <span className="text-[#F5A31A]">Dokumentasi Kelas</span>
                    </h2>
                    <p className="mt-2 text-xs tabular-nums text-white/75">
                      Menampilkan {pagedItems.length} dari {filtered.length} dokumentasi ({photoGallery.length} foto, {videoGallery.length} video)
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
                    {/* Filter Jenis Media: Semua | Foto | Video */}
                    <div
                      role="group"
                      aria-label="Filter jenis media galeri"
                      className="inline-flex rounded-xl bg-white/10 p-1 border border-white/12 w-fit"
                    >
                      {(
                        [
                          { id: 'all', label: `Semua (${gallery.length})` },
                          { id: 'photo', label: `Foto (${photoGallery.length})` },
                          { id: 'video', label: `Video (${videoGallery.length})` },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => handleSelectType(tab.id)}
                          aria-pressed={typeFilter === tab.id}
                          className={`px-3 sm:px-3.5 min-h-[38px] sm:min-h-[40px] rounded-lg text-xs font-bold tracking-[0.02em] transition-colors cursor-pointer whitespace-nowrap ${
                            typeFilter === tab.id
                              ? 'bg-[#F5A31A] text-[#17365D]'
                              : 'text-white/90 hover:bg-white/10'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {categories.length > 1 && (
                      <div className="flex items-center gap-2 overflow-x-auto ixh-no-scrollbar sm:flex-wrap pb-0.5">
                        {categories.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => handleSelectCategory(cat)}
                            aria-pressed={selectedCategory === cat}
                            className={`shrink-0 whitespace-nowrap px-3.5 min-h-[38px] sm:min-h-[40px] rounded-xl text-xs font-semibold tracking-[0.02em] transition-colors cursor-pointer ${
                              selectedCategory === cat
                                ? 'bg-white text-[#17365D]'
                                : 'bg-white/8 text-white border border-white/12 hover:bg-white/16'
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {pagedItems.length === 0 ? (
                  <div className="ixh-night-card p-8 sm:p-10 text-center">
                    <p className="text-sm text-white/80">
                      Belum ada dokumentasi untuk filter yang dipilih.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 lg:gap-8">
                    {pagedItems.map((item, localIdx) => {
                      const filteredIndex = (currentPage - 1) * perPage + localIdx;
                      const isVideo = getGalleryMediaType(item) === 'video';
                      const thumb = getGalleryThumbnailUrl(item);
                      const displayDate = item.recordedDate || item.dateTaken;
                      const videoCatLabel = item.videoCategory
                        ? VIDEO_CATEGORY_LABELS[item.videoCategory]
                        : undefined;
                      const shareUrl = getCanonicalPublicUrl(
                        settings.siteOrigin,
                        `/galeri?item=${encodeURIComponent(item.id)}`,
                      );

                      return (
                        <article
                          key={item.id}
                          className="group rounded-[24px] bg-white/[0.06] border border-white/10 overflow-hidden flex flex-col justify-between transition-colors hover:border-white/25"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setLightboxSource('grid');
                              setLightboxIdx(filteredIndex);
                            }}
                            aria-label={`Lihat ${isVideo ? 'video' : 'foto'}: ${item.title || item.imageAlt || 'Dokumentasi IX-H'}`}
                            className="w-full text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F5A31A]"
                          >
                            <div className="relative aspect-[4/3] overflow-hidden bg-[#0F2542]">
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={item.imageAlt || item.title}
                                  width={1200}
                                  height={900}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                              ) : (
                                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/75">
                                  <Film size={34} aria-hidden="true" />
                                  <span className="text-xs font-semibold">
                                    Video Dokumentasi IX-H
                                  </span>
                                </div>
                              )}

                              <div className="absolute top-4 left-4 flex flex-wrap items-center gap-2">
                                {isVideo && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[#F5A31A] text-[#17365D] px-3 py-1 text-xs font-extrabold uppercase tracking-[0.03em]">
                                    <Video size={12} aria-hidden="true" />
                                    <span>{videoCatLabel || 'Video'}</span>
                                  </span>
                                )}
                              </div>

                              {!isVideo && item.category && (
                                <span className="hidden sm:inline-block absolute top-4 right-4 rounded-full bg-[#0F2542]/90 border border-white/15 text-white px-3.5 py-1 text-xs font-semibold tracking-[0.02em]">
                                  {item.category}
                                </span>
                              )}

                              <div className="absolute inset-0 bg-[#0F2542]/10 group-hover:bg-[#0F2542]/45 transition-colors flex items-center justify-center">
                                <span
                                  className={`w-13 h-13 rounded-full bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center shadow-lg transition-opacity ${
                                    isVideo
                                      ? 'opacity-95 group-hover:scale-105'
                                      : 'opacity-0 group-hover:opacity-100'
                                  }`}
                                >
                                  {isVideo ? (
                                    <Play size={22} className="ml-0.5" aria-hidden="true" />
                                  ) : (
                                    <ZoomIn size={20} aria-hidden="true" />
                                  )}
                                </span>
                              </div>
                            </div>

                            {(item.title || item.caption || displayDate) && (
                              <div className="p-5 sm:px-6 sm:pt-5 sm:pb-3">
                                {item.title && (
                                  <h3 className="text-base sm:text-lg font-extrabold text-white truncate">
                                    {item.title}
                                  </h3>
                                )}
                                {item.caption && (
                                  <p
                                    className={`${item.title ? 'mt-1.5' : ''} text-sm text-white/80 line-clamp-2`}
                                  >
                                    {item.caption}
                                  </p>
                                )}
                                {displayDate && (
                                  <p className="mt-2 text-xs tabular-nums text-[#F5A31A]">
                                    {formatIndonesianDate(displayDate)}
                                  </p>
                                )}
                              </div>
                            )}
                          </button>

                          <div className="px-5 sm:px-6 pb-5 pt-2 border-t border-white/10 mt-auto flex items-center justify-between gap-3">
                            <ShareControl
                              title={item.title || 'Dokumentasi IX-H'}
                              url={shareUrl}
                              variant="compact"
                              tone="dark"
                            />
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}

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
        siteOrigin={settings.siteOrigin}
        onClose={handleCloseLightbox}
        onChangeIndex={setLightboxIdx}
      />
    </>
  );
}
