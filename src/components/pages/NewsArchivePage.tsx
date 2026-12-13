import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Link2,
  List,
  Newspaper,
  Search,
  Share2,
  Tag,
  X,
} from 'lucide-react';
import {
  computeReadingMinutes,
  countDocWords,
  docHasBodyH1,
  extractDocToc,
  formatIndonesianDateTimeWib,
  formatIndonesianShortDateTimeWib,
  getArticleTipTapDoc,
  getPrevNextArticles,
  selectRelatedArticles,
} from '../../lib/articleDoc';
import {
  getCanonicalArticleUrl,
  getPublishedCategories,
  getPublishedTags,
} from '../../lib/cmsLogic';
import { AppLink, useRouter } from '../../lib/router';
import type { ArticleRecord, PublicArticleSummary, PublicSitePayload } from '../../lib/types';
import { SafeImage } from '../BrandMark';
import { ArticleBodyRenderer } from '../news/ArticleBodyRenderer';
import { PersonAvatar } from '../ui/PersonAvatar';
import { InnerPageBanner, PillButton } from '../ui/ReferencePrimitives';

const ARTICLES_PER_PAGE = 9;

function getPageNumber(search: string): number {
  const raw = new URLSearchParams(search).get('hal');
  const parsed = raw ? Number.parseInt(raw, 10) : 1;
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

function getReadingTime(article: ArticleRecord | PublicArticleSummary): number {
  if (typeof article.readingMinutes === 'number' && article.readingMinutes >= 1) {
    return article.readingMinutes;
  }
  if ('body' in article || 'blocks' in article) {
    return computeReadingMinutes(countDocWords(getArticleTipTapDoc(article)));
  }
  return 1;
}

export function NewsArchivePage({ data }: { data: PublicSitePayload }) {
  const { settings, articles } = data;
  const { search, navigate } = useRouter();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const activeCategory = params.get('kategori') || 'Semua';
  const activeTag = params.get('tag') || '';

  const [kindFilter, setKindFilter] = useState<'all' | 'berita' | 'pengumuman'>('all');
  const [query, setQuery] = useState('');

  const categories = useMemo(
    () => ['Semua', ...getPublishedCategories(articles).map((c) => c.name)],
    [articles],
  );

  const allTags = useMemo(() => getPublishedTags(articles), [articles]);

  const updateUrlParams = (mutator: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(search);
    mutator(next);
    const qs = next.toString();
    navigate(qs ? `/berita?${qs}` : '/berita', { preserveScroll: false });
  };

  const handleSelectCategory = (cat: string) => {
    updateUrlParams((next) => {
      if (cat === 'Semua') next.delete('kategori');
      else next.set('kategori', cat);
      next.delete('hal');
    });
  };

  const handleSelectTag = (tag: string) => {
    updateUrlParams((next) => {
      if (!tag || activeTag.toLowerCase() === tag.toLowerCase()) next.delete('tag');
      else next.set('tag', tag);
      next.delete('hal');
    });
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const tagLower = activeTag.trim().toLowerCase();
    return articles.filter((a) => {
      if (kindFilter !== 'all' && a.kind !== kindFilter) return false;
      if (activeCategory !== 'Semua' && a.category.toLowerCase() !== activeCategory.toLowerCase()) {
        return false;
      }
      if (tagLower) {
        const hasTag = (a.tags ?? []).some((t) => t.trim().toLowerCase() === tagLower);
        if (!hasTag) return false;
      }
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.excerpt.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        (a.authorName || a.author).toLowerCase().includes(q) ||
        (a.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [articles, kindFilter, activeCategory, activeTag, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ARTICLES_PER_PAGE));
  const currentPage = Math.min(getPageNumber(search), totalPages);
  const pagedArticles = useMemo(() => {
    const start = (currentPage - 1) * ARTICLES_PER_PAGE;
    return filtered.slice(start, start + ARTICLES_PER_PAGE);
  }, [filtered, currentPage]);

  const setPage = (pageNum: number) => {
    const clamped = Math.max(1, Math.min(totalPages, pageNum));
    updateUrlParams((next) => {
      if (clamped <= 1) next.delete('hal');
      else next.set('hal', String(clamped));
    });
  };

  const resetAllFilters = () => {
    setKindFilter('all');
    setQuery('');
    navigate('/berita', { preserveScroll: true });
  };

  const hasActiveFilter =
    kindFilter !== 'all' || activeCategory !== 'Semua' || Boolean(activeTag) || Boolean(query.trim());

  return (
    <>
      <InnerPageBanner
        title="Berita & Pengumuman IX-H"
        subtitle="Dokumentasi kegiatan, prestasi, kabar kelas, dan pengumuman resmi SMPN 1 Bojongsari kelas IX-H."
        breadcrumbs={[{ label: 'Berita & Pengumuman' }]}
        backgroundImage={settings.pageBanners?.news || settings.heroSlides[0]?.imageUrl}
      />

      <section className="py-12 lg:py-16 bg-white">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
          {/* Toolbar filter */}
          <div className="rounded-[24px] bg-[#EAF1F8] p-5 sm:p-6 space-y-4 mb-10">
            <div className="flex flex-col md:flex-row gap-4 md:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-[#245A92]"
                  aria-hidden="true"
                />
                <label htmlFor="news-search" className="sr-only">
                  Cari berita atau pengumuman
                </label>
                <input
                  id="news-search"
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (params.has('hal')) {
                      updateUrlParams((next) => next.delete('hal'));
                    }
                  }}
                  placeholder="Cari judul, topik, penulis, atau tag..."
                  className="w-full rounded-xl bg-white pl-11 pr-4 min-h-[44px] py-2.5 text-sm text-[#17365D] placeholder:text-slate-500 border border-slate-200/80 focus-visible:outline-2 focus-visible:outline-[#245A92]"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {([
                  { id: 'all', label: 'Semua' },
                  { id: 'berita', label: 'Berita' },
                  { id: 'pengumuman', label: 'Pengumuman' },
                ] as const).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={kindFilter === item.id}
                    onClick={() => {
                      setKindFilter(item.id);
                      if (params.has('hal')) {
                        updateUrlParams((next) => next.delete('hal'));
                      }
                    }}
                    className={`px-4 min-h-[44px] rounded-xl text-xs font-semibold tracking-[0.02em] transition-colors cursor-pointer ${
                      kindFilter === item.id
                        ? 'bg-[#17365D] text-white'
                        : 'bg-white text-[#17365D] border border-slate-200/80 hover:bg-[#17365D]/10'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {categories.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#17365D]/10">
                <span className="text-xs font-semibold text-slate-600 mr-1">Kategori:</span>
                {categories.map((cat) => {
                  const active = activeCategory.toLowerCase() === cat.toLowerCase();
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectCategory(cat)}
                      className={`px-3.5 min-h-[38px] rounded-full text-xs font-semibold tracking-[0.02em] transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#F5A31A] text-[#17365D]'
                          : 'bg-white text-[#334155] border border-slate-200/80 hover:border-[#245A92]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            )}

            {allTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#17365D]/10">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 mr-1">
                  <Tag size={13} aria-hidden="true" />
                  <span>Topik:</span>
                </span>
                {allTags.slice(0, 12).map((item) => {
                  const active = activeTag.toLowerCase() === item.name.toLowerCase();
                  return (
                    <button
                      key={item.name}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectTag(item.name)}
                      className={`px-3 min-h-[36px] rounded-full text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#245A92] text-white'
                          : 'bg-white/85 text-[#17365D] border border-slate-200/80 hover:border-[#245A92]'
                      }`}
                    >
                      #{item.name}
                    </button>
                  );
                })}
              </div>
            )}

            {activeTag && (
              <div className="flex items-center justify-between gap-3 pt-2 text-xs text-[#17365D]">
                <span>
                  Menampilkan artikel bertopik <strong>#{activeTag}</strong> ({filtered.length} artikel)
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectTag('')}
                  className="inline-flex items-center gap-1 font-semibold text-[#245A92] hover:underline cursor-pointer"
                >
                  <X size={13} aria-hidden="true" />
                  <span>Hapus filter topik</span>
                </button>
              </div>
            )}
          </div>

          {pagedArticles.length === 0 ? (
            <div className="max-w-2xl mx-auto rounded-[28px] bg-[#EAF1F8] p-10 text-center">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#17365D] text-[#F5A31A] inline-flex items-center justify-center mb-5">
                <Newspaper size={28} aria-hidden="true" />
              </div>
              <h2 className="text-2xl font-extrabold text-[#17365D]">
                {articles.length === 0
                  ? 'Belum ada berita atau pengumuman'
                  : 'Tidak ada artikel yang sesuai filter'}
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#334155]">
                {articles.length === 0
                  ? 'Kabar kegiatan dan pengumuman resmi kelas IX-H akan ditampilkan di sini segera setelah diterbitkan.'
                  : 'Coba ubah kata kunci pencarian atau pilih kategori lain.'}
              </p>
              {hasActiveFilter && (
                <div className="mt-6">
                  <PillButton onClick={resetAllFilters} variant="navy">
                    Atur Ulang Filter
                  </PillButton>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-8">
              {/* Artikel tunggal atau sorotan pertama halaman 1 tanpa pencarian: kartu horizontal lebar */}
              {(pagedArticles.length === 1 || (currentPage === 1 && !hasActiveFilter && pagedArticles.length >= 2)) && (() => {
                const lead = pagedArticles[0];
                const readMins = getReadingTime(lead);
                return (
                  <article className="group rounded-[28px] bg-white overflow-hidden ixh-shadow-card ixh-card-lift border border-slate-200/80 grid grid-cols-1 md:grid-cols-12">
                    <div className="relative md:col-span-7 aspect-[16/10] md:aspect-auto md:min-h-[360px] overflow-hidden">
                      <SafeImage
                        src={lead.featuredImage}
                        alt={lead.featuredImageAlt || lead.title}
                        aspectClassName="h-full w-full aspect-[16/10] md:aspect-auto"
                      />
                      <span className="absolute top-4 left-4 rounded-full bg-[#F5A31A] text-[#17365D] px-3.5 py-1 text-xs font-bold tracking-[0.02em]">
                        {lead.kind === 'pengumuman' ? 'Pengumuman' : lead.category}
                      </span>
                    </div>
                    <div className="md:col-span-5 p-6 sm:p-8 lg:p-10 flex flex-col justify-between">
                      <div>
                        <p className="text-xs font-medium text-slate-600 tabular-nums">
                          {formatIndonesianShortDateTimeWib(lead.publishedAt)} · {readMins} menit baca
                        </p>
                        <h2 className="mt-3 font-newsreader text-2xl sm:text-3xl font-bold text-[#17365D] leading-snug group-hover:text-[#245A92] transition-colors">
                          <AppLink href={`/berita/${lead.slug}`}>{lead.title}</AppLink>
                        </h2>
                        <p className="mt-3 text-sm sm:text-base text-[#334155] leading-relaxed">
                          {lead.excerpt}
                        </p>
                      </div>
                      <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
                        <span className="text-xs font-medium text-slate-600 truncate">
                          {lead.authorName || lead.author}
                        </span>
                        <AppLink
                          href={`/berita/${lead.slug}`}
                          className="inline-flex items-center gap-2 min-h-[44px] text-sm font-bold text-[#17365D] group-hover:text-[#245A92] shrink-0"
                        >
                          <span>Baca selengkapnya</span>
                          <ArrowRight size={15} aria-hidden="true" />
                        </AppLink>
                      </div>
                    </div>
                  </article>
                );
              })()}

              {/* Grid artikel lainnya */}
              {(() => {
                const usedHero =
                  pagedArticles.length === 1 || (currentPage === 1 && !hasActiveFilter && pagedArticles.length >= 2);
                const gridItems = usedHero ? pagedArticles.slice(1) : pagedArticles;
                if (gridItems.length === 0) return null;
                return (
                  <div
                    className={`grid gap-7 ${
                      gridItems.length === 1
                        ? 'grid-cols-1 max-w-2xl'
                        : gridItems.length === 2
                          ? 'grid-cols-1 md:grid-cols-2'
                          : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
                    }`}
                  >
                    {gridItems.map((art) => {
                      const readMins = getReadingTime(art);
                      return (
                        <article
                          key={art.id}
                          className="group rounded-[24px] bg-white overflow-hidden ixh-shadow-card ixh-card-lift border border-slate-200/80 flex flex-col"
                        >
                          <div className="relative aspect-[16/10] overflow-hidden">
                            <SafeImage
                              src={art.featuredImage}
                              alt={art.featuredImageAlt || art.title}
                              aspectClassName="aspect-[16/10]"
                            />
                            <span className="absolute top-3.5 right-3.5 rounded-full bg-[#17365D] text-white px-3 py-1 text-xs font-semibold tracking-[0.02em]">
                              {art.kind === 'pengumuman' ? 'Pengumuman' : art.category}
                            </span>
                          </div>
                          <div className="p-6 flex-1 flex flex-col justify-between">
                            <div>
                              <p className="text-xs font-medium text-slate-600 tabular-nums">
                                {formatIndonesianShortDateTimeWib(art.publishedAt)} · {readMins} menit baca
                              </p>
                              <h2 className="mt-2 font-newsreader text-xl font-bold text-[#17365D] leading-snug group-hover:text-[#245A92] transition-colors">
                                <AppLink href={`/berita/${art.slug}`}>{art.title}</AppLink>
                              </h2>
                              <p className="mt-2.5 text-sm text-[#334155] leading-relaxed line-clamp-3">
                                {art.excerpt}
                              </p>
                            </div>
                            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                              <span className="text-xs text-slate-600 truncate">
                                {art.authorName || art.author}
                              </span>
                              <AppLink
                                href={`/berita/${art.slug}`}
                                className="inline-flex items-center gap-1.5 text-sm font-bold text-[#17365D] group-hover:text-[#245A92] shrink-0"
                              >
                                <span>Baca</span>
                                <ArrowRight size={14} aria-hidden="true" />
                              </AppLink>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                );
              })()}

              {/* Paginasi */}
              {totalPages > 1 && (
                <nav
                  aria-label="Navigasi halaman berita"
                  className="pt-4 flex flex-wrap items-center justify-center gap-2"
                >
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setPage(currentPage - 1)}
                    className="min-h-[44px] min-w-[44px] px-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#17365D] hover:bg-[#EAF1F8] disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ChevronLeft size={16} aria-hidden="true" />
                    <span>Sebelumnya</span>
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
                    const active = pageNum === currentPage;
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setPage(pageNum)}
                        aria-current={active ? 'page' : undefined}
                        className={`min-h-[44px] min-w-[44px] px-3.5 rounded-xl font-mono text-sm font-bold tabular-nums transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#17365D] text-white'
                            : 'border border-slate-200 bg-white text-[#17365D] hover:bg-[#EAF1F8]'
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
                    className="min-h-[44px] min-w-[44px] px-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#17365D] hover:bg-[#EAF1F8] disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Berikutnya</span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </nav>
              )}
            </div>
          )}
        </div>
      </section>
    </>
  );
}

function ShareBar({ title, url, compact = false }: { title: string; url: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const encodedUrl = encodeURIComponent(url);
  const encodedText = encodeURIComponent(`${title} — ${url}`);
  const encodedTitle = encodeURIComponent(title);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Abaikan bila clipboard tidak tersedia
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({ title, url });
    } catch {
      // Pengguna membatalkan share sheet
    }
  };

  const links = [
    {
      name: 'WhatsApp',
      href: `https://wa.me/?text=${encodedText}`,
      primary: true,
    },
    {
      name: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
      primary: false,
    },
    {
      name: 'X',
      href: `https://x.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`,
      primary: false,
    },
    {
      name: 'Telegram',
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`,
      primary: false,
    },
  ];

  return (
    <div
      className={`flex flex-wrap items-center gap-2 print:hidden ${compact ? '' : 'py-3 border-y border-slate-200/80'}`}
      aria-label="Bagikan artikel"
    >
      <span className="text-xs font-semibold text-slate-600 mr-1">Bagikan:</span>
      {links.map((item) => (
        <a
          key={item.name}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center justify-center min-h-[40px] px-3.5 rounded-full text-xs font-semibold transition-colors ${
            item.primary
              ? 'bg-[#17365D] hover:bg-[#245A92] text-white'
              : 'bg-[#EAF1F8] hover:bg-[#17365D] text-[#17365D] hover:text-white'
          }`}
        >
          {item.name}
        </a>
      ))}
      <button
        type="button"
        onClick={() => void handleCopy()}
        className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full border border-slate-200 bg-white hover:bg-[#EAF1F8] text-xs font-semibold text-[#17365D] transition-colors cursor-pointer"
      >
        {copied ? <Check size={14} aria-hidden="true" /> : <Link2 size={14} aria-hidden="true" />}
        <span>{copied ? 'Tersalin' : 'Salin tautan'}</span>
      </button>
      {canNativeShare && (
        <button
          type="button"
          onClick={() => void handleNativeShare()}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full border border-slate-200 bg-white hover:bg-[#EAF1F8] text-xs font-semibold text-[#17365D] transition-colors cursor-pointer"
        >
          <Share2 size={14} aria-hidden="true" />
          <span>Lainnya</span>
        </button>
      )}
    </div>
  );
}

interface ArticleDetailPageProps {
  slug: string;
  data: PublicSitePayload;
  previewArticle?: ArticleRecord;
  isPreview?: boolean;
}

export function ArticleDetailPage({
  slug,
  data,
  previewArticle,
  isPreview = false,
}: ArticleDetailPageProps) {
  const { settings, articles } = data;
  const [detailState, setDetailState] = useState<{
    slug: string;
    article: ArticleRecord | null;
    loading: boolean;
    notFound: boolean;
  }>(() => ({
    slug,
    article: previewArticle ?? null,
    loading: !isPreview && !previewArticle,
    notFound: false,
  }));

  useEffect(() => {
    if (isPreview) return;
    if (previewArticle) {
      setDetailState({ slug, article: previewArticle, loading: false, notFound: false });
      return;
    }
    const controller = new AbortController();
    setDetailState({
      slug,
      article: null,
      loading: true,
      notFound: false,
    });
    fetch(`/api/public/articles/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 404) {
          setDetailState({ slug, article: null, loading: false, notFound: true });
          return;
        }
        if (!res.ok) {
          throw new Error('Gagal memuat detail artikel.');
        }
        const payload = (await res.json()) as { article: ArticleRecord };
        setDetailState({ slug, article: payload.article, loading: false, notFound: false });
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setDetailState({ slug, article: null, loading: false, notFound: true });
      });
    return () => controller.abort();
  }, [slug, isPreview, previewArticle]);

  const article = isPreview
    ? previewArticle
    : detailState.slug === slug
      ? detailState.article
      : null;
  const isLoadingDetail = !isPreview && (detailState.slug !== slug || detailState.loading);
  const articleRef = useRef<HTMLElement | null>(null);
  const [readProgress, setReadProgress] = useState(0);
  const [tocOpen, setTocOpen] = useState(false);

  const doc = useMemo(() => (article ? getArticleTipTapDoc(article) : null), [article]);
  const toc = useMemo(() => extractDocToc(doc), [doc]);
  const hasBodyH1 = useMemo(() => docHasBodyH1(doc), [doc]);

  useEffect(() => {
    if (isPreview || !article) return;
    const onScroll = () => {
      const el = articleRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = Math.max(1, el.offsetHeight - window.innerHeight * 0.65);
      const passed = Math.max(0, -rect.top);
      setReadProgress(Math.min(100, Math.round((passed / total) * 100)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [article, isPreview]);

  if (isLoadingDetail) {
    return (
      <div className="bg-white">
        <div className="max-w-[780px] mx-auto px-5 sm:px-6 pt-8 sm:pt-12 pb-16 space-y-5">
          <div className="w-40 h-4 rounded bg-slate-200 ixh-skeleton-pulse" />
          <div className="w-28 h-6 rounded-full bg-slate-200 ixh-skeleton-pulse" />
          <div className="w-full h-11 rounded-2xl bg-slate-200 ixh-skeleton-pulse" />
          <div className="w-5/6 h-6 rounded-xl bg-slate-100 ixh-skeleton-pulse" />
          <div className="aspect-video w-full rounded-2xl bg-slate-200 ixh-skeleton-pulse" />
          <div className="space-y-3 pt-4">
            <div className="w-full h-4 rounded bg-slate-100 ixh-skeleton-pulse" />
            <div className="w-11/12 h-4 rounded bg-slate-100 ixh-skeleton-pulse" />
            <div className="w-4/5 h-4 rounded bg-slate-100 ixh-skeleton-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (!article) {
    return (
      <section className="py-20 bg-[#EAF1F8]">
        <div className="max-w-xl mx-auto px-6 text-center rounded-[28px] bg-white p-10 ixh-shadow-card">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-[#245A92]">
            404: Artikel tidak ditemukan
          </p>
          <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold text-[#17365D]">
            Berita tidak tersedia
          </h1>
          <p className="mt-3 text-sm sm:text-base text-[#334155]">
            Artikel yang Anda cari mungkin belum dipublikasikan, sudah diarsipkan, atau tautannya berubah.
          </p>
          <div className="mt-7">
            <PillButton href="/berita" variant="navy">
              Kembali ke Arsip Berita
            </PillButton>
          </div>
        </div>
      </section>
    );
  }

  const origin = settings.siteOrigin.replace(/\/+$/, '');
  const canonical =
    article.seo?.canonicalUrl?.trim() || getCanonicalArticleUrl(origin, article.slug || 'pratinjau');
  const authorDisplay = (article.authorName || article.author || 'Tim Redaksi IX-H').trim();
  const editorDisplay = (article.editorName || '').trim();
  const photographerDisplay = (article.photographer || '').trim();
  const readingMinutes = getReadingTime(article);

  const pubTime = new Date(article.publishedAt).getTime();
  const updTime = new Date(article.updatedAt).getTime();
  const showUpdated =
    Number.isFinite(pubTime) && Number.isFinite(updTime) && updTime - pubTime > 60_000;

  const tags = (article.tags ?? []).map((t) => t.trim()).filter(Boolean);
  const related = isPreview ? [] : selectRelatedArticles(article, articles, 3);
  const { prev, next } = isPreview ? { prev: null, next: null } : getPrevNextArticles(article, articles);

  return (
    <div className="bg-white">
      {/* Reading progress bar tipis di bawah top bar */}
      {!isPreview && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 h-[3px] z-50 bg-transparent pointer-events-none print:hidden"
        >
          <div
            className="h-full bg-[#F5A31A] transition-[width] duration-100"
            style={{ width: `${readProgress}%` }}
          />
        </div>
      )}

      <article ref={articleRef} className="max-w-[780px] mx-auto px-5 sm:px-6 pt-6 sm:pt-10 pb-14">

        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="text-xs sm:text-[13px] text-slate-600 mb-5 print:hidden">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <AppLink href="/" className="hover:text-[#17365D] hover:underline">
                Beranda
              </AppLink>
            </li>
            <li aria-hidden="true" className="text-slate-400">›</li>
            <li>
              <AppLink href="/berita" className="hover:text-[#17365D] hover:underline">
                Berita
              </AppLink>
            </li>
            <li aria-hidden="true" className="text-slate-400">›</li>
            <li className="text-[#17365D] font-semibold truncate max-w-[240px] sm:max-w-[380px]" aria-current="page">
              {article.title || 'Pratinjau Artikel'}
            </li>
          </ol>
        </nav>

        {/* Peringatan H1 ganda hanya di mode pratinjau admin */}
        {isPreview && hasBodyH1 && (
          <div className="mb-5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs sm:text-sm text-amber-900 flex items-start gap-2.5">
            <AlertTriangle size={17} className="text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Ditemukan <strong>Heading 1 (H1)</strong> di dalam isi artikel. Pada halaman publik, H1 di badan artikel dirender sebagai <code>&lt;h2&gt;</code> agar tetap menjaga satu judul utama <code>&lt;h1&gt;</code>.
            </span>
          </div>
        )}

        {/* Kategori & jenis */}
        <div className="flex flex-wrap items-center gap-2 mb-3.5">
          {isPreview ? (
            <span className="inline-block rounded-full bg-[#F5A31A] text-[#17365D] px-3.5 py-1 text-xs font-bold tracking-[0.02em]">
              {article.category || 'Umum'}
            </span>
          ) : (
            <AppLink
              href={`/berita?kategori=${encodeURIComponent(article.category)}`}
              className="inline-block rounded-full bg-[#F5A31A] hover:bg-[#e5940d] text-[#17365D] px-3.5 py-1 text-xs font-bold tracking-[0.02em] transition-colors"
            >
              {article.category}
            </AppLink>
          )}
          {article.kind === 'pengumuman' && (
            <span className="inline-block rounded-full bg-[#17365D] text-white px-3 py-1 text-xs font-semibold tracking-[0.02em]">
              Pengumuman
            </span>
          )}
        </div>

        {/* Judul utama (satu-satunya <h1> di halaman artikel) */}
        <h1 className="font-newsreader font-bold text-[#17365D] leading-[1.15] tracking-[-0.015em] text-[clamp(1.9rem,4.5vw,2.9rem)]">
          {article.title || '(Judul artikel belum diisi)'}
        </h1>

        {/* Lead / dek */}
        {article.excerpt.trim() && (
          <p className="mt-4 font-newsreader text-lg sm:text-[1.3rem] text-slate-700 leading-[1.55]">
            {article.excerpt}
          </p>
        )}

        {/* Byline editorial */}
        <div className="mt-5 mb-5 text-[13px] sm:text-sm text-slate-600 space-y-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>
              Penulis: <strong className="text-[#17365D] font-semibold">{authorDisplay}</strong>
            </span>
            {editorDisplay && (
              <>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span>
                  Editor: <strong className="text-[#17365D] font-semibold">{editorDisplay}</strong>
                </span>
              </>
            )}
            {photographerDisplay && (
              <>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span>
                  Foto: <strong className="text-[#17365D] font-semibold">{photographerDisplay}</strong>
                </span>
              </>
            )}
          </p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums text-slate-600">
            <time dateTime={article.publishedAt}>
              {formatIndonesianDateTimeWib(article.publishedAt)}
            </time>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span>{readingMinutes} menit baca</span>
            {showUpdated && (
              <>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span className="text-slate-500">
                  Diperbarui {formatIndonesianShortDateTimeWib(article.updatedAt)}
                </span>
              </>
            )}
          </p>
        </div>

        {/* Share bar atas */}
        <ShareBar title={article.title} url={canonical} />

        {/* Foto utama */}
        {article.featuredImage && (
          <figure className="mt-7 mb-8">
            <div className="aspect-video rounded-2xl overflow-hidden bg-[#EAF1F8] border border-slate-200/80">
              <img
                src={article.featuredImage}
                alt={article.featuredImageAlt || article.title}
                loading="eager"
                fetchPriority="high"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover block"
              />
            </div>
            {(article.featuredImageCaption || article.featuredImageCredit) && (
              <figcaption className="mt-2.5 text-[13px] text-slate-600 leading-snug">
                {article.featuredImageCaption}
                {article.featuredImageCaption && article.featuredImageCredit ? ' — ' : ''}
                {article.featuredImageCredit && (
                  <span className="text-slate-500">Foto: {article.featuredImageCredit}</span>
                )}
              </figcaption>
            )}
          </figure>
        )}

        {/* Daftar Isi otomatis (collapsible, muncul jika >= 4 heading) */}
        {toc.length >= 4 && (
          <nav
            aria-label="Daftar isi artikel"
            className="my-7 max-w-[68ch] mx-auto rounded-2xl border border-slate-200 bg-[#EAF1F8]/60 px-5 py-3.5 print:hidden"
          >
            <button
              type="button"
              onClick={() => setTocOpen((v) => !v)}
              aria-expanded={tocOpen}
              className="w-full flex items-center justify-between gap-3 min-h-[40px] text-sm font-extrabold text-[#17365D] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <List size={16} className="text-[#245A92]" aria-hidden="true" />
                <span>Daftar Isi ({toc.length} bagian)</span>
              </span>
              {tocOpen ? <ChevronUp size={17} aria-hidden="true" /> : <ChevronDown size={17} aria-hidden="true" />}
            </button>
            {tocOpen && (
              <ol className="mt-3 pt-3 border-t border-[#17365D]/10 space-y-2 text-sm">
                {toc.map((item) => (
                  <li
                    key={item.id}
                    className={item.level === 3 ? 'pl-4' : item.level === 4 ? 'pl-8' : ''}
                  >
                    <a
                      href={`#${item.id}`}
                      className="text-[#17365D] hover:text-[#245A92] hover:underline leading-snug inline-block"
                    >
                      {item.text}
                    </a>
                  </li>
                ))}
              </ol>
            )}
          </nav>
        )}

        {/* Badan artikel */}
        <div className="ixh-prose max-w-[68ch] mx-auto mt-7">
          <ArticleBodyRenderer article={article} />
        </div>

        {/* Tag topik */}
        {tags.length > 0 && (
          <div className="mt-10 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 mr-1">
              <Tag size={14} aria-hidden="true" />
              <span>Topik:</span>
            </span>
            {tags.map((tag) =>
              isPreview ? (
                <span
                  key={tag}
                  className="px-3.5 py-1.5 rounded-full bg-[#EAF1F8] text-[#17365D] text-xs font-semibold"
                >
                  #{tag}
                </span>
              ) : (
                <AppLink
                  key={tag}
                  href={`/berita?tag=${encodeURIComponent(tag)}`}
                  className="inline-flex items-center min-h-[38px] px-3.5 rounded-full bg-[#EAF1F8] hover:bg-[#17365D] text-[#17365D] hover:text-white text-xs font-semibold transition-colors"
                >
                  #{tag}
                </AppLink>
              ),
            )}
          </div>
        )}

        {/* Kotak penulis */}
        <div className="mt-8 rounded-2xl bg-[#EAF1F8] p-5 sm:p-6 flex items-center gap-4">
          <PersonAvatar name={authorDisplay} sizeClassName="w-14 h-14" textClassName="text-base" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#245A92]">Ditulis oleh</p>
            <p className="text-base font-extrabold text-[#17365D]">{authorDisplay}</p>
            <p className="text-sm text-slate-600">
              Redaksi Kelas {settings.className} {settings.schoolName} ({settings.schoolShortName})
            </p>
          </div>
        </div>

        {/* Share bar bawah + kembali */}
        <div className="mt-8 pt-6 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
          <ShareBar title={article.title} url={canonical} compact />
          {!isPreview && (
            <AppLink
              href="/berita"
              className="inline-flex items-center gap-2 min-h-[44px] text-sm font-bold text-[#17365D] hover:text-[#245A92] shrink-0"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Semua berita</span>
            </AppLink>
          )}
        </div>

        {/* Navigasi Sebelumnya / Berikutnya */}
        {!isPreview && (prev || next) && (
          <nav
            aria-label="Navigasi antarartikel"
            className="mt-8 pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 print:hidden"
          >
            {prev ? (
              <AppLink
                href={`/berita/${prev.slug}`}
                className="group rounded-2xl border border-slate-200 hover:border-[#245A92] p-4 transition-colors text-left"
              >
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#245A92]">
                  <ArrowLeft size={13} aria-hidden="true" />
                  <span>Artikel sebelumnya</span>
                </span>
                <p className="mt-1.5 font-newsreader text-base font-bold text-[#17365D] group-hover:text-[#245A92] line-clamp-2">
                  {prev.title}
                </p>
              </AppLink>
            ) : (
              <div />
            )}
            {next && (
              <AppLink
                href={`/berita/${next.slug}`}
                className="group rounded-2xl border border-slate-200 hover:border-[#245A92] p-4 transition-colors sm:text-right"
              >
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#245A92]">
                  <span>Artikel berikutnya</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </span>
                <p className="mt-1.5 font-newsreader text-base font-bold text-[#17365D] group-hover:text-[#245A92] line-clamp-2">
                  {next.title}
                </p>
              </AppLink>
            )}
          </nav>
        )}
      </article>

      {/* Artikel Terkait */}
      {!isPreview && related.length > 0 && (
        <section className="py-12 lg:py-16 bg-[#EAF1F8] border-t border-slate-200/80 print:hidden">
          <div className="max-w-[1080px] mx-auto px-6">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#17365D] mb-7">
              Artikel Terkait
            </h2>
            <div
              className={`grid gap-6 ${
                related.length === 1
                  ? 'grid-cols-1 max-w-md'
                  : related.length === 2
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {related.map((item) => (
                <article
                  key={item.id}
                  className="group rounded-2xl bg-white overflow-hidden border border-slate-200/80 ixh-shadow-card flex flex-col"
                >
                  <div className="relative aspect-[16/10] overflow-hidden">
                    <SafeImage
                      src={item.featuredImage}
                      alt={item.featuredImageAlt || item.title}
                      aspectClassName="aspect-[16/10]"
                    />
                    <span className="absolute top-3 left-3 rounded-full bg-[#17365D] text-white px-2.5 py-0.5 text-xs font-semibold">
                      {item.category}
                    </span>
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-xs text-slate-600 tabular-nums">
                        {formatIndonesianShortDateTimeWib(item.publishedAt)}
                      </p>
                      <h3 className="mt-1.5 font-newsreader text-lg font-bold text-[#17365D] leading-snug group-hover:text-[#245A92] line-clamp-2">
                        <AppLink href={`/berita/${item.slug}`}>{item.title}</AppLink>
                      </h3>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
