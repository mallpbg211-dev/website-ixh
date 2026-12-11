import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Instagram, Search, ShieldAlert, Users } from 'lucide-react';
import { getInstagramProfileUrl } from '../../lib/cmsLogic';
import { useRouter } from '../../lib/router';
import type { PublicSitePayload } from '../../lib/types';
import { EducatorEmblemSvg } from '../home/HabitsAnd5SSection';
import { studentToIdentitySubject } from '../ui/IdentityCard';
import { InnerPageBanner, PillButton } from '../ui/ReferencePrimitives';

const IdentityCardDialog = React.lazy(() => import('../ui/IdentityCardDialog'));

export function StudentsPage({ data }: { data: PublicSitePayload }) {
  const { settings, students, structure } = data;
  const { pathname, search, navigate } = useRouter();

  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'with-role'>('all');
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const pageSize = isDesktop ? 8 : 6;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((s) => {
      const linkedOfficer = structure.find((o) => o.studentId === s.id);
      const effectiveRole = linkedOfficer?.role || s.roleLabel || '';
      if (roleFilter === 'with-role' && !effectiveRole.trim()) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        effectiveRole.toLowerCase().includes(q) ||
        String(s.number).includes(q)
      );
    });
  }, [students, structure, query, roleFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));

  const urlParams = useMemo(() => new URLSearchParams(search), [search]);
  const rawPage = Number.parseInt(urlParams.get('hal') || '1', 10);
  const currentPage =
    Number.isFinite(rawPage) && rawPage >= 1 ? Math.min(rawPage, totalPages) : 1;

  const pagedStudents = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  const cardSubjects = useMemo(
    () => filtered.map((s) => studentToIdentitySubject(s, structure, settings)),
    [filtered, structure, settings],
  );

  const kartuId = urlParams.get('kartu') || '';
  const activeCardIndex = useMemo(() => {
    if (!kartuId) return null;
    const idx = cardSubjects.findIndex((c) => c.id === kartuId);
    return idx >= 0 ? idx : null;
  }, [kartuId, cardSubjects]);

  const setQueryParams = useCallback(
    (mutator: (p: URLSearchParams) => void, options?: { replace?: boolean; preserveScroll?: boolean }) => {
      const next = new URLSearchParams(search);
      mutator(next);
      const q = next.toString();
      navigate(q ? `${pathname}?${q}` : pathname, {
        preserveScroll: options?.preserveScroll ?? true,
        replace: options?.replace ?? false,
      });
    },
    [navigate, pathname, search],
  );

  const goToPage = (page: number) => {
    const clamped = Math.max(1, Math.min(totalPages, page));
    setQueryParams((p) => {
      if (clamped <= 1) p.delete('hal');
      else p.set('hal', String(clamped));
    });
  };

  const handleQueryChange = (value: string) => {
    setQuery(value);
    if (urlParams.has('hal')) {
      setQueryParams((p) => p.delete('hal'), { replace: true });
    }
  };

  const handleFilterChange = (nextFilter: 'all' | 'with-role') => {
    setRoleFilter(nextFilter);
    if (urlParams.has('hal')) {
      setQueryParams((p) => p.delete('hal'), { replace: true });
    }
  };

  return (
    <>
      <InnerPageBanner
        title={`Anggota Kelas ${settings.className}`}
        subtitle={`Direktori resmi ${settings.studentCount} siswa ${settings.schoolName} (${settings.academicPeriod}).`}
        breadcrumbs={[{ label: 'Anggota' }]}
        backgroundImage={settings.heroSlides[0]?.imageUrl}
      />

      <section className="ixh-night py-16 lg:py-20">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-[#F5A31A] mb-2">
                DIREKTORI SISWA IX-H
              </p>
              <h2 className="ixh-night-heading text-2xl sm:text-3xl font-extrabold uppercase tracking-wider text-white">
                ANGGOTA KELAS
              </h2>
            </div>
            <p className="text-sm text-white/80 max-w-md">
              Ketuk kartu siswa untuk membuka kartu identitas lengkap. Hanya siswa berstatus terpublikasi yang ditampilkan.
            </p>
          </div>

          {/* Search & Filter Controls */}
          <div className="ixh-night-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 mb-10">
            <div className="relative flex-1 max-w-md">
              <Search
                size={18}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-[#F5A31A]"
                aria-hidden="true"
              />
              <label htmlFor="student-search" className="sr-only">
                Cari nama atau nomor urut siswa
              </label>
              <input
                id="student-search"
                type="search"
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                placeholder="Cari nama, nomor absen, atau peran..."
                className="w-full rounded-xl bg-[#0F2542]/80 pl-11 pr-4 min-h-[44px] py-2.5 text-sm text-white placeholder:text-white/60 border border-white/15 focus-visible:outline-2 focus-visible:outline-[#F5A31A]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleFilterChange('all')}
                aria-pressed={roleFilter === 'all'}
                className={`px-4 min-h-[44px] rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                  roleFilter === 'all'
                    ? 'bg-[#F5A31A] text-[#17365D]'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                Semua ({students.length})
              </button>
              <button
                type="button"
                onClick={() => handleFilterChange('with-role')}
                aria-pressed={roleFilter === 'with-role'}
                className={`px-4 min-h-[44px] rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                  roleFilter === 'with-role'
                    ? 'bg-[#F5A31A] text-[#17365D]'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                Pengurus / Peran Khusus
              </button>
            </div>
          </div>

          {students.length === 0 ? (
            <div className="ixh-night-card p-8 sm:p-12 text-center max-w-2xl mx-auto">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center mb-5">
                <Users size={28} aria-hidden="true" />
              </div>
              <h3 className="text-2xl font-extrabold text-white">
                Direktori {settings.studentCount} Siswa Sedang Disiapkan
              </h3>
              <p className="mt-3 text-sm sm:text-base text-white/80 leading-relaxed">
                Sesuai kebijakan privasi kelas, data {settings.studentCount} siswa IX-H ditampilkan setelah nama dilengkapi dan ditandai publik melalui Panel Admin CMS.
              </p>
              <div className="mt-6 inline-flex items-center gap-2 text-xs font-semibold text-white bg-white/10 px-4 py-2.5 rounded-2xl border border-white/15">
                <ShieldAlert size={16} className="text-[#F5A31A]" aria-hidden="true" />
                <span>0 dari {settings.studentCount} data siswa telah dipublikasikan</span>
              </div>
              <div className="mt-7">
                <PillButton href="/struktur" variant="amber">
                  Lihat Struktur Kelas
                </PillButton>
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="ixh-night-card p-10 text-center">
              <p className="font-bold text-white">
                Tidak ada siswa yang cocok dengan pencarian &ldquo;{query}&rdquo;.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
                {pagedStudents.map((student, idx) => {
                  const linkedOfficer = structure.find((o) => o.studentId === student.id);
                  const effectiveRole = linkedOfficer?.role || student.roleLabel?.trim() || '';
                  const hasRole = Boolean(effectiveRole);
                  const showPhoto = Boolean(student.photoUrl && !student.hidePhoto);
                  const igUrl = getInstagramProfileUrl(student.instagramHandle);

                  return (
                    <article
                      key={student.id}
                      style={{ animationDelay: `${Math.min(idx, 7) * 60}ms` }}
                      className="group relative ixh-night-card ixh-card-tilt p-4 sm:p-6 flex flex-col items-center text-center hover:border-white/30 hover:bg-white/[0.11]"
                    >
                      <div
                        className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden shrink-0 bg-[#17365D] ${
                          hasRole ? 'ring-[3px] ring-[#F5A31A]' : 'ring-[3px] ring-[#3978B9]'
                        }`}
                      >
                        {showPhoto ? (
                          <img
                            src={student.photoUrl}
                            alt={student.photoAlt || `${student.name} - ${effectiveRole || 'Siswa IX-H'}`}
                            width={224}
                            height={224}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <EducatorEmblemSvg role={effectiveRole || 'Siswa IX-H'} />
                        )}
                      </div>

                      <p className="mt-4 font-mono text-xs font-semibold text-[#F5A31A] tabular-nums">
                        #{String(student.number).padStart(2, '0')}
                      </p>

                      <h3 className="mt-1 text-base sm:text-lg font-extrabold text-white leading-snug">
                        <button
                          type="button"
                          onClick={() => setQueryParams((p) => p.set('kartu', student.id))}
                          className="after:absolute after:inset-0 after:z-0 focus-visible:outline-none cursor-pointer"
                          aria-label={`Buka kartu identitas ${student.name}`}
                        >
                          {student.name}
                        </button>
                      </h3>

                      {effectiveRole && (
                        <span className="mt-2 inline-block rounded-full bg-[#F5A31A] text-[#17365D] px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                          {effectiveRole}
                        </span>
                      )}

                      {student.instagramHandle && igUrl && (
                        <a
                          href={igUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="relative z-10 mt-3 inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full bg-white/10 hover:bg-[#F5A31A] text-xs font-semibold text-white hover:text-[#17365D] transition-colors"
                        >
                          <Instagram size={13} aria-hidden="true" />
                          <span>{student.instagramHandle}</span>
                        </a>
                      )}
                    </article>
                  );
                })}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <nav
                  aria-label="Navigasi halaman anggota"
                  className="mt-10 flex flex-wrap items-center justify-center gap-2"
                >
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => goToPage(currentPage - 1)}
                    className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-white/10 text-white hover:bg-white/20 disabled:opacity-40 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ChevronLeft size={16} aria-hidden="true" />
                    <span>Prev</span>
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => goToPage(pageNum)}
                      aria-current={pageNum === currentPage ? 'page' : undefined}
                      className={`min-h-[44px] min-w-[44px] px-3 rounded-xl font-mono text-sm font-bold transition-colors cursor-pointer ${
                        pageNum === currentPage
                          ? 'bg-[#F5A31A] text-[#17365D]'
                          : 'bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      {pageNum}
                    </button>
                  ))}

                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => goToPage(currentPage + 1)}
                    className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-white/10 text-white hover:bg-white/20 disabled:opacity-40 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </section>

      {activeCardIndex !== null && (
        <Suspense fallback={null}>
          <IdentityCardDialog
            items={cardSubjects}
            activeIndex={activeCardIndex}
            settings={settings}
            onClose={() => setQueryParams((p) => p.delete('kartu'))}
            onChangeIndex={(nextIdx) => {
              const target = cardSubjects[nextIdx];
              if (target) {
                setQueryParams((p) => p.set('kartu', target.id), { replace: true });
              }
            }}
          />
        </Suspense>
      )}
    </>
  );
}
