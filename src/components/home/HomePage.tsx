import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  ExternalLink,
  FolderOpen,
  Images,
  Instagram,
  Mail,
  MapPin,
  Music2,
  Newspaper,
  Phone,
  Quote,
  ShieldCheck,
  Target,
  Users,
} from 'lucide-react';
import { formatIndonesianShortDateTimeWib } from '../../lib/articleDoc';
import {
  formatShortBadgeDate,
  formatShowcaseUpdatedMonthYear,
  getDefaultShowcaseAltText,
  getGalleryMediaType,
  getPublishedCategories,
  isSocialShowcaseVisible,
} from '../../lib/cmsLogic';
import {
  computeDaysTogether,
  computeMonumentScrollProgress,
  computeNearestEventCountdown,
  useInView,
  usePageVisibility,
  usePrefersReducedMotion,
} from '../../lib/motion';
import { AppLink } from '../../lib/router';
import type { PublicSitePayload } from '../../lib/types';
import { OptimizedHeroImage, SafeImage } from '../BrandMark';
import { GuestbookFormCard } from '../forms/GuestbookFormCard';
import { GalleryLightbox } from '../media/GalleryLightbox';
import { GalleryMarquee } from '../media/GalleryMarquee';
import { MottoSwap } from '../ui/MottoSwap';
import { PersonAvatar } from '../ui/PersonAvatar';
import { CountUpNumber, EyebrowHeading, PillButton } from '../ui/ReferencePrimitives';
import { Reveal } from '../ui/Reveal';
import { SpotlightCard } from '../ui/SpotlightCard';
import { HabitsAnd5SSection } from './HabitsAnd5SSection';

const LazyIxhMonument3D = lazy(() => import('../three/IxhMonument3D'));

function MonumentSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="w-full h-[420px] sm:h-[510px] rounded-[32px] bg-[#0C1E38] border border-[#17365D]/15 ixh-shadow-card flex flex-col justify-end p-5"
    >
      <div className="w-full h-14 rounded-2xl bg-white/10 ixh-skeleton-pulse" />
    </div>
  );
}

interface HomePageProps {
  data: PublicSitePayload;
  onRefresh: () => void;
}

