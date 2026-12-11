import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Calendar, Newspaper, Search, User } from 'lucide-react';
import {
  formatIndonesianDate,
  getCanonicalArticleUrl,
  getPublishedCategories,
} from '../../lib/cmsLogic';
import { AppLink, useRouter } from '../../lib/router';
import type { ArticleRecord, ContentBlock, PublicSitePayload } from '../../lib/types';
import { SafeImage } from '../BrandMark';
import { InnerPageBanner, PillButton } from '../ui/ReferencePrimitives';

function renderArticleBlocks(blocks: ContentBlock[]) {
  return blocks.map((block) => {
    if (block.type === 'heading') {
      if (block.level === 3) {
        return (
          <h3 key={block.id} className="mt-8 mb-3 text-xl font-bold text-[#17365D]">
            {block.text}
          </h3>
        );
      }
      return (
        <h2 key={block.id} className="mt-10 mb-4 text-2xl font-extrabold text-[#17365D]">
          {block.text}
        </h2>
      );
    }

    if (block.type === 'list') {
      const items = (block.items ?? []).filter((i) => i.trim());
      const ListTag = block.ordered ? 'ol' : 'ul';
      return (
        <ListTag
          key={block.id}
          className={`my-5 pl-6 space-y-2 text-[#334155] leading-[1.8] ${
            block.ordered ? 'list-decimal' : 'list-disc'
          }`}
        >
          {items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ListTag>
      );
    }

    if (block.type === 'blockquote') {
      return (
        <blockquote
          key={block.id}
          className="my-7 rounded-2xl bg-[#EAF1F8] px-6 py-5 font-[var(--font-garamond)] italic text-xl text-[#17365D]"
        >
          <p>&ldquo;{block.text}&rdquo;</p>
          {block.attribution && (
            <footer className="mt-2 font-sans not-italic text-xs font-bold text-[#245A92]">
              Sumber: {block.attribution}
            </footer>
          )}
        </blockquote>
      );
    }

    if (block.type === 'image' && block.imageUrl) {
      return (
        <figure key={block.id} className="my-8">
          <div className="rounded-[24px] overflow-hidden ixh-shadow-card aspect-[16/9]">
            <img
              src={block.imageUrl}
              alt={block.imageAlt || ''}
              width={1200}
              height={675}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          {(block.imageCaption || block.imageCredit) && (
            <figcaption className="mt-2.5 text-xs text-slate-600 flex flex-wrap justify-between gap-2">
              <span>{block.imageCaption}</span>
              {block.imageCredit && <span className="font-mono">{block.imageCredit}</span>}
            </figcaption>
          )}
        </figure>
      );
    }

    return (
      <p key={block.id} className="my-5 text-[17px] text-[#334155] leading-[1.82]">
        {block.text}
      </p>
    );
  });
}

export function ArticleDetailPage({
  data,
  slug,
}: {
  data: PublicSitePayload;
  slug: string;
}) {
  const { settings, articles } = data;
  const article = articles.find((a) => a.slug === slug);

  useEffect(() => {
    if (!article) return;
    const canonical =
      article.seo.canonicalUrl || getCanonicalArticleUrl(settings.siteOrigin, article.slug);
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'NewsArticle',
      headline: article.title,
      description: article.seo.metaDescription || article.excerpt,
      datePublished: article.publishedAt,
      dateModified: article.updatedAt || article.publishedAt,
      author: {
        '@type': 'Person',
        name: article.author,
      },
      publisher: {
        '@type': 'Organization',
        name: `${settings.className} ${settings.schoolName}`,
      },
      mainEntityOfPage: canonical,
      image: article.featuredImage ? [article.featuredImage] : undefined,
    };

    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = 'ixh-article-jsonld';
    script.textContent = JSON.stringify(jsonLd);
    document.head.appendChild(script);
    return () => {
      document.getElementById('ixh-article-jsonld')?.remove();
    };
  }, [article, settings]);

  if (!article) {
    return (
      <>
        <InnerPageBanner
          title="Artikel Tidak Ditemukan"
          breadcrumbs={[
            { label: 'Berita & Pengumuman', href: '/berita' },
            { label: 'Tidak Ditemukan' },
          ]}
          backgroundImage={settings.heroSlides[0]?.imageUrl}
        />
        <section className="py-20 bg-white">
          <div className="max-w-xl mx-auto px-6 text-center">
            <h2 className="text-2xl font-extrabold text-[#17365D]">
              Halaman artikel belum tersedia atau telah diarsipkan
            </h2>
            <p className="mt-3 text-sm text-[#334155]">
              Kembali ke arsip berita untuk membaca kabar terbaru kelas IX-H.
            </p>
            <div className="mt-7">
              <PillButton href="/berita" variant="navy">
                Kembali ke Berita
              </PillButton>
            </div>
          </div>
        </section>
      </>
    );
  }

  const related = articles
    .filter((a) => a.id !== article.id && a.category === article.category)
    .slice(0, 2);

  return (
    <>
      <InnerPageBanner
        title={article.kind === 'pengumuman' ? 'Pengumuman Kelas' : 'Berita & Laporan IX-H'}
        breadcrumbs={[
          { label: 'Berita & Acara', href: '/berita' },
          { label: article.title },
        ]}
        backgroundImage={article.featuredImage || settings.heroSlides[0]?.imageUrl}
      />

      <article className="py-14 lg:py-20 bg-white">
        <div className="max-w-3xl mx-auto px-6">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="rounded-full bg-[#F5A31A] text-[#17365D] px-3.5 py-1 font-bold uppercase tracking-wider">
              {article.kind === 'pengumuman' ? 'Pengumuman' : article.category}
            </span>
            <span className="font-mono text-slate-600 inline-flex items-center gap-1.5">
              <Calendar size={14} aria-hidden="true" />
              <span>Diterbitkan {formatIndonesianDate(article.publishedAt)}</span>
            </span>
            <span className="font-mono text-slate-600 inline-flex items-center gap-1.5">
              <User size={14} aria-hidden="true" />
              <span>{article.author}</span>
            </span>
          </div>

          <h1 className="mt-5 font-[var(--font-newsreader)] text-3xl sm:text-4xl lg:text-[2.75rem] font-bold text-[#17365D] leading-[1.15]">
            {article.title}
          </h1>

          {article.excerpt && (
            <p className="mt-4 text-lg text-slate-600 leading-relaxed font-[var(--font-newsreader)]">
              {article.excerpt}
            </p>
          )}

          {article.featuredImage && (
            <figure className="mt-8">
              <div className="rounded-[28px] overflow-hidden ixh-shadow-card aspect-[16/9]">
                <img
                  src={article.featuredImage}
                  alt={article.featuredImageAlt || article.title}
                  width={1200}
                  height={675}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              {(article.featuredImageCaption || article.featuredImageCredit) && (
                <figcaption className="mt-2.5 text-xs text-slate-600 flex flex-wrap justify-between gap-2">
                  <span>{article.featuredImageCaption}</span>
                  {article.featuredImageCredit && (
                    <span className="font-mono">{article.featuredImageCredit}</span>
                  )}
                </figcaption>
              )}
            </figure>
          )}

          <div className="mt-10 font-[var(--font-newsreader)]">
            {renderArticleBlocks(article.blocks)}
          </div>

          {article.updatedAt && article.updatedAt !== article.publishedAt && (
            <p className="mt-10 pt-6 border-t border-slate-100 font-mono text-xs text-slate-600">
              Terakhir diperbarui: {formatIndonesianDate(article.updatedAt)}
            </p>
          )}

          <div className="mt-8">
            <AppLink
              href="/berita"
              className="inline-flex items-center gap-2 text-sm font-bold text-[#17365D] hover:text-[#245A92] transition-colors"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Kembali ke Daftar Berita</span>
            </AppLink>
          </div>
        </div>
      </article>

      {related.length > 0 && (
        <section className="py-14 bg-[#EAF1F8]">
          <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
            <h2 className="text-2xl font-extrabold text-[#17365D] mb-8">
              Artikel Terkait
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
              {related.map((rel) => (
                <article
                  key={rel.id}
                  className="rounded-[28px] bg-white p-6 ixh-shadow-card flex flex-col justify-between"
                >
                  <div>
                    <p className="font-mono text-xs text-slate-600">
                      {rel.category} · {formatIndonesianDate(rel.publishedAt)}
                    </p>
                    <h3 className="mt-2 text-xl font-extrabold text-[#17365D]">
                      <AppLink href={`/berita/${rel.slug}`} className="hover:text-[#245A92]">
                        {rel.title}
                      </AppLink>
                    </h3>
                    <p className="mt-2 text-sm text-[#334155] line-clamp-2">{rel.excerpt}</p>
                  </div>
                  <AppLink
                    href={`/berita/${rel.slug}`}
                    className="mt-4 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#17365D] hover:text-[#245A92]"
                  >
                    <span>Baca Artikel</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </AppLink>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}

export function NewsArchivePage({ data }: { data: PublicSitePayload }) {
  const { settings, articles } = data;
  const { search } = useRouter();

  const initialParams = useMemo(() => new URLSearchParams(search), [search]);
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(
    initialParams.get('kategori') || 'Semua',
  );
  const [selectedKind, setSelectedKind] = useState<'all' | 'berita' | 'pengumuman'>(
    initialParams.get('jenis') === 'pengumuman' ? 'pengumuman' : 'all',
  );

  useEffect(() => {
    const params = new URLSearchParams(search);
    setSelectedCategory(params.get('kategori') || 'Semua');
    setSelectedKind(params.get('jenis') === 'pengumuman' ? 'pengumuman' : 'all');
  }, [search]);

  const categories = useMemo(() => getPublishedCategories(articles), [articles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((a) => {
      if (selectedKind !== 'all' && a.kind !== selectedKind) return false;
      if (selectedCategory !== 'Semua' && a.category !== selectedCategory) return false;
      if (!q) return true;
      return `${a.title} ${a.excerpt} ${a.category} ${a.author}`.toLowerCase().includes(q);
    });
  }, [articles, query, selectedCategory, selectedKind]);

  const featured: ArticleRecord | undefined = filtered[0];
  const restArticles = filtered.slice(1);

  return (
    <>
      <InnerPageBanner
        title="Berita & Pengumuman IX-H"
        subtitle="Laporan kegiatan, prestasi, catatan belajar, dan pengumuman resmi kelas IX-H SMPN 1 Bojongsari."
        breadcrumbs={[{ label: 'Berita & Acara' }]}
        backgroundImage={settings.heroSlides[0]?.imageUrl}
      />

      <section className="py-16 lg:py-20 bg-white">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
          {articles.length === 0 ? (
            <div className="max-w-2xl mx-auto rounded-[28px] bg-[#EAF1F8] p-10 text-center">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#17365D] text-[#F5A31A] inline-flex items-center justify-center mb-5">
                <Newspaper size={28} aria-hidden="true" />
              </div>
              <h2 className="text-2xl font-extrabold text-[#17365D]">
                Belum Ada Berita atau Pengumuman Diterbitkan
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#334155] leading-relaxed">
                Artikel laporan kegiatan dan pengumuman resmi kelas IX-H akan tampil di halaman ini setelah ditulis, ditinjau fakta serta metadata SEO-nya, dan diterbitkan oleh admin melalui CMS.
              </p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <PillButton href="/agenda" variant="navy">
                  Lihat Agenda Kelas
                </PillButton>
                <PillButton href="/" variant="outline">
                  Kembali ke Beranda
                </PillButton>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
              {/* Main Column */}
              <div className="lg:col-span-8 space-y-10">
                {featured && (
                  <article className="rounded-[32px] bg-[#EAF1F8] overflow-hidden ixh-shadow-card">
                    <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
                      <div className="md:col-span-5 min-h-[240px]">
                        <SafeImage
                          src={featured.featuredImage}
                          alt={featured.featuredImageAlt || featured.title}
                          aspectClassName="h-full min-h-[240px]"
                        />
                      </div>
                      <div className="md:col-span-7 p-7 sm:p-8 flex flex-col justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2.5 text-xs">
                            <span className="rounded-full bg-[#F5A31A] text-[#17365D] px-3.5 py-1 font-bold uppercase tracking-wider">
                              {featured.kind === 'pengumuman' ? 'Pengumuman' : featured.category}
                            </span>
                            <span className="font-mono text-slate-600">
                              {formatIndonesianDate(featured.publishedAt)}
                            </span>
                          </div>
                          <h2 className="mt-4 font-[var(--font-newsreader)] text-2xl sm:text-3xl font-bold text-[#17365D] leading-tight">
                            <AppLink href={`/berita/${featured.slug}`} className="hover:text-[#3978B9]">
                              {featured.title}
                            </AppLink>
                          </h2>
                          <p className="mt-3 text-sm sm:text-base text-[#334155] leading-relaxed">
                            {featured.excerpt}
                          </p>
                        </div>
                        <div className="mt-6">
                          <PillButton href={`/berita/${featured.slug}`} variant="navy">
                            Baca Selengkapnya
                          </PillButton>
                        </div>
                      </div>
                    </div>
                  </article>
                )}

                {filtered.length === 0 ? (
                  <div className="rounded-[28px] bg-[#EAF1F8] p-8 text-center">
                    <p className="font-bold text-[#17365D]">
                      Tidak ada artikel yang sesuai dengan filter atau pencarian.
                    </p>
                  </div>
                ) : (
                  restArticles.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-7">
                      {restArticles.map((art) => (
                        <article
                          key={art.id}
                          className="rounded-[28px] bg-white overflow-hidden ixh-shadow-card border border-slate-100 flex flex-col"
                        >
                          <div className="relative aspect-[16/10]">
                            <SafeImage
                              src={art.featuredImage}
                              alt={art.featuredImageAlt || art.title}
                              aspectClassName="aspect-[16/10]"
                            />
                            <span className="absolute top-3 right-3 rounded-full bg-[#17365D] text-white px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
                              {art.kind === 'pengumuman' ? 'Pengumuman' : art.category}
                            </span>
                          </div>
                          <div className="p-6 flex-1 flex flex-col justify-between">
                            <div>
                              <p className="font-mono text-xs text-slate-600">
                                {formatIndonesianDate(art.publishedAt)} · {art.author}
                              </p>
                              <h3 className="mt-2 text-lg font-extrabold text-[#17365D] leading-snug">
                                <AppLink href={`/berita/${art.slug}`} className="hover:text-[#245A92]">
                                  {art.title}
                                </AppLink>
                              </h3>
                              <p className="mt-2 text-sm text-[#334155] line-clamp-3">
                                {art.excerpt}
                              </p>
                            </div>
                            <AppLink
                              href={`/berita/${art.slug}`}
                              className="mt-4 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#17365D] hover:text-[#245A92]"
                            >
                              <span>Baca Artikel</span>
                              <ArrowRight size={14} aria-hidden="true" />
                            </AppLink>
                          </div>
                        </article>
                      ))}
                    </div>
                  )
                )}
              </div>

              {/* Sidebar */}
              <aside className="lg:col-span-4 space-y-6">
                <div className="rounded-[28px] bg-[#EAF1F8] p-6">
                  <h2 className="text-base font-extrabold text-[#17365D] mb-3">Cari Artikel</h2>
                  <div className="relative">
                    <Search
                      size={17}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#245A92]"
                      aria-hidden="true"
                    />
                    <label htmlFor="news-search" className="sr-only">
                      Cari berita
                    </label>
                    <input
                      id="news-search"
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Kata kunci judul atau topik..."
                      className="w-full rounded-xl bg-white pl-10 pr-4 min-h-[44px] py-2.5 text-sm text-[#17365D] placeholder:text-slate-600 focus-visible:outline-2 focus-visible:outline-[#245A92]"
                    />
                  </div>
                </div>

                <div className="rounded-[28px] bg-[#EAF1F8] p-6">
                  <h2 className="text-base font-extrabold text-[#17365D] mb-3">Jenis Konten</h2>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'all', label: 'Semua' },
                      { id: 'berita', label: 'Berita' },
                      { id: 'pengumuman', label: 'Pengumuman' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedKind(opt.id as 'all' | 'berita' | 'pengumuman')}
                        aria-pressed={selectedKind === opt.id}
                        className={`px-4 min-h-[44px] rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer ${
                          selectedKind === opt.id
                            ? 'bg-[#17365D] text-white'
                            : 'bg-white text-[#17365D]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-[28px] bg-[#EAF1F8] p-6">
                  <h2 className="text-base font-extrabold text-[#17365D] mb-3">Kategori</h2>
                  <ul className="space-y-2 text-sm">
                    <li>
                      <button
                        type="button"
                        onClick={() => setSelectedCategory('Semua')}
                        aria-pressed={selectedCategory === 'Semua'}
                        className={`w-full text-left px-3.5 min-h-[44px] py-2 rounded-xl font-semibold cursor-pointer ${
                          selectedCategory === 'Semua'
                            ? 'bg-[#17365D] text-white'
                            : 'bg-white text-[#17365D] hover:bg-white/70'
                        }`}
                      >
                        Semua Kategori ({articles.length})
                      </button>
                    </li>
                    {categories.map((cat) => (
                      <li key={cat.name}>
                        <button
                          type="button"
                          onClick={() => setSelectedCategory(cat.name)}
                          aria-pressed={selectedCategory === cat.name}
                          className={`w-full text-left px-3.5 min-h-[44px] py-2 rounded-xl font-semibold flex items-center justify-between cursor-pointer ${
                            selectedCategory === cat.name
                              ? 'bg-[#17365D] text-white'
                              : 'bg-white text-[#17365D] hover:bg-white/70'
                          }`}
                        >
                          <span>{cat.name}</span>
                          <span className="font-mono text-xs opacity-75">{cat.count}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </aside>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
