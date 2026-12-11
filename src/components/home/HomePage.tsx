import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  FolderOpen,
  Images,
  Mail,
  MapPin,
  MessageSquareQuote,
  Newspaper,
  Phone,
  Quote,
  ShieldCheck,
  Target,
  Users,
} from 'lucide-react';
import {
  formatIndonesianDate,
  formatShortBadgeDate,
  getPublishedCategories,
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
import { CountUpNumber, EyebrowHeading, PillButton } from '../ui/ReferencePrimitives';
import { Reveal } from '../ui/Reveal';
import {
  EducatorEmblemSvg,
  HabitsAnd5SSection,
} from './HabitsAnd5SSection';

const LazyIxhMonument3D = lazy(() => import('../three/IxhMonument3D'));

function MonumentSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="w-full h-[500px] sm:h-[580px] rounded-[32px] bg-[#0C1E38] border border-[#17365D]/15 ixh-shadow-card flex flex-col justify-between p-6"
    >
      <div className="w-64 h-16 rounded-2xl bg-white/10 ixh-skeleton-pulse" />
      <div className="w-full max-w-3xl mx-auto h-16 rounded-2xl bg-white/10 ixh-skeleton-pulse" />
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
  const [heroCtaVisible, setHeroCtaVisible] = useState(
    () => prefersReduced || settings.mottoAnimationEnabled === false,
  );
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
    if (prefersReduced || settings.mottoAnimationEnabled === false) {
      setHeroCtaVisible(true);
    }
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

  const featuredArticles = useMemo(() => {
    const flagged = articles.filter((a) => a.featured);
    return (flagged.length > 0 ? flagged : articles).slice(0, 3);
  }, [articles]);

  const latestArticles = useMemo(() => {
    const featuredIds = new Set(featuredArticles.map((a) => a.id));
    const remaining = articles.filter((a) => !featuredIds.has(a.id));
    return (remaining.length > 0 ? remaining : articles).slice(0, 3);
  }, [articles, featuredArticles]);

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
        className="relative bg-[#17365D] min-h-[560px] lg:min-h-[640px] flex items-center pb-28 sm:pb-32 pt-16 overflow-hidden"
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

        <div className="relative z-10 max-w-[1280px] w-full mx-auto px-6 lg:px-12">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-[0.18em] text-[#F5A31A] mb-4">
              <BookOpen size={15} aria-hidden="true" />
              <span>{settings.heroEyebrow}</span>
            </span>

            <h1 className="text-[2rem] sm:text-[2.85rem] lg:text-[3.75rem] font-extrabold text-white leading-[1.1] tracking-tight">
              <MottoSwap
                line1={settings.heroTitleLine1}
                line2={settings.heroTitleLine2}
                variant="dark"
                enabled={settings.mottoAnimationEnabled !== false}
                sessionKey="ixh-hero-motto"
                onIntroDone={() => setHeroCtaVisible(true)}
              />
            </h1>

            <p className="mt-5 text-base sm:text-lg text-white/90 leading-relaxed max-w-xl">
              {settings.heroIntro}
            </p>

            <div
              className={`mt-8 flex flex-wrap items-center gap-4 transition-all duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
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
      <section aria-label="Navigasi cepat fitur kelas" className="relative z-20 -mt-12 sm:-mt-20 lg:-mt-24 pb-10 lg:pb-14 bg-white">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {featureCards.map((card, idx) => (
              <Reveal key={card.num} staggerIndex={idx}>
                <AppLink
                  href={card.href}
                  className="group h-full ixh-feature-card ixh-card-lift border border-slate-100 bg-white p-7 ixh-shadow-card hover:ixh-shadow-card-hover flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-4">
                      <div className="w-14 h-14 rounded-full bg-[#17365D] text-white group-hover:bg-[#F5A31A] group-hover:text-[#17365D] inline-flex items-center justify-center transition-colors shrink-0">
                        {card.icon}
                      </div>
                      <span
                        aria-hidden="true"
                        className="text-5xl font-extrabold text-[#17365D]/[0.11] leading-none select-none tabular-nums"
                      >
                        {card.num}
                      </span>
                    </div>
                    <h2 className="mt-5 text-xl font-extrabold text-[#17365D] group-hover:text-[#245A92] transition-colors">
                      {card.title}
                    </h2>
                    <p className="mt-2 text-sm text-[#334155] leading-relaxed">{card.desc}</p>
                  </div>
                </AppLink>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Monumen 3D Interaktif */}
      <section
        id="lambang-3d"
        ref={monumentSectionRef}
        className="scroll-mt-24 py-14 lg:py-20 bg-[#EAF1F8]"
      >
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
          <Reveal className="max-w-2xl mx-auto text-center mb-10">
            <EyebrowHeading
              eyebrow="EKSPLORASI 3D INTERAKTIF"
              icon={<Compass size={15} />}
              lead="Monumen 3D"
              highlight="Lambang IX-H"
              align="center"
            />
            <p className="mt-4 text-sm sm:text-base text-[#334155] leading-relaxed">
              Jelajahi bentuk tiga dimensi dari lambang resmi kelas IX-H, terdiri atas buku pengetahuan, empat bilah keteguhan, bintang kompas, dan {settings.studentCount} bintang siswa yang mengorbit bersama.
            </p>
          </Reveal>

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
      <section className="py-16 lg:py-20 bg-white overflow-hidden">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
          <div className={gallery.length >= 3 ? 'grid grid-cols-1 lg:grid-cols-12 gap-12 items-center' : 'max-w-4xl mx-auto'}>
            {gallery.length >= 3 && (
              <div className="lg:col-span-6">
                <div className="grid grid-cols-12 gap-4 items-center">
                  <div className="col-span-6 space-y-4">
                    <div className="rounded-[36px] overflow-hidden ixh-shadow-card aspect-[3/4]">
                      <SafeImage
                        src={gallery[0]?.imageUrl}
                        alt={gallery[0]?.imageAlt || 'Dokumentasi kegiatan kelas IX-H'}
                        aspectClassName="aspect-[3/4]"
                        fallbackLabel="Foto kelas belum tersedia"
                      />
                    </div>
                    <div className="rounded-[24px] bg-[#F5A31A] text-[#17365D] p-5 ixh-shadow-card flex items-center gap-3.5">
                      <div className="w-12 h-12 rounded-full bg-[#17365D] text-white inline-flex items-center justify-center shrink-0">
                        <Users size={22} aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-xl font-extrabold leading-none tabular-nums">
                          {settings.studentCount} Siswa
                        </p>
                        <p className="text-xs font-bold mt-1">
                          Periode {settings.academicPeriod}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="col-span-6 space-y-5">
                    <div className="aspect-square rounded-full overflow-hidden ring-[6px] ring-[#F5A31A] ixh-shadow-card">
                      <SafeImage
                        src={gallery[1]?.imageUrl}
                        alt={gallery[1]?.imageAlt || 'Aktivitas belajar kelas IX-H'}
                        aspectClassName="aspect-square"
                        fallbackLabel="Foto kelas belum tersedia"
                      />
                    </div>
                    <div className="rounded-[32px] overflow-hidden ixh-shadow-card aspect-[4/3]">
                      <SafeImage
                        src={gallery[2]?.imageUrl}
                        alt={gallery[2]?.imageAlt || 'Kebersamaan siswa kelas IX-H'}
                        aspectClassName="aspect-[4/3]"
                        fallbackLabel="Foto kelas belum tersedia"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className={gallery.length >= 3 ? 'lg:col-span-6' : ''}>
              <Reveal>
                <EyebrowHeading
                  eyebrow="TENTANG KAMI"
                  icon={<BookOpen size={15} />}
                  lead={settings.aboutHeadingLead}
                  highlight={settings.aboutHeadingHighlight}
                />
              </Reveal>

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
                <Quote size={26} className="text-[#9A5500] shrink-0 mt-1" aria-hidden="true" />
                <div>
                  <p className="font-[var(--font-garamond)] italic text-lg sm:text-xl text-[#17365D] leading-snug">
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
                    className="inline-flex items-center gap-3 group rounded-xl focus-visible:outline-[#245A92]"
                  >
                    <span className="w-12 h-12 rounded-full bg-[#17365D] text-white group-hover:bg-[#245A92] inline-flex items-center justify-center transition-colors">
                      <Phone size={18} aria-hidden="true" />
                    </span>
                    <span className="flex flex-col">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#9A5500]">
                        Hubungi Sekolah
                      </span>
                      <span className="text-sm font-extrabold text-[#17365D]">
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
        <section className="relative py-20 bg-[#17365D] overflow-hidden">
          {activeSlide && (
            <OptimizedHeroImage
              src={activeSlide.imageUrl}
              alt=""
              loading="lazy"
              ariaHidden
              className="absolute inset-0 w-full h-full object-cover object-center opacity-20"
            />
          )}
          <div className="relative z-10 max-w-[1280px] mx-auto px-6 lg:px-12">
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 mx-auto ${
                statItems.length >= 5
                  ? 'lg:grid-cols-5'
                  : statItems.length === 4
                    ? 'lg:grid-cols-4'
                    : statItems.length === 3
                      ? 'lg:grid-cols-3 max-w-4xl'
                      : 'lg:grid-cols-2 max-w-xl'
              } gap-8`}
            >
              {statItems.map((item, idx) => (
                <Reveal
                  key={item.id}
                  staggerIndex={idx}
                  className="flex flex-col items-center text-center text-white"
                >
                  <div className="w-16 h-16 rounded-[24px_24px_24px_4px] bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center shadow-lg mb-4">
                    {item.icon}
                  </div>
                  <p className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white">
                    <CountUpNumber target={item.value} />
                  </p>
                  <p className="mt-2 text-sm font-semibold text-white/85">{item.label}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Kegiatan Unggulan */}
      {featuredArticles.length > 0 && (
        <section className="py-16 lg:py-24 bg-[#EAF1F8]">
          <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
            <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
              <EyebrowHeading
                eyebrow="KEGIATAN UNGGULAN"
                icon={<Newspaper size={15} />}
                lead="Dokumentasi Pilihan"
                highlight="Kelas IX-H"
              />
              <PillButton href="/berita" variant="navy">
                Semua Berita
              </PillButton>
            </Reveal>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
              {featuredArticles.map((art, idx) => (
                <Reveal key={art.id} staggerIndex={idx} className="flex">
                  <article className="group w-full rounded-[28px] bg-white overflow-hidden ixh-shadow-card ixh-card-lift border border-slate-100 flex flex-col">
                    <div className="relative aspect-[16/10] overflow-hidden">
                      <SafeImage
                        src={art.featuredImage}
                        alt={art.featuredImageAlt || art.title}
                        aspectClassName="aspect-[16/10]"
                      />
                      <span className="absolute top-4 right-4 rounded-full bg-[#F5A31A] text-[#17365D] px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider">
                        {art.category}
                      </span>
                    </div>
                    <div className="p-6 flex-1 flex flex-col justify-between">
                      <div>
                        <p className="font-mono text-xs text-slate-600">
                          {formatIndonesianDate(art.publishedAt)} · {art.author}
                        </p>
                        <h3 className="mt-2.5 text-xl font-extrabold text-[#17365D] leading-snug group-hover:text-[#245A92] transition-colors">
                          <AppLink href={`/berita/${art.slug}`}>{art.title}</AppLink>
                        </h3>
                        <p className="mt-2.5 text-sm text-[#334155] leading-relaxed line-clamp-3">
                          {art.excerpt}
                        </p>
                      </div>
                      <div className="mt-5 pt-4 border-t border-slate-100">
                        <AppLink
                          href={`/berita/${art.slug}`}
                          className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#17365D] group-hover:text-[#245A92] transition-colors"
                        >
                          <span>Baca Selengkapnya</span>
                          <ArrowRight size={14} aria-hidden="true" />
                        </AppLink>
                      </div>
                    </div>
                  </article>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Struktur Kelas */}
      {structure.length > 0 && (
        <section className="py-14 lg:py-20 bg-white">
          <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
            <Reveal className="max-w-2xl mx-auto text-center mb-10">
              <EyebrowHeading
                eyebrow="STRUKTUR KELAS"
                icon={<Users size={15} />}
                lead="Wali Kelas &"
                highlight="Pengurus IX-H"
                align="center"
              />
              <p className="mt-3 text-sm sm:text-base text-[#334155]">
                Pendamping dan penggerak kegiatan kelas {settings.className} {settings.schoolName}.
              </p>
            </Reveal>

            <div
              className={`grid gap-7 ${
                structure.length === 1
                  ? 'max-w-sm mx-auto grid-cols-1'
                  : structure.length === 2
                    ? 'max-w-2xl mx-auto grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
              }`}
            >
              {structure.slice(0, 4).map((person, idx) => (
                <Reveal key={person.id} staggerIndex={idx} className="flex">
                  <div className="w-full rounded-[28px] bg-white p-4 ixh-shadow-card ixh-card-lift border border-slate-100 text-center">
                    <div className="rounded-[22px] overflow-hidden aspect-[4/4]">
                      {person.photoUrl ? (
                        <SafeImage
                          src={person.photoUrl}
                          alt={person.photoAlt || person.name}
                          aspectClassName="aspect-square"
                        />
                      ) : (
                        <EducatorEmblemSvg role={person.role} />
                      )}
                    </div>
                    <div className="pt-5 pb-2 px-2">
                      <h3 className="text-lg font-extrabold text-[#17365D]">{person.name}</h3>
                      <p className="mt-1 text-xs font-bold uppercase tracking-wider text-[#9A5500]">
                        {person.role}
                      </p>
                      {person.note && (
                        <p className="mt-2 text-xs text-slate-600 leading-relaxed">{person.note}</p>
                      )}
                    </div>
                  </div>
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

      {/* Galeri Foto (ixh-night + marquee vertikal) */}
      {gallery.length > 0 && (
        <section className="py-16 lg:py-24 ixh-night">
          <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
              <div>
                <div className="flex items-center gap-2 text-xs sm:text-[13px] font-bold uppercase tracking-[0.14em] text-[#F5A31A] mb-3">
                  <Images size={15} aria-hidden="true" />
                  <span>GALERI FOTO</span>
                </div>
                <h2 className="ixh-night-heading text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold uppercase tracking-wider text-white">
                  Momen &amp; Kenangan <span className="text-[#F5A31A]">IX-H</span>
                </h2>
              </div>
              <PillButton href="/galeri" variant="amber" showArrow>
                Lihat Semua Galeri
              </PillButton>
            </div>

            <GalleryMarquee
              items={gallery}
              maxItems={24}
              onSelect={(originalIdx) => setLightboxIdx(originalIdx)}
            />
          </div>
        </section>
      )}

      {/* Kategori Berita */}
      {publishedCategories.length >= 3 && (
        <section className="py-16 lg:py-20 bg-white">
          <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
            <div className="text-center mb-10">
              <EyebrowHeading
                eyebrow="TOPIK BERITA"
                icon={<FolderOpen size={15} />}
                lead="Jelajahi Kategori"
                highlight="Kegiatan IX-H"
                align="center"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
              {publishedCategories.map((cat) => (
                <AppLink
                  key={cat.name}
                  href={`/berita?kategori=${encodeURIComponent(cat.name)}`}
                  className="group rounded-2xl bg-[#EAF1F8] hover:bg-[#17365D] p-6 transition-colors text-center"
                >
                  <div className="w-12 h-12 mx-auto rounded-full bg-white text-[#17365D] group-hover:bg-[#F5A31A] inline-flex items-center justify-center transition-colors">
                    <FolderOpen size={20} aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-base font-extrabold text-[#17365D] group-hover:text-white transition-colors">
                    {cat.name}
                  </h3>
                  <p className="mt-1 font-mono text-xs text-slate-600 group-hover:text-white/80">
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
        <section className="py-16 lg:py-24 bg-[#EAF1F8]">
          <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
            <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
              <EyebrowHeading
                eyebrow="KABAR TERKINI"
                icon={<Newspaper size={15} />}
                lead="Berita & Pengumuman"
                highlight="Terbaru"
              />
              <PillButton href="/berita" variant="amber">
                Lihat Arsip Berita
              </PillButton>
            </Reveal>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
              {latestArticles.map((art, idx) => (
                <Reveal key={art.id} staggerIndex={idx} className="flex">
                  <article className="group w-full rounded-[28px] bg-white overflow-hidden ixh-shadow-card ixh-card-lift border border-slate-100 flex flex-col">
                    <div className="relative aspect-[16/10] overflow-hidden">
                      <SafeImage
                        src={art.featuredImage}
                        alt={art.featuredImageAlt || art.title}
                        aspectClassName="aspect-[16/10]"
                      />
                      <span className="absolute top-4 right-4 rounded-full bg-[#17365D] text-white px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider">
                        {art.kind === 'pengumuman' ? 'Pengumuman' : art.category}
                      </span>
                    </div>
                    <div className="p-6 flex-1 flex flex-col justify-between">
                      <div>
                        <p className="font-mono text-xs text-slate-600">
                          {formatIndonesianDate(art.publishedAt)} · {art.author}
                        </p>
                        <h3 className="mt-2.5 text-xl font-extrabold text-[#17365D] leading-snug group-hover:text-[#245A92] transition-colors">
                          <AppLink href={`/berita/${art.slug}`}>{art.title}</AppLink>
                        </h3>
                        <p className="mt-2.5 text-sm text-[#334155] leading-relaxed line-clamp-3">
                          {art.excerpt}
                        </p>
                      </div>
                      <div className="mt-5 pt-4 border-t border-slate-100">
                        <AppLink
                          href={`/berita/${art.slug}`}
                          className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#17365D] group-hover:text-[#245A92] transition-colors"
                        >
                          <span>Baca Selengkapnya</span>
                          <ArrowRight size={14} aria-hidden="true" />
                        </AppLink>
                      </div>
                    </div>
                  </article>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Agenda Mendatang */}
      <section ref={eventsSectionRef} className="py-16 lg:py-24 bg-white">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
          <Reveal className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <EyebrowHeading
                eyebrow="AGENDA KELAS"
                icon={<CalendarDays size={15} />}
                lead="Agenda & Acara"
                highlight="Mendatang"
              />
              {nearestCountdown && (
                <p className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#EAF1F8] border border-[#17365D]/15 px-3.5 py-2 text-xs font-bold text-[#17365D]">
                  <Clock size={14} className="text-[#9A5500] shrink-0" aria-hidden="true" />
                  <span>
                    Terdekat: {nearestCountdown.title} ({nearestCountdown.label})
                  </span>
                </p>
              )}
            </div>
            <PillButton href="/agenda" variant="outline">
              Lihat Semua Agenda
            </PillButton>
          </Reveal>

          {upcomingEvents.length === 0 ? (
            <div className="rounded-[28px] bg-[#EAF1F8] p-8 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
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
            <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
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
                          <span className="block text-[10px] font-bold uppercase tracking-wider mt-0.5">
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
                          <MapPin size={14} className="text-[#9A5500] shrink-0" aria-hidden="true" />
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
          className="py-16 lg:py-24 bg-[#17365D] text-white"
        >
          <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
            <Reveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-10">
              <EyebrowHeading
                eyebrow="PESAN & KESAN"
                icon={<Quote size={15} />}
                lead="Suara dari"
                highlight="Buku Tamu"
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
            </Reveal>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[0, 1, 2].map((offset) => {
                const msg = guestbook[(quoteIdx + offset) % guestbook.length];
                const initials = msg.senderName
                  .split(' ')
                  .slice(0, 2)
                  .map((w) => w[0]?.toUpperCase() || '')
                  .join('');
                return (
                  <article
                    key={`${msg.id}-${quoteIdx}`}
                    className="rounded-[28px] bg-white text-[#334155] p-7 ixh-shadow-card flex flex-col justify-between transition-opacity duration-300"
                  >
                    <p className="text-sm leading-relaxed text-[#334155]">
                      &ldquo;{msg.message}&rdquo;
                    </p>
                    <div className="mt-6 pt-4 border-t border-slate-100 flex items-center gap-3.5">
                      <div className="w-11 h-11 rounded-full bg-[#17365D] text-[#F5A31A] font-bold text-sm inline-flex items-center justify-center shrink-0">
                        {initials || 'IX'}
                      </div>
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
      <section className="py-16 lg:py-24 bg-[#EAF1F8]">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12 space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6">
              <GuestbookFormCard compact onSubmitted={onRefresh} />
            </div>

            <div className="lg:col-span-6">
              <EyebrowHeading
                eyebrow="BUKU TAMU IX-H"
                icon={<MessageSquareQuote size={15} />}
                lead="Sapa & Tinggalkan"
                highlight="Kesan Untuk IX-H"
              />
              <p className="mt-4 text-base text-[#334155] leading-relaxed">
                Orang tua, guru, alumni, maupun teman sejawat dapat mengirimkan pesan penyemangat untuk kelas {settings.className}. Pesan yang masuk dimoderasi terlebih dahulu oleh admin kelas.
              </p>
              <div className="mt-6 rounded-[24px] bg-white p-6 ixh-shadow-card space-y-3 text-sm">
                <p className="flex items-center gap-3 text-[#17365D] font-semibold">
                  <Mail size={17} className="text-[#9A5500] shrink-0" aria-hidden="true" />
                  <span>Email Kelas: {settings.classEmail}</span>
                </p>
                <p className="flex items-center gap-3 text-[#17365D] font-semibold">
                  <MapPin size={17} className="text-[#9A5500] shrink-0" aria-hidden="true" />
                  <span>{settings.schoolName} ({settings.schoolShortName})</span>
                </p>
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
        items={gallery}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={setLightboxIdx}
      />
    </>
  );
}