export function HomePage({ data, onRefresh }: HomePageProps) {
  const { settings, stats, articles, events, structure, gallery, guestbook } = data;
  const prefersReduced = usePrefersReducedMotion();
  const pageVisible = usePageVisibility();

  const [heroIndex, setHeroIndex] = useState(0);
  const [heroCtaVisible, setHeroCtaVisible] = useState(true);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [quotesPaused, setQuotesPaused] = useState(false);
  const [monumentReady, setMonumentReady] = useState(false);
  const [scrollExploded, setScrollExploded] = useState<number | undefined>(undefined);
  const [minuteTick, setMinuteTick] = useState(() => Date.now());

  const heroSectionRef = useRef<HTMLElement | null>(null);
  const monumentSectionRef = useRef<HTMLElement | null>(null);
  const eventsSectionRef = useRef<HTMLElement | null>(null);
  const quotesSectionRef = useRef<HTMLElement | null>(null);

  const heroInView = useInView(heroSectionRef, { threshold: 0.05 });
  const monumentInView = useInView(monumentSectionRef, { rootMargin: '120px 0px', threshold: 0.01 });
  const eventsInView = useInView(eventsSectionRef, { threshold: 0.05 });
  const quotesInView = useInView(quotesSectionRef, { threshold: 0.05 });

  useEffect(() => {
    setHeroCtaVisible(true);
  }, [prefersReduced, settings.mottoAnimationEnabled]);

  useEffect(() => {
    const el = monumentSectionRef.current;
    if (!el || monumentReady) return;
    if (typeof IntersectionObserver === 'undefined') {
      setMonumentReady(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setMonumentReady(true);
          observer.disconnect();
        }
      },
      { rootMargin: '300px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [monumentReady]);

  // Scroll-linked exploded untuk Monumen 3D (hanya aktif saat section terlihat dan tanpa reduced motion)
  useEffect(() => {
    if (prefersReduced) {
      setScrollExploded(undefined);
      return;
    }
    if (!monumentInView || !pageVisible) return;

    let rafId = 0;
    const updateExploded = () => {
      rafId = 0;
      const el = monumentSectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setScrollExploded(computeMonumentScrollProgress(rect.top, rect.height, window.innerHeight));
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateExploded);
      }
    };

    updateExploded();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
    };
  }, [monumentInView, pageVisible, prefersReduced]);

  // Pembaruan hitung mundur agenda terdekat tiap 1 menit hanya saat section terlihat
  useEffect(() => {
    if (prefersReduced || !eventsInView || !pageVisible) return;
    setMinuteTick(Date.now());
    const id = window.setInterval(() => setMinuteTick(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, [eventsInView, pageVisible, prefersReduced]);

  // Kutipan buku tamu berganti otomatis tiap 7 detik (berhenti sementara saat hover/fokus)
  useEffect(() => {
    if (
      prefersReduced ||
      guestbook.length <= 3 ||
      !quotesInView ||
      !pageVisible ||
      quotesPaused
    ) {
      return;
    }
    const id = window.setInterval(() => {
      setQuoteIdx((p) => (p + 1) % guestbook.length);
    }, 7000);
    return () => window.clearInterval(id);
  }, [prefersReduced, guestbook.length, quotesInView, pageVisible, quotesPaused]);

  const slides = settings.heroSlides.length > 0 ? settings.heroSlides : [];
  const activeSlide = slides[heroIndex % Math.max(1, slides.length)];

  const latestArticles = useMemo(() => articles.slice(0, 3), [articles]);

  const upcomingEvents = useMemo(() => {
    const now = Date.now();
    return events
      .filter((e) => e.eventStatus === 'scheduled' && new Date(e.startDate).getTime() >= now - 86_400_000)
      .slice(0, 3);
  }, [events]);

  const nearestCountdown = useMemo(
    () => computeNearestEventCountdown(events, new Date(minuteTick)),
    [events, minuteTick],
  );

  const daysTogether = useMemo(
    () => computeDaysTogether(settings.classStartDate),
    [settings.classStartDate],
  );

  const publishedCategories = useMemo(() => getPublishedCategories(articles), [articles]);
  const photoGallery = useMemo(
    () => gallery.filter((g) => getGalleryMediaType(g) === 'photo'),
    [gallery],
  );
  const socialShowcaseItems = useMemo(() => {
    const items: Array<{
      platform: 'instagram' | 'tiktok';
      title: string;
      handle: string;
      ctaLabel: string;
      config: NonNullable<PublicSitePayload['settings']['instagramShowcase']>;
    }> = [];
    if (isSocialShowcaseVisible(settings.instagramShowcase) && settings.instagramShowcase) {
      items.push({
        platform: 'instagram',
        title: 'Instagram Kelas',
        handle: settings.instagramHandle || '@9h_spendaboj',
        ctaLabel: 'Buka Instagram',
        config: settings.instagramShowcase,
      });
    }
    if (isSocialShowcaseVisible(settings.tiktokShowcase) && settings.tiktokShowcase) {
      items.push({
        platform: 'tiktok',
        title: 'TikTok Kelas',
        handle: settings.tiktokHandle || '@9h_spendaboj',
        ctaLabel: 'Ikuti di TikTok',
        config: settings.tiktokShowcase,
      });
    }
    return items;
  }, [
    settings.instagramShowcase,
    settings.tiktokShowcase,
    settings.instagramHandle,
    settings.tiktokHandle,
  ]);

  const statItems = useMemo(() => {
    const items = [
      {
        id: 'students',
        label: 'Siswa Kelas IX-H',
        value: stats.students,
        icon: <Users size={26} aria-hidden="true" />,
      },
      {
        id: 'officers',
        label: 'Wali & Pengurus',
        value: stats.officers,
        icon: <Award size={26} aria-hidden="true" />,
      },
      {
        id: 'gallery',
        label: 'Foto Dokumentasi',
        value: stats.galleryPhotos,
        icon: <Images size={26} aria-hidden="true" />,
      },
      {
        id: 'articles',
        label: 'Berita & Agenda',
        value: stats.articlesAndEvents,
        icon: <Newspaper size={26} aria-hidden="true" />,
      },
    ];
    if (daysTogether !== null) {
      items.push({
        id: 'days-together',
        label: 'Hari Bersama IX-H',
        value: daysTogether,
        icon: <Clock size={26} aria-hidden="true" />,
      });
    }
    return items.filter((item) => item.value > 0);
  }, [stats, daysTogether]);

  const featureCards = [
    {
      num: '01',
      title: 'Anggota',
      desc: 'Kenali seluruh siswa IX-H.',
      href: '/anggota',
      icon: <Users size={24} aria-hidden="true" />,
    },
    {
      num: '02',
      title: 'Struktur Kelas',
      desc: 'Wali kelas dan pengurus kelas.',
      href: '/struktur',
      icon: <Compass size={24} aria-hidden="true" />,
    },
    {
      num: '03',
      title: 'Galeri',
      desc: 'Dokumentasi kegiatan dan kenangan kelas.',
      href: '/galeri',
      icon: <Images size={24} aria-hidden="true" />,
    },
    {
      num: '04',
      title: 'Berita & Acara',
      desc: 'Kabar, agenda, dan pengumuman terbaru.',
      href: '/berita',
      icon: <Newspaper size={24} aria-hidden="true" />,
    },
  ];

  return (
    <>
      {/* Hero */}
      <section
        ref={heroSectionRef}
        className="relative bg-[#17365D] min-h-[430px] sm:min-h-[540px] lg:min-h-[620px] flex items-center pb-16 sm:pb-24 lg:pb-28 pt-8 sm:pt-12 lg:pt-14 overflow-hidden"
      >
        {activeSlide && (
          <OptimizedHeroImage
            src={activeSlide.imageUrl}
            alt={activeSlide.imageAlt}
            loading="eager"
            fetchPriority="high"
            className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 ixh-hero-kenburns ${
              !heroInView || !pageVisible || prefersReduced ? 'is-paused' : ''
            }`}
          />
        )}
        <div className="ixh-hero-overlay absolute inset-0" aria-hidden="true" />

        <div className="relative z-10 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-12">
          <div className="max-w-2xl">
            <span className="inline-block text-xs sm:text-sm font-bold uppercase tracking-[0.08em] text-[#F5A31A] mb-2.5 sm:mb-3.5">
              {settings.heroEyebrow}
            </span>

            <h1 className="text-[clamp(2rem,7.2vw,4.5rem)] font-extrabold text-white leading-[1.08] tracking-tight">
              <MottoSwap
                line1={settings.heroTitleLine1}
                line2={settings.heroTitleLine2}
                variant="dark"
                enabled={settings.mottoAnimationEnabled !== false}
                sessionKey="ixh-hero-motto"
                onIntroDone={() => setHeroCtaVisible(true)}
              />
            </h1>

            <p className="mt-3 sm:mt-4 text-[15px] sm:text-lg text-white/92 leading-relaxed max-w-xl">
              {settings.heroIntro}
            </p>

            <div
              className={`mt-5 sm:mt-8 flex flex-wrap items-center gap-3 sm:gap-4 transition-all duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                heroCtaVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
              }`}
            >
              <PillButton href="/tentang-kami" variant="amber" showArrow>
                Tentang Kami
              </PillButton>
              <PillButton href="/galeri" variant="white">
                Lihat Galeri
              </PillButton>
            </div>
          </div>
        </div>

        {/* Hero slider controls shown only when >1 slide exists */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => setHeroIndex((prev) => (prev - 1 + slides.length) % slides.length)}
              aria-label="Slide hero sebelumnya"
              className="hidden sm:inline-flex absolute left-5 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/20 hover:bg-[#F5A31A] text-white hover:text-[#17365D] items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setHeroIndex((prev) => (prev + 1) % slides.length)}
              aria-label="Slide hero berikutnya"
              className="hidden sm:inline-flex absolute right-5 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/20 hover:bg-[#F5A31A] text-white hover:text-[#17365D] items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          </>
        )}
      </section>

      {/* Feature cards */}
      <section aria-label="Navigasi cepat fitur kelas" className="relative z-20 -mt-9 sm:-mt-16 lg:-mt-24 pb-8 sm:pb-12 bg-white">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-12">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-6">
            {featureCards.map((card, idx) => (
              <Reveal key={card.num} staggerIndex={idx}>
                <SpotlightCard
                  className="h-full ixh-feature-card ixh-card-lift border border-slate-100 bg-white ixh-shadow-card hover:ixh-shadow-card-hover"
                  spotlightColor="rgba(245, 163, 26, 0.16)"
                >
                  <AppLink
                    href={card.href}
                    className="group relative z-10 h-full p-3.5 sm:p-7 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 sm:gap-4">
                        <div className="w-10 h-10 sm:w-14 sm:h-14 rounded-full bg-[#17365D] text-white group-hover:bg-[#F5A31A] group-hover:text-[#17365D] inline-flex items-center justify-center transition-colors shrink-0">
                          {card.icon}
                        </div>
                        <span
                          aria-hidden="true"
                          className="text-2xl sm:text-5xl font-extrabold text-[#17365D]/[0.11] leading-none select-none tabular-nums"
                        >
                          {card.num}
                        </span>
                      </div>
                      <h2 className="mt-2.5 sm:mt-5 text-[15px] sm:text-xl font-extrabold text-[#17365D] group-hover:text-[#245A92] transition-colors">
                        {card.title}
                      </h2>
                      <p className="mt-1 sm:mt-2 text-xs sm:text-sm text-[#334155] leading-snug sm:leading-relaxed">{card.desc}</p>
                    </div>
                  </AppLink>
                </SpotlightCard>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Monumen 3D Interaktif */}
      <section
        id="lambang-3d"
        ref={monumentSectionRef}
        className="scroll-mt-24 py-10 sm:py-14 lg:py-20 bg-[#EAF1F8]"
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-12">
          <div className="max-w-2xl mx-auto text-center mb-6 sm:mb-10">
            <EyebrowHeading
              eyebrow="Eksplorasi 3D interaktif"
              lead="Monumen 3D"
              highlight="Lambang IX-H"
              align="center"
            />
            <p className="mt-3 sm:mt-4 text-sm sm:text-base text-[#334155] leading-relaxed">
              Jelajahi bentuk tiga dimensi dari lambang resmi kelas IX-H, terdiri atas buku pengetahuan, empat bilah keteguhan, bintang kompas, dan {settings.studentCount} bintang siswa yang mengorbit bersama.
            </p>
          </div>

          {monumentReady ? (
            <Suspense fallback={<MonumentSkeleton />}>
              <LazyIxhMonument3D
                studentCount={settings.studentCount}
                academicPeriod={settings.academicPeriod}
                scrollExploded={scrollExploded}
              />
            </Suspense>
          ) : (
            <MonumentSkeleton />
          )}
        </div>
      </section>

      {/* Tentang Kami */}
      <section className="py-10 sm:py-14 lg:py-20 bg-white overflow-hidden">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-12">
          <div className={photoGallery.length >= 3 ? 'grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center' : 'max-w-4xl mx-auto'}>
            {photoGallery.length >= 3 && (
              <div className="lg:col-span-6">
                <div className="grid grid-cols-12 gap-3 sm:gap-4 items-center">
                  <div className="col-span-6 space-y-3 sm:space-y-4">
                    <div className="rounded-3xl sm:rounded-[36px] overflow-hidden ixh-shadow-card aspect-[3/4]">
                      <SafeImage
                        src={photoGallery[0]?.thumbUrl || photoGallery[0]?.largeUrl || photoGallery[0]?.imageUrl}
                        alt={photoGallery[0]?.imageAlt || 'Dokumentasi kegiatan kelas IX-H'}
                        aspectClassName="aspect-[3/4]"
                        fallbackLabel="Foto kelas belum tersedia"
                      />
                    </div>
                    <div className="rounded-2xl sm:rounded-[24px] bg-[#F5A31A] text-[#17365D] p-3.5 sm:p-5 ixh-shadow-card flex items-center gap-3">
                      <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-[#17365D] text-white inline-flex items-center justify-center shrink-0">
                        <Users size={20} aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-base sm:text-xl font-extrabold leading-none tabular-nums">
                          {settings.studentCount} Siswa
                        </p>
                        <p className="text-[11px] sm:text-xs font-bold mt-1 truncate">
                          Periode {settings.academicPeriod}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="col-span-6 space-y-5">
                    <div className="aspect-square rounded-full overflow-hidden ring-[6px] ring-[#F5A31A] ixh-shadow-card">
                      <SafeImage
                        src={photoGallery[1]?.thumbUrl || photoGallery[1]?.largeUrl || photoGallery[1]?.imageUrl}
                        alt={photoGallery[1]?.imageAlt || 'Aktivitas belajar kelas IX-H'}
                        aspectClassName="aspect-square"
                        fallbackLabel="Foto kelas belum tersedia"
                      />
                    </div>
                    <div className="rounded-[32px] overflow-hidden ixh-shadow-card aspect-[4/3]">
                      <SafeImage
                        src={photoGallery[2]?.thumbUrl || photoGallery[2]?.largeUrl || photoGallery[2]?.imageUrl}
                        alt={photoGallery[2]?.imageAlt || 'Kebersamaan siswa kelas IX-H'}
                        aspectClassName="aspect-[4/3]"
                        fallbackLabel="Foto kelas belum tersedia"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className={photoGallery.length >= 3 ? 'lg:col-span-6' : ''}>
              <EyebrowHeading
                eyebrow="Tentang kami"
                lead={`${settings.aboutHeadingLead} ${settings.aboutHeadingHighlight}`.trim()}
              />

              <p className="mt-5 text-base text-[#334155] leading-relaxed">
                {settings.aboutIntro}
              </p>

              <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="flex items-start gap-3.5">
                  <div className="w-12 h-12 rounded-full bg-[#EAF1F8] text-[#245A92] inline-flex items-center justify-center shrink-0">
                    <Target size={22} aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#17365D]">Visi Kelas</h3>
                    <p className="mt-1 text-sm text-[#334155] leading-relaxed">
                      {settings.vision}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5">
                  <div className="w-12 h-12 rounded-full bg-[#EAF1F8] text-[#245A92] inline-flex items-center justify-center shrink-0">
                    <ShieldCheck size={22} aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#17365D]">Misi Utama</h3>
                    <p className="mt-1 text-sm text-[#334155] leading-relaxed">
                      {settings.mission[0]}
                    </p>
                  </div>
                </div>
              </div>

              <blockquote className="mt-7 rounded-2xl bg-[#EAF1F8] px-6 py-5 flex items-start gap-4">
                <Quote size={26} className="text-[#245A92] shrink-0 mt-1" aria-hidden="true" />
                <div>
                  <p className="font-garamond italic text-lg sm:text-xl text-[#17365D] leading-snug">
                    <MottoSwap
                      line1={settings.heroTitleLine1}
                      line2={settings.heroTitleLine2}
                      variant="light"
                      enabled={settings.mottoAnimationEnabled !== false}
                      sessionKey="ixh-about-motto"
                    />
                  </p>
                  <footer className="mt-1 text-xs font-semibold text-[#245A92]">
                    {settings.taglineId} · {settings.schoolName}
                  </footer>
                </div>
              </blockquote>

              <div className="mt-8 flex flex-wrap items-center gap-6">
                <PillButton href="/tentang-kami" variant="amber" showArrow>
                  Kenali Kami
                </PillButton>
                {settings.schoolPhone && (
                  <a
                    href={`tel:${settings.schoolPhone.replace(/[^+\d]/g, '')}`}
                    className="inline-flex items-center gap-3 min-h-[44px] group rounded-xl focus-visible:outline-[#245A92]"
                  >
                    <span className="w-12 h-12 rounded-full bg-[#17365D] text-white group-hover:bg-[#245A92] inline-flex items-center justify-center transition-colors">
                      <Phone size={18} aria-hidden="true" />
                    </span>
                    <span className="flex flex-col">
                      <span className="text-xs font-semibold tracking-[0.02em] text-[#245A92]">
                        Hubungi sekolah
                      </span>
                      <span className="text-sm font-extrabold text-[#17365D] tabular-nums">
                        {settings.schoolPhone}
                      </span>
                    </span>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Statistics */}
      {statItems.length > 0 && (
        <section className="relative py-10 sm:py-14 lg:py-16 bg-[#17365D] overflow-hidden">
          {activeSlide && (
            <OptimizedHeroImage
              src={activeSlide.imageUrl}
              alt=""
              loading="lazy"
              ariaHidden
              className="absolute inset-0 w-full h-full object-cover object-center opacity-20"
            />
          )}
          <div className="relative z-10 max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-12">
            <div
              className={`grid mx-auto gap-5 sm:gap-8 ${
                statItems.length >= 5
                  ? 'grid-cols-2 sm:grid-cols-6 lg:grid-cols-5'
                  : statItems.length === 4
                    ? 'grid-cols-2 lg:grid-cols-4'
                    : statItems.length === 3
                      ? 'grid-cols-1 sm:grid-cols-3 max-w-4xl'
                      : statItems.length === 2
                        ? 'grid-cols-2 max-w-xl'
                        : 'grid-cols-1 max-w-xs'
              }`}
            >
              {statItems.map((item, idx) => {
                const fiveItemSpan =
                  statItems.length >= 5
                    ? idx < 3
                      ? 'sm:col-span-2 lg:col-span-1'
                      : idx === 3
                        ? 'sm:col-span-3 lg:col-span-1'
                        : 'col-span-2 sm:col-span-3 lg:col-span-1'
                    : '';
                return (
                  <Reveal
                    key={item.id}
                    staggerIndex={idx}
                    className={`${fiveItemSpan} flex flex-col items-center text-center text-white`}
                  >
                    <div className="w-13 h-13 sm:w-16 sm:h-16 rounded-[20px_20px_20px_4px] sm:rounded-[24px_24px_24px_4px] bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center mb-3 sm:mb-4">
                      {item.icon}
                    </div>
                    <p className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
                      <CountUpNumber target={item.value} />
                    </p>
                    <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm font-semibold text-white/85">{item.label}</p>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>
      )}


      {/* Struktur Kelas */}
      {structure.length > 0 && (
        <section className="py-10 sm:py-14 lg:py-20 bg-[#EAF1F8]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-12">
            <div className="max-w-2xl mx-auto text-center mb-6 sm:mb-10">
              <EyebrowHeading
                eyebrow="Struktur kelas"
                lead="Wali Kelas & Pengurus IX-H"
                align="center"
              />
              <p className="mt-2.5 sm:mt-3 text-sm sm:text-base text-[#334155]">
                Pendamping dan penggerak kegiatan kelas {settings.className} {settings.schoolName}.
              </p>
            </div>

            <div
              className={`grid gap-6 ${
                structure.length === 1
                  ? 'max-w-md mx-auto grid-cols-1'
                  : structure.length === 2
                    ? 'max-w-3xl mx-auto grid-cols-1 sm:grid-cols-2'
                    : structure.length === 3
                      ? 'max-w-5xl mx-auto grid-cols-1 md:grid-cols-3'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
              }`}
            >
              {structure.slice(0, 4).map((person, idx) => (
                <Reveal key={person.id} staggerIndex={idx} className="flex">
                  {person.photoUrl ? (
                    <div className="w-full rounded-[24px] bg-white p-4 ixh-shadow-card ixh-card-lift border border-slate-100 text-center">
                      <div className="rounded-[18px] overflow-hidden aspect-square">
                        <SafeImage
                          src={person.photoUrl}
                          alt={person.photoAlt || person.name}
                          aspectClassName="aspect-square"
                        />
                      </div>
                      <div className="pt-4 pb-2 px-2">
                        <h3 className="text-lg font-extrabold text-[#17365D]">{person.name}</h3>
                        <p className="mt-1 text-xs font-semibold tracking-[0.02em] text-[#245A92]">
                          {person.role}
                        </p>
                        {person.note && (
                          <p className="mt-2 text-sm text-slate-600 leading-relaxed">{person.note}</p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="w-full rounded-[24px] bg-white p-5 ixh-shadow-card ixh-card-lift border border-slate-100 flex items-center gap-4 text-left">
                      <PersonAvatar
                        name={person.name}
                        isHomeroom={person.isHomeroom}
                        sizeClassName="w-16 h-16"
                        textClassName="text-lg"
                        iconSize={26}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold tracking-[0.02em] text-[#245A92]">
                          {person.role}
                        </p>
                        <h3 className="mt-0.5 text-lg font-extrabold text-[#17365D] leading-snug">
                          {person.name}
                        </h3>
                        {person.note && (
                          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                            {person.note}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </Reveal>
              ))}
            </div>

            <div className="mt-10 text-center">
              <PillButton href="/struktur" variant="outline">
                Lihat Struktur Lengkap
              </PillButton>
            </div>
          </div>
        </section>
      )}

      {/* 7 Kebiasaan & 5S */}
      <HabitsAnd5SSection />

      {/* Galeri Foto (ixh-night + marquee vertikal, khusus foto non-video) */}
      {photoGallery.length > 0 && (
        <section className="py-10 sm:py-14 lg:py-20 ixh-night">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 mb-6 sm:mb-10">
              <div>
                <p className="text-xs sm:text-[13px] font-bold uppercase tracking-[0.08em] text-[#F5A31A] mb-1.5 sm:mb-2.5">
                  Galeri foto
                </p>
                <h2 className="ixh-night-heading text-2xl sm:text-4xl lg:text-[2.65rem] font-extrabold tracking-tight text-white">
                  Momen &amp; Kenangan <span className="text-[#F5A31A]">IX-H</span>
                </h2>
              </div>
              <PillButton href="/galeri" variant="amber" showArrow>
                Lihat Semua Galeri
              </PillButton>
            </div>

            <GalleryMarquee
              items={photoGallery}
              maxItems={24}
              onSelect={(originalIdx) => setLightboxIdx(originalIdx)}
            />
          </div>
        </section>
      )}

      {/* Media Sosial (Showcase Screenshot Lokal Instagram & TikTok, tanpa embed skrip 3P) */}
      {socialShowcaseItems.length > 0 && (
        <section id="media-sosial" className="py-10 sm:py-14 lg:py-20 bg-white border-b border-slate-100">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 sm:mb-10">
              <EyebrowHeading
                eyebrow="Media sosial"
                lead="Ikuti Keseharian"
                highlight="Kelas IX-H"
              />
              <p className="text-sm text-[#334155] max-w-md">
                Kilas profil resmi Instagram dan TikTok kelas IX-H. Ketuk kartu untuk membuka kanal resmi secara langsung.
              </p>
            </div>

            <div
              className={`flex overflow-x-auto snap-x snap-mandatory gap-5 pb-3 -mx-2 px-2 md:mx-0 md:px-0 md:pb-0 md:grid md:gap-7 ${
                socialShowcaseItems.length === 1
                  ? 'md:grid-cols-1 md:max-w-md md:mx-auto'
                  : 'md:grid-cols-2 md:max-w-4xl md:mx-auto'
              }`}
            >
              {socialShowcaseItems.map((card, idx) => {
                const updatedLabel = formatShowcaseUpdatedMonthYear(card.config.screenshotUpdatedAt);
                const altText =
                  card.config.altText?.trim() || getDefaultShowcaseAltText(card.platform);
                return (
                  <Reveal
                    key={card.platform}
                    staggerIndex={idx}
                    className="min-w-[84%] sm:min-w-[68%] snap-center md:min-w-0 flex"
                  >
                    <SpotlightCard
                      className="w-full bg-white border border-slate-200/80 ixh-shadow-card hover:ixh-shadow-card-hover ixh-card-lift"
                      spotlightColor="rgba(245, 163, 26, 0.14)"
                    >
                      <a
                        href={card.config.profileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group relative z-10 flex flex-col h-full p-5 sm:p-6"
                      >
                        <div className="flex items-center justify-between gap-3 mb-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-11 h-11 rounded-full bg-[#17365D] text-[#F5A31A] inline-flex items-center justify-center shrink-0">
                              {card.platform === 'instagram' ? (
                                <Instagram size={20} aria-hidden="true" />
                              ) : (
                                <Music2 size={20} aria-hidden="true" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <h3 className="text-base font-extrabold text-[#17365D] truncate">
                                {card.title}
                              </h3>
                              <p className="text-xs font-semibold text-[#245A92] truncate">
                                {card.handle}
                              </p>
                            </div>
                          </div>
                          <ExternalLink
                            size={16}
                            className="text-slate-400 group-hover:text-[#17365D] transition-colors shrink-0"
                            aria-hidden="true"
                          />
                        </div>

                        <div className="aspect-[4/5] w-full rounded-2xl overflow-hidden bg-slate-100 border border-slate-100">
                          <img
                            src={card.config.screenshotUrl}
                            alt={altText}
                            width={720}
                            height={900}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
                          />
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-3 text-xs">
                          <span className="text-slate-500 truncate">
                            {updatedLabel || 'Kanal resmi IX-H'}
                          </span>
                          <span className="inline-flex items-center gap-1.5 font-bold text-[#17365D] group-hover:text-[#245A92] shrink-0">
                            <span>{card.ctaLabel}</span>
                            <ArrowRight size={13} aria-hidden="true" />
                          </span>
                        </div>
                      </a>
                    </SpotlightCard>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Kategori Berita */}
      {publishedCategories.length >= 3 && (
        <section className="py-10 sm:py-14 lg:py-20 bg-[#EAF1F8]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-12">
            <div className="text-center mb-6 sm:mb-10">
              <EyebrowHeading
                eyebrow="Topik berita"
                lead="Jelajahi Kategori Kegiatan IX-H"
                align="center"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
              {publishedCategories.map((cat) => (
                <AppLink
                  key={cat.name}
                  href={`/berita?kategori=${encodeURIComponent(cat.name)}`}
                  className="group rounded-2xl bg-white hover:bg-[#17365D] p-4 sm:p-6 ixh-shadow-card transition-colors text-center"
                >
                  <div className="w-10 h-10 sm:w-12 sm:h-12 mx-auto rounded-full bg-[#EAF1F8] text-[#17365D] group-hover:bg-[#F5A31A] inline-flex items-center justify-center transition-colors">
                    <FolderOpen size={20} aria-hidden="true" />
                  </div>
                  <h3 className="mt-3 sm:mt-4 text-sm sm:text-base font-extrabold text-[#17365D] group-hover:text-white transition-colors">
                    {cat.name}
                  </h3>
                  <p className="mt-1 text-xs tabular-nums text-slate-600 group-hover:text-white/80">
                    {cat.count} artikel
                  </p>
                </AppLink>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Berita & Pengumuman Terbaru */}
      {latestArticles.length > 0 && (
        <section className="py-10 sm:py-14 lg:py-20 bg-white">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 mb-6 sm:mb-10">
              <EyebrowHeading
                eyebrow="Kabar terkini"
                lead="Berita & Pengumuman"
                highlight="Terbaru"
              />
              <PillButton href="/berita" variant="amber">
                Lihat Arsip Berita
              </PillButton>
            </div>

            {latestArticles.length === 1 ? (() => {
              const art = latestArticles[0];
              const readMins =
                typeof art.readingMinutes === 'number' && art.readingMinutes >= 1
                  ? art.readingMinutes
                  : 1;
              return (
                <Reveal>
                  <article className="group rounded-[28px] bg-white overflow-hidden ixh-shadow-card ixh-card-lift border border-slate-200/80 grid grid-cols-1 md:grid-cols-12">
                    <div className="relative md:col-span-7 aspect-[16/10] md:aspect-auto md:min-h-[340px] overflow-hidden">
                      <SafeImage
                        src={art.featuredImage}
                        alt={art.featuredImageAlt || art.title}
                        aspectClassName="h-full w-full aspect-[16/10] md:aspect-auto"
                      />
                      <span className="absolute top-4 left-4 rounded-full bg-[#17365D] text-white px-3.5 py-1 text-xs font-semibold tracking-[0.02em]">
                        {art.kind === 'pengumuman' ? 'Pengumuman' : art.category}
                      </span>
                    </div>
                    <div className="md:col-span-5 p-6 sm:p-8 lg:p-10 flex flex-col justify-between">
                      <div>
                        <p className="text-xs font-medium text-slate-600 tabular-nums">
                          {formatIndonesianShortDateTimeWib(art.publishedAt)} · {readMins} menit baca
                        </p>
                        <h3 className="mt-3 font-newsreader text-2xl sm:text-3xl font-bold text-[#17365D] leading-snug group-hover:text-[#245A92] transition-colors">
                          <AppLink href={`/berita/${art.slug}`}>{art.title}</AppLink>
                        </h3>
                        <p className="mt-3 text-sm sm:text-base text-[#334155] leading-relaxed">
                          {art.excerpt}
                        </p>
                      </div>
                      <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
                        <span className="text-xs font-medium text-slate-600 truncate">
                          {art.authorName || art.author}
                        </span>
                        <AppLink
                          href={`/berita/${art.slug}`}
                          className="inline-flex items-center gap-2 min-h-[44px] text-sm font-bold text-[#17365D] group-hover:text-[#245A92] transition-colors shrink-0"
                        >
                          <span>Baca selengkapnya</span>
                          <ArrowRight size={15} aria-hidden="true" />
                        </AppLink>
                      </div>
                    </div>
                  </article>
                </Reveal>
              );
            })() : (
              <div
                className={`grid gap-7 ${
                  latestArticles.length === 2
                    ? 'max-w-4xl mx-auto grid-cols-1 md:grid-cols-2'
                    : 'grid-cols-1 md:grid-cols-3'
                }`}
              >
                {latestArticles.map((art, idx) => {
                  const readMins =
                    typeof art.readingMinutes === 'number' && art.readingMinutes >= 1
                      ? art.readingMinutes
                      : 1;
                  return (
                    <Reveal key={art.id} staggerIndex={idx} className="flex">
                      <article className="group w-full rounded-[28px] bg-white overflow-hidden ixh-shadow-card ixh-card-lift border border-slate-200/80 flex flex-col">
                        <div className="relative aspect-[16/10] overflow-hidden">
                          <SafeImage
                            src={art.featuredImage}
                            alt={art.featuredImageAlt || art.title}
                            aspectClassName="aspect-[16/10]"
                          />
                          <span className="absolute top-4 right-4 rounded-full bg-[#17365D] text-white px-3.5 py-1 text-xs font-semibold tracking-[0.02em]">
                            {art.kind === 'pengumuman' ? 'Pengumuman' : art.category}
                          </span>
                        </div>
                        <div className="p-6 flex-1 flex flex-col justify-between">
                          <div>
                            <p className="text-xs font-medium text-slate-600 tabular-nums">
                              {formatIndonesianShortDateTimeWib(art.publishedAt)} · {readMins} menit baca
                            </p>
                            <h3 className="mt-2.5 font-newsreader text-xl font-bold text-[#17365D] leading-snug group-hover:text-[#245A92] transition-colors">
                              <AppLink href={`/berita/${art.slug}`}>{art.title}</AppLink>
                            </h3>
                            <p className="mt-2.5 text-sm text-[#334155] leading-relaxed line-clamp-3">
                              {art.excerpt}
                            </p>
                          </div>
                          <div className="mt-5 pt-4 border-t border-slate-100">
                            <AppLink
                              href={`/berita/${art.slug}`}
                              className="inline-flex items-center gap-2 text-sm font-bold text-[#17365D] group-hover:text-[#245A92] transition-colors"
                            >
                              <span>Baca selengkapnya</span>
                              <ArrowRight size={14} aria-hidden="true" />
                            </AppLink>
                          </div>
                        </div>
                      </article>
                    </Reveal>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Agenda Mendatang */}
      <section ref={eventsSectionRef} className="py-10 sm:py-14 lg:py-20 bg-[#EAF1F8]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 mb-6 sm:mb-10">
            <div>
              <EyebrowHeading
                eyebrow="Agenda kelas"
                lead="Agenda & Acara Mendatang"
              />
              {nearestCountdown && (
                <p className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white border border-[#17365D]/15 px-3.5 py-2 text-xs font-bold text-[#17365D]">
                  <Clock size={14} className="text-[#245A92] shrink-0" aria-hidden="true" />
                  <span>
                    Terdekat: {nearestCountdown.title} ({nearestCountdown.label})
                  </span>
                </p>
              )}
            </div>
            <PillButton href="/agenda" variant="outline">
              Lihat Semua Agenda
            </PillButton>
          </div>

          {upcomingEvents.length === 0 ? (
            <div className="rounded-[28px] bg-white p-8 sm:p-10 ixh-shadow-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 rounded-2xl bg-[#17365D] text-[#F5A31A] inline-flex items-center justify-center shrink-0">
                  <Calendar size={24} aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-[#17365D]">
                    Belum ada agenda mendatang yang dijadwalkan
                  </h3>
                  <p className="mt-1 text-sm text-[#334155]">
                    Jadwal kegiatan terbaru kelas IX-H akan ditampilkan di sini segera setelah dipublikasikan oleh admin kelas.
                  </p>
                </div>
              </div>
              <PillButton href="/agenda" variant="navy">
                Arsip Agenda
              </PillButton>
            </div>
          ) : (
            <div
              className={`grid gap-7 ${
                upcomingEvents.length === 1
                  ? 'max-w-md mx-auto grid-cols-1'
                  : upcomingEvents.length === 2
                    ? 'max-w-4xl mx-auto grid-cols-1 md:grid-cols-2'
                    : 'grid-cols-1 md:grid-cols-3'
              }`}
            >
              {upcomingEvents.map((ev, idx) => {
                const badge = formatShortBadgeDate(ev.startDate);
                return (
                  <Reveal key={ev.id} staggerIndex={idx} className="flex">
                    <article className="w-full rounded-[28px] bg-white overflow-hidden ixh-shadow-card ixh-card-lift border border-slate-100 flex flex-col">
                      <div className="relative aspect-[16/10]">
                        <SafeImage
                          src={ev.featuredImage}
                          alt={ev.featuredImageAlt || ev.title}
                          aspectClassName="aspect-[16/10]"
                        />
                        <div className="absolute top-4 left-4 rounded-2xl bg-[#F5A31A] text-[#17365D] px-3.5 py-2 text-center shadow">
                          <span className="block text-xl font-extrabold leading-none tabular-nums">
                            {badge.day}
                          </span>
                          <span className="block text-xs font-bold tracking-[0.02em] mt-0.5">
                            {badge.month}
                          </span>
                        </div>
                      </div>
                      <div className="p-6 flex-1 flex flex-col justify-between">
                        <div>
                          <h3 className="text-lg font-extrabold text-[#17365D]">{ev.title}</h3>
                          <p className="mt-2 text-sm text-[#334155] line-clamp-2">
                            {ev.description}
                          </p>
                        </div>
                        <p className="mt-4 pt-4 border-t border-slate-100 text-xs font-medium text-slate-600 flex items-center gap-2">
                          <MapPin size={14} className="text-[#245A92] shrink-0" aria-hidden="true" />
                          <span>{ev.venue}</span>
                        </p>
                      </div>
                    </article>
                  </Reveal>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Suara dari Buku Tamu (tampil jika >= 3 pesan, ganti otomatis tiap 7 detik & jeda saat hover/fokus) */}
      {guestbook.length >= 3 && (
        <section
          ref={quotesSectionRef}
          onMouseEnter={() => setQuotesPaused(true)}
          onMouseLeave={() => setQuotesPaused(false)}
          onFocusCapture={() => setQuotesPaused(true)}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setQuotesPaused(false);
            }
          }}
          className="py-10 sm:py-14 lg:py-20 bg-[#17365D] text-white"
        >
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-12">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 sm:gap-6 mb-6 sm:mb-10">
              <EyebrowHeading
                eyebrow="Pesan & kesan"
                lead="Suara dari Buku Tamu"
                dark
              />
              {guestbook.length > 3 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuoteIdx((p) => (p - 1 + guestbook.length) % guestbook.length)}
                    aria-label="Pesan sebelumnya"
                    className="w-11 h-11 rounded-full bg-white/10 hover:bg-[#F5A31A] hover:text-[#17365D] inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuoteIdx((p) => (p + 1) % guestbook.length)}
                    aria-label="Pesan berikutnya"
                    className="w-11 h-11 rounded-full bg-white/10 hover:bg-[#F5A31A] hover:text-[#17365D] inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
              {[0, 1, 2].map((offset) => {
                const msg = guestbook[(quoteIdx + offset) % guestbook.length];
                return (
                  <article
                    key={`${msg.id}-${quoteIdx}`}
                    className="rounded-[24px] sm:rounded-[28px] bg-white text-[#334155] p-5 sm:p-7 ixh-shadow-card flex flex-col justify-between transition-opacity duration-300"
                  >
                    <p className="text-sm leading-relaxed text-[#334155]">
                      &ldquo;{msg.message}&rdquo;
                    </p>
                    <div className="mt-5 sm:mt-6 pt-4 border-t border-slate-100 flex items-center gap-3.5">
                      <PersonAvatar
                        name={msg.senderName}
                        sizeClassName="w-11 h-11"
                        textClassName="text-sm"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[#17365D] truncate">{msg.senderName}</p>
                        <p className="text-xs text-slate-600 truncate">{msg.senderRole || 'Pengunjung'}</p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Buku Tamu (Paling Bawah) */}
      <section className="py-10 sm:py-14 lg:py-20 bg-white">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-12 space-y-8 sm:space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
            <div className="lg:col-span-6">
              <GuestbookFormCard compact onSubmitted={onRefresh} />
            </div>

            <div className="lg:col-span-6">
              <EyebrowHeading
                eyebrow="Buku tamu IX-H"
                lead="Sapa & Tinggalkan Kesan untuk IX-H"
              />
              <p className="mt-4 text-base text-[#334155] leading-relaxed">
                Orang tua, guru, alumni, maupun teman sejawat dapat mengirimkan pesan penyemangat untuk kelas {settings.className}. Pesan yang masuk dimoderasi terlebih dahulu oleh admin kelas.
              </p>
              <div className="mt-6 rounded-[24px] bg-[#EAF1F8] p-6 space-y-3 text-sm">
                <p className="flex items-center gap-3 text-[#17365D] font-semibold">
                  <Mail size={17} className="text-[#245A92] shrink-0" aria-hidden="true" />
                  <span>Email Kelas: {settings.classEmail}</span>
                </p>
                <p className="flex items-center gap-3 text-[#17365D] font-semibold">
                  <MapPin size={17} className="text-[#245A92] shrink-0" aria-hidden="true" />
                  <span>{settings.schoolName} ({settings.schoolShortName})</span>
                </p>
                {settings.mapsUrl && (
                  <div className="pt-1">
                    <a
                      href={settings.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 min-h-[44px] rounded-full bg-white hover:bg-[#17365D] text-[#17365D] hover:text-white border border-[#17365D]/15 px-4 py-2 text-xs font-bold transition-colors"
                    >
                      <MapPin size={14} aria-hidden="true" />
                      <span>Buka di Google Maps</span>
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  </div>
                )}
              </div>
              <div className="mt-6">
                <PillButton href="/buku-tamu" variant="navy" showArrow>
                  Lihat Buku Tamu
                </PillButton>
              </div>
            </div>
          </div>
        </div>
      </section>

      <GalleryLightbox
        items={photoGallery}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={setLightboxIdx}
        siteOrigin={settings.siteOrigin}
      />
    </>
  );
}
