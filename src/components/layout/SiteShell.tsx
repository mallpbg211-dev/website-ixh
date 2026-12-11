import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Instagram,
  Mail,
  MapPin,
  Menu,
  Music2,
  Phone,
  Search,
  X,
} from 'lucide-react';
import { formatIndonesianDate, searchSiteContent } from '../../lib/cmsLogic';
import { AppLink, useRouter } from '../../lib/router';
import type { PublicSitePayload } from '../../lib/types';
import { BrandMark } from '../BrandMark';
import { PillButton } from '../ui/ReferencePrimitives';

interface SiteShellProps {
  data: PublicSitePayload;
  children: React.ReactNode;
}

export function SiteShell({ data, children }: SiteShellProps) {
  const { pathname, navigate } = useRouter();
  const { settings, articles, events, students, structure } = data;

  const [scrolled, setScrolled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [newsDropdownOpen, setNewsDropdownOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  const showScrollProgress =
    pathname === '/' || (pathname.startsWith('/berita/') && pathname.length > '/berita/'.length);

  useEffect(() => {
    let rafId = 0;
    const syncScroll = () => {
      rafId = 0;
      setScrolled(window.scrollY > 18);
      if (progressBarRef.current) {
        const doc = document.documentElement;
        const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
        const ratio = Math.max(0, Math.min(1, window.scrollY / maxScroll));
        progressBarRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(syncScroll);
      }
    };

    syncScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
    };
  }, [pathname]);

  useEffect(() => {
    setDrawerOpen(false);
    setNewsDropdownOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [searchOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setNewsDropdownOpen(false);
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setNewsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const searchResults = useMemo(
    () =>
      searchSiteContent(searchQuery, {
        articles,
        events,
        students,
        structure,
      }),
    [searchQuery, articles, events, students, structure],
  );

  const latestTwoArticles = useMemo(() => articles.slice(0, 2), [articles]);

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#334155]">
      {showScrollProgress && (
        <div
          ref={progressBarRef}
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 h-[3px] bg-[#F5A31A] origin-left scale-x-0 z-50 pointer-events-none"
        />
      )}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-[#F5A31A] focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-[#17365D]"
      >
        Langsung ke konten utama
      </a>

      {/* Utility Top Bar (Desktop 1024px+) */}
      <div className="hidden lg:block bg-[#17365D] text-white text-xs">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12 h-11 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 bg-[#F5A31A] text-[#17365D] h-full px-5 -ml-2 font-bold">
            <span className="whitespace-nowrap">Ikuti Kami:</span>
            <div className="flex items-center gap-1.5">
              {settings.instagramUrl && (
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Instagram ${settings.instagramHandle}`}
                  className="w-7 h-7 rounded-full bg-[#17365D] text-white inline-flex items-center justify-center hover:bg-[#3978B9] transition-colors"
                >
                  <Instagram size={13} aria-hidden="true" />
                </a>
              )}
              {settings.tiktokUrl && (
                <a
                  href={settings.tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`TikTok ${settings.tiktokHandle}`}
                  className="w-7 h-7 rounded-full bg-[#17365D] text-white inline-flex items-center justify-center hover:bg-[#3978B9] transition-colors"
                >
                  <Music2 size={13} aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          <div className="flex items-center gap-6 text-white/90 min-w-0">
            <span className="inline-flex items-center gap-1.5 truncate">
              <MapPin size={14} className="text-[#F5A31A] shrink-0" aria-hidden="true" />
              <span className="truncate">{settings.schoolAddress}</span>
            </span>
            <a
              href={`mailto:${settings.schoolEmail}`}
              className="inline-flex items-center gap-1.5 hover:text-[#F5A31A] transition-colors whitespace-nowrap shrink-0"
            >
              <Mail size={14} className="text-[#F5A31A] shrink-0" aria-hidden="true" />
              <span>{settings.schoolEmail}</span>
            </a>
            <a
              href={`tel:${settings.schoolPhone.replace(/[^+\d]/g, '')}`}
              className="inline-flex items-center gap-1.5 hover:text-[#F5A31A] transition-colors whitespace-nowrap shrink-0"
            >
              <Phone size={14} className="text-[#F5A31A] shrink-0" aria-hidden="true" />
              <span>{settings.schoolPhone}</span>
            </a>
          </div>
        </div>
      </div>

      {/* Main Sticky Header */}
      <header
        className={`sticky top-0 z-40 bg-white transition-all duration-200 border-b border-slate-100 ${
          scrolled ? 'py-2.5 shadow-[0_8px_30px_rgba(23,54,93,0.08)]' : 'py-3.5'
        }`}
      >
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12 flex items-center justify-between gap-6">
          <AppLink
            href="/"
            aria-label="Beranda IX-H SMPN 1 Bojongsari"
            className="shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3978B9] rounded-lg"
          >
            <BrandMark variant="light" />
          </AppLink>

          <nav aria-label="Navigasi utama" className="hidden xl:flex items-center gap-6">
            <AppLink
              href="/"
              aria-current={isActive('/') ? 'page' : undefined}
              className={`ixh-nav-link py-1 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isActive('/') ? 'text-[#9A5500]' : 'text-[#17365D] hover:text-[#245A92]'
              }`}
            >
              Beranda
            </AppLink>
            <AppLink
              href="/tentang-kami"
              aria-current={isActive('/tentang-kami') ? 'page' : undefined}
              className={`ixh-nav-link py-1 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isActive('/tentang-kami') ? 'text-[#9A5500]' : 'text-[#17365D] hover:text-[#245A92]'
              }`}
            >
              Tentang Kami
            </AppLink>
            <AppLink
              href="/anggota"
              aria-current={isActive('/anggota') ? 'page' : undefined}
              className={`ixh-nav-link py-1 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isActive('/anggota') ? 'text-[#9A5500]' : 'text-[#17365D] hover:text-[#245A92]'
              }`}
            >
              Anggota
            </AppLink>
            <AppLink
              href="/struktur"
              aria-current={isActive('/struktur') ? 'page' : undefined}
              className={`ixh-nav-link py-1 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isActive('/struktur') ? 'text-[#9A5500]' : 'text-[#17365D] hover:text-[#245A92]'
              }`}
            >
              Struktur Kelas
            </AppLink>
            <AppLink
              href="/galeri"
              aria-current={isActive('/galeri') ? 'page' : undefined}
              className={`ixh-nav-link py-1 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isActive('/galeri') ? 'text-[#9A5500]' : 'text-[#17365D] hover:text-[#245A92]'
              }`}
            >
              Galeri
            </AppLink>

            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                aria-expanded={newsDropdownOpen}
                aria-haspopup="menu"
                onClick={() => setNewsDropdownOpen((prev) => !prev)}
                className={`ixh-nav-link inline-flex items-center gap-1 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 ${
                  isActive('/berita') || isActive('/agenda')
                    ? 'is-active text-[#9A5500]'
                    : 'text-[#17365D] hover:text-[#245A92]'
                }`}
              >
                <span>Berita &amp; Acara</span>
                <ChevronDown
                  size={15}
                  aria-hidden="true"
                  className={`transition-transform duration-150 ${newsDropdownOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {newsDropdownOpen && (
                <div
                  role="menu"
                  className="absolute left-0 top-full mt-3 w-52 rounded-2xl bg-white p-2 ixh-shadow-card border border-slate-100 z-50"
                >
                  <AppLink
                    href="/berita"
                    role="menuitem"
                    className="block rounded-xl px-4 py-2.5 text-sm font-semibold text-[#17365D] hover:bg-[#EAF1F8] hover:text-[#245A92] transition-colors"
                  >
                    Berita Kelas
                  </AppLink>
                  <AppLink
                    href="/agenda"
                    role="menuitem"
                    className="block rounded-xl px-4 py-2.5 text-sm font-semibold text-[#17365D] hover:bg-[#EAF1F8] hover:text-[#245A92] transition-colors"
                  >
                    Agenda &amp; Acara
                  </AppLink>
                  <AppLink
                    href="/berita?jenis=pengumuman"
                    role="menuitem"
                    className="block rounded-xl px-4 py-2.5 text-sm font-semibold text-[#17365D] hover:bg-[#EAF1F8] hover:text-[#245A92] transition-colors"
                  >
                    Pengumuman
                  </AppLink>
                </div>
              )}
            </div>

            <AppLink
              href="/buku-tamu"
              aria-current={isActive('/buku-tamu') ? 'page' : undefined}
              className={`ixh-nav-link py-1 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isActive('/buku-tamu') ? 'text-[#9A5500]' : 'text-[#17365D] hover:text-[#245A92]'
              }`}
            >
              Buku Tamu
            </AppLink>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Cari konten situs"
              className="w-11 h-11 rounded-full border border-slate-200 text-[#17365D] hover:bg-[#EAF1F8] hover:border-[#3978B9]/40 inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <Search size={18} aria-hidden="true" />
            </button>

            <div className="hidden sm:block">
              <PillButton href="/buku-tamu" variant="amber" className="h-11 px-6">
                Buku Tamu
              </PillButton>
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              aria-expanded={drawerOpen}
              className="xl:hidden w-11 h-11 rounded-xl bg-[#17365D] text-white inline-flex items-center justify-center hover:bg-[#0F2542] transition-colors cursor-pointer"
            >
              <Menu size={20} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 xl:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi seluler"
        >
          <div
            className="fixed inset-0 bg-[#0F2542]/65"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="fixed inset-y-0 right-0 w-full max-w-sm bg-white p-6 flex flex-col justify-between overflow-y-auto shadow-2xl">
            <div>
              <div className="flex items-center justify-between pb-5 border-b border-slate-100">
                <BrandMark variant="light" />
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Tutup menu navigasi"
                  className="w-11 h-11 rounded-full bg-[#EAF1F8] text-[#17365D] inline-flex items-center justify-center cursor-pointer"
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </div>

              <nav aria-label="Menu seluler" className="mt-6 flex flex-col gap-1">
                {[
                  { label: 'Beranda', href: '/' },
                  { label: 'Tentang Kami', href: '/tentang-kami' },
                  { label: 'Anggota', href: '/anggota' },
                  { label: 'Struktur Kelas', href: '/struktur' },
                  { label: 'Galeri Foto', href: '/galeri' },
                  { label: 'Berita & Pengumuman', href: '/berita' },
                  { label: 'Agenda & Acara', href: '/agenda' },
                  { label: 'Buku Tamu', href: '/buku-tamu' },
                ].map((item) => (
                  <AppLink
                    key={item.href}
                    href={item.href}
                    className={`rounded-xl px-4 min-h-[44px] flex items-center text-base font-bold transition-colors ${
                      isActive(item.href)
                        ? 'bg-[#EAF1F8] text-[#17365D] underline decoration-2 underline-offset-4'
                        : 'text-[#334155] hover:bg-slate-50 hover:text-[#17365D]'
                    }`}
                  >
                    {item.label}
                  </AppLink>
                ))}
              </nav>

              <div className="mt-6">
                <PillButton href="/buku-tamu" variant="amber" className="w-full justify-center">
                  Tulis di Buku Tamu
                </PillButton>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-slate-100 text-xs text-slate-600 space-y-2.5">
              <p className="font-bold text-[#17365D] uppercase tracking-wider">Kontak Sekolah &amp; Kelas</p>
              <p className="flex items-start gap-2">
                <MapPin size={14} className="text-[#9A5500] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{settings.schoolAddress}</span>
              </p>
              <p className="flex items-center gap-2">
                <Phone size={14} className="text-[#9A5500] shrink-0" aria-hidden="true" />
                <span>{settings.schoolPhone}</span>
              </p>
              <p className="flex items-center gap-2">
                <Mail size={14} className="text-[#9A5500] shrink-0" aria-hidden="true" />
                <span>{settings.classEmail}</span>
              </p>
            </div>
          </div>
        </div>
      )}

      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pencarian konten situs IX-H"
        >
          <div
            className="fixed inset-0 bg-[#0F2542]/65"
            onClick={() => setSearchOpen(false)}
          />
          <div className="relative z-10 w-full max-w-2xl rounded-3xl bg-white p-6 ixh-shadow-card">
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3 flex-1">
                <Search size={20} className="text-[#245A92] shrink-0" aria-hidden="true" />
                <label htmlFor="site-search-input" className="sr-only">
                  Cari halaman, berita, agenda, atau siswa
                </label>
                <input
                  id="site-search-input"
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari berita, agenda, struktur kelas, atau halaman..."
                  className="w-full rounded-lg px-2 py-1.5 text-base text-[#17365D] placeholder:text-slate-600 focus-visible:outline-2 focus-visible:outline-[#245A92]"
                />
              </div>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Tutup pencarian"
                className="w-11 h-11 rounded-full bg-[#EAF1F8] text-[#17365D] inline-flex items-center justify-center cursor-pointer"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 max-h-80 overflow-y-auto">
              {!searchQuery.trim() ? (
                <p className="text-sm text-slate-600 py-6 text-center">
                  Ketik kata kunci untuk mencari konten publik kelas IX-H.
                </p>
              ) : searchResults.length === 0 ? (
                <p className="text-sm text-slate-600 py-6 text-center">
                  Tidak ada hasil yang cocok untuk &ldquo;{searchQuery}&rdquo;.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {searchResults.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          navigate(item.href);
                        }}
                        className="w-full text-left py-3 px-3 min-h-[44px] rounded-xl hover:bg-[#EAF1F8]/70 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-[#17365D] truncate">{item.title}</p>
                          <p className="text-xs text-slate-600 truncate mt-0.5">{item.subtitle}</p>
                        </div>
                        <span className="font-mono text-[11px] font-semibold uppercase text-[#245A92] shrink-0">
                          {item.kind}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      <main id="main-content" tabIndex={-1} className="flex-1">
        {children}
      </main>

      {/* Dark Multi-Column Footer */}
      <footer className="bg-[#0F2542] text-white pt-16 pb-8">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-white/10">
            {/* Column 1: Brand & Socials */}
            <div>
              <BrandMark variant="dark" />
              <p className="mt-4 text-sm text-white/80 leading-relaxed">
                {settings.tagline} Situs resmi kelas {settings.className} {settings.schoolName} ({settings.schoolShortName}) periode {settings.academicPeriod}.
              </p>
              <div className="mt-5 flex items-center gap-2.5">
                {settings.instagramUrl && (
                    <a
                      href={settings.instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Instagram ${settings.instagramHandle}`}
                      className="w-11 h-11 rounded-full bg-white/10 hover:bg-[#F5A31A] hover:text-[#17365D] text-white inline-flex items-center justify-center transition-colors"
                    >
                      <Instagram size={17} aria-hidden="true" />
                    </a>
                  )}
                  {settings.tiktokUrl && (
                    <a
                      href={settings.tiktokUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`TikTok ${settings.tiktokHandle}`}
                      className="w-11 h-11 rounded-full bg-white/10 hover:bg-[#F5A31A] hover:text-[#17365D] text-white inline-flex items-center justify-center transition-colors"
                    >
                      <Music2 size={17} aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>

              <div>
                <h2 className="text-base font-bold text-white mb-3">Tautan Cepat</h2>
                <ul className="text-sm text-white/85">
                  {[
                    { label: 'Tentang Kami', href: '/tentang-kami' },
                    { label: 'Anggota', href: '/anggota' },
                    { label: 'Struktur Kelas', href: '/struktur' },
                    { label: 'Galeri Foto', href: '/galeri' },
                    { label: 'Agenda & Acara', href: '/agenda' },
                    { label: 'Buku Tamu', href: '/buku-tamu' },
                  ].map((link) => (
                    <li key={link.href}>
                      <AppLink
                        href={link.href}
                        className="inline-flex items-center gap-2.5 min-h-[44px] py-1 hover:text-[#F5A31A] transition-colors"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F5A31A]" aria-hidden="true" />
                        <span>{link.label}</span>
                      </AppLink>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h2 className="text-base font-bold text-white mb-5">Berita Terbaru</h2>
                {latestTwoArticles.length === 0 ? (
                  <div className="rounded-2xl bg-white/5 p-4 text-sm text-white/80">
                    <p>Belum ada artikel berita yang diterbitkan.</p>
                    <AppLink
                      href="/berita"
                      className="inline-flex items-center gap-1.5 mt-1 min-h-[44px] text-xs font-bold uppercase tracking-wider text-[#F5A31A] hover:underline"
                    >
                      <span>Lihat Arsip Berita</span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </AppLink>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {latestTwoArticles.map((art) => (
                      <li key={art.id}>
                        <AppLink
                          href={`/berita/${art.slug}`}
                          className="group flex flex-col justify-center min-h-[44px] rounded-xl p-2 -m-2 hover:bg-white/5 transition-colors"
                        >
                          <p className="text-sm font-semibold text-white group-hover:text-[#F5A31A] transition-colors line-clamp-2">
                            {art.title}
                          </p>
                          <p className="font-mono text-[11px] text-white/75 mt-1">
                            {formatIndonesianDate(art.publishedAt)}
                          </p>
                        </AppLink>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h2 className="text-base font-bold text-white mb-4">Kontak &amp; Buku Tamu</h2>
                <ul className="space-y-1 text-sm text-white/85">
                  <li className="flex items-start gap-2.5 py-2">
                    <MapPin size={16} className="text-[#F5A31A] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{settings.schoolName}, {settings.schoolAddress}</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Phone size={16} className="text-[#F5A31A] shrink-0" aria-hidden="true" />
                    <a
                      href={`tel:${settings.schoolPhone.replace(/[^+\d]/g, '')}`}
                      className="inline-flex items-center min-h-[44px] hover:text-[#F5A31A] transition-colors"
                    >
                      {settings.schoolPhone}
                    </a>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Mail size={16} className="text-[#F5A31A] shrink-0" aria-hidden="true" />
                    <a href={`mailto:${settings.classEmail}`} className="inline-flex items-center min-h-[44px] hover:text-[#F5A31A] transition-colors break-all">
                      {settings.classEmail}
                    </a>
                  </li>
                </ul>

                <div className="mt-2">
                  <AppLink
                    href="/buku-tamu"
                    className="inline-flex items-center gap-2 min-h-[44px] py-1 text-xs font-bold uppercase tracking-wider text-[#F5A31A] hover:text-white transition-colors"
                  >
                    <span>Tinggalkan pesan di Buku Tamu</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </AppLink>
                </div>
              </div>
            </div>

            <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/75">
              <p>
                &copy; {new Date().getFullYear()} Kelas {settings.className} {settings.schoolName} ({settings.schoolShortName}). Seluruh hak cipta dilindungi.
              </p>
              <div className="flex items-center gap-3">
                <a href="/sitemap.xml" className="inline-flex items-center min-h-[44px] px-2 hover:text-[#F5A31A] transition-colors">
                  Sitemap
                </a>
                <AppLink href="/admin" className="inline-flex items-center min-h-[44px] px-2 hover:text-[#F5A31A] transition-colors">
                  Panel Admin
                </AppLink>
              </div>
            </div>
          </div>
        </footer>
    </div>
  );
}
