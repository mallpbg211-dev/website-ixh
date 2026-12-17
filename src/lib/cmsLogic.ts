import type {
  ArticleRecord,
  ClassOfficerRecord,
  ComputedStats,
  EventRecord,
  GalleryItemRecord,
  GuestbookMessage,
  PageBannerKey,
  PublicArticleSummary,
  SeoPreflightCheck,
  SiteSettings,
  SocialShowcaseConfig,
  StudentRecord,
} from './types';
import {
  collectDocImages,
  collectDocLinks,
  computeReadingMinutes,
  countDocWords,
  docHasBodyH1,
  getArticleTipTapDoc,
  isValidArticleLinkHref,
} from './articleDoc';
import { getGalleryMediaType, isValidLocalPosterUrl } from './videoUtils';

export * from './videoUtils';

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function hasSlugCollision(
  slug: string,
  articles: Pick<ArticleRecord, 'id' | 'slug'>[],
  excludeId?: string,
): boolean {
  const normalized = slugify(slug);
  if (!normalized) return false;
  return articles.some((a) => a.id !== excludeId && slugify(a.slug) === normalized);
}

export function isArticlePubliclyVisible(
  article: Pick<PublicArticleSummary, 'status' | 'scheduledFor'>,
  now: Date = new Date(),
): boolean {
  if (article.status === 'published') return true;
  if (article.status === 'scheduled' && article.scheduledFor) {
    const sched = new Date(article.scheduledFor);
    return !Number.isNaN(sched.getTime()) && sched.getTime() <= now.getTime();
  }
  return false;
}

export function toPublicArticleSummary(article: ArticleRecord): PublicArticleSummary {
  const readingMinutes =
    typeof article.readingMinutes === 'number' && article.readingMinutes >= 1
      ? article.readingMinutes
      : computeReadingMinutes(countDocWords(getArticleTipTapDoc(article)));
  const {
    body: _body,
    blocks: _blocks,
    legacyBlocksBackup: _legacy,
    revisions: _revisions,
    ...rest
  } = article;
  return {
    ...rest,
    readingMinutes,
  };
}

export function getCanonicalArticleUrl(origin: string, slug: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanSlug = slugify(slug);
  return `${cleanOrigin}/berita/${cleanSlug}`;
}

export function getCanonicalPublicUrl(origin: string, relativePath: string): string {
  const cleanOrigin = (origin || 'https://ixh-hub.my.id').trim().replace(/\/+$/, '');
  const cleanRel = relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
  return `${cleanOrigin}${cleanRel}`;
}

export function runArticleSeoPreflight(
  article: ArticleRecord,
  allArticles: ArticleRecord[],
  origin: string,
): SeoPreflightCheck[] {
  const checks: SeoPreflightCheck[] = [];

  const trimmedTitle = article.title.trim();
  const titleLen = trimmedTitle.length;
  const titleStatus: SeoPreflightCheck['status'] =
    titleLen < 5 ? 'fail' : titleLen < 20 || titleLen > 90 ? 'warn' : 'pass';
  checks.push({
    id: 'title',
    label: 'Judul artikel tersedia dan ideal (20–90 karakter)',
    status: titleStatus,
    detail:
      titleLen < 5
        ? 'Judul masih kosong atau terlalu singkat.'
        : titleStatus === 'warn'
          ? `Panjang judul ${titleLen} karakter (disarankan 20–90 karakter).`
          : `"${trimmedTitle}" (${titleLen} karakter)`,
    critical: titleLen < 5,
  });

  const excerptTrimmed = article.excerpt.trim();
  checks.push({
    id: 'excerpt',
    label: 'Ringkasan / lead artikel terisi',
    status: excerptTrimmed.length >= 20 ? 'pass' : 'warn',
    detail:
      excerptTrimmed.length >= 20
        ? `${excerptTrimmed.length} karakter.`
        : 'Tambahkan ringkasan singkat (minimal 20 karakter) untuk lead berita dan pratinjau tautan.',
    critical: false,
  });

  const doc = getArticleTipTapDoc(article);
  const bodyWords = article.body ? countDocWords(article.body) : 0;
  const bodyHasMedia = article.body
    ? collectDocImages(article.body).length > 0 ||
      doc.content.some((n) =>
        ['youtube', 'table', 'fileAttachment', 'photoGallery', 'readAlso', 'pullQuote'].includes(n.type),
      )
    : false;
  const nonEmptyBlocks = (article.blocks ?? []).filter((b) => {
    if (b.type === 'list') return (b.items?.filter((i) => i.trim()).length ?? 0) > 0;
    if (b.type === 'image') return Boolean(b.imageUrl?.trim());
    return Boolean(b.text?.trim());
  });
  const bodyHasContent = article.body ? bodyWords > 0 || bodyHasMedia : nonEmptyBlocks.length > 0;
  checks.push({
    id: 'body',
    label: 'Isi artikel tidak kosong',
    status: bodyHasContent ? 'pass' : 'fail',
    detail: bodyHasContent
      ? article.body
        ? `${bodyWords} kata pada isi artikel.`
        : `${nonEmptyBlocks.length} blok konten terisi.`
      : 'Tambahkan minimal satu paragraf atau konten utama.',
    critical: true,
  });

  if (docHasBodyH1(doc)) {
    checks.push({
      id: 'body-h1',
      label: 'Struktur heading artikel tanpa H1 ganda',
      status: 'warn',
      detail:
        'Terdeteksi Heading 1 (H1) di dalam isi artikel. Halaman sudah memakai H1 untuk judul; saat tampil publik akan dirender sebagai H2. Disarankan memakai H2–H4.',
      critical: false,
    });
  }

  const authorDisplay = (article.authorName || article.author || '').trim();
  const hasMeta = Boolean(article.category.trim()) && Boolean(authorDisplay);
  checks.push({
    id: 'category-author',
    label: 'Kategori, jenis konten, dan penulis terisi',
    status: hasMeta ? 'pass' : 'fail',
    detail: hasMeta
      ? `${article.kind === 'pengumuman' ? 'Pengumuman' : 'Berita'} · ${article.category} · ${authorDisplay}`
      : 'Lengkapi kategori dan nama penulis.',
    critical: true,
  });

  const slugClean = slugify(article.slug);
  const collision = hasSlugCollision(slugClean, allArticles, article.id);
  checks.push({
    id: 'slug',
    label: 'Slug unik dan bersih',
    status: !slugClean ? 'fail' : collision ? 'fail' : 'pass',
    detail: !slugClean
      ? 'Slug tidak boleh kosong.'
      : collision
        ? `Slug "${slugClean}" sudah dipakai artikel lain.`
        : `/berita/${slugClean}`,
    critical: true,
  });

  const validDate = !Number.isNaN(new Date(article.publishedAt).getTime());
  checks.push({
    id: 'date',
    label: 'Tanggal dan jam publikasi valid',
    status: validDate ? 'pass' : 'fail',
    detail: validDate ? article.publishedAt : 'Format tanggal publikasi tidak valid.',
    critical: true,
  });

  const hasFeatured = Boolean(article.featuredImage?.trim());
  const featuredAltOk = !hasFeatured || Boolean(article.featuredImageAlt?.trim());
  const inlineImages = article.body
    ? collectDocImages(article.body)
    : (article.blocks ?? [])
        .filter((b) => b.type === 'image' && b.imageUrl?.trim())
        .map((b) => ({ src: b.imageUrl ?? '', alt: (b.imageAlt ?? '').trim() }));
  const inlineAltOk = inlineImages.every((img) => Boolean(img.alt.trim()));
  checks.push({
    id: 'alt-text',
    label: 'Alt text gambar tersedia',
    status: featuredAltOk && inlineAltOk ? (hasFeatured ? 'pass' : 'warn') : 'fail',
    detail:
      !featuredAltOk || !inlineAltOk
        ? 'Ada gambar utama atau gambar di dalam artikel yang belum memiliki alt text deskriptif.'
        : hasFeatured
          ? 'Gambar utama dan seluruh gambar artikel memiliki alt text.'
          : 'Artikel tidak memiliki gambar utama (opsional, namun disarankan).',
    critical: !featuredAltOk || !inlineAltOk,
  });

  const docLinks = article.body ? collectDocLinks(article.body) : [];
  const brokenLinks = docLinks.filter((href) => !isValidArticleLinkHref(href));
  if (docLinks.length > 0) {
    checks.push({
      id: 'links',
      label: 'Seluruh tautan di dalam artikel valid',
      status: brokenLinks.length === 0 ? 'pass' : 'fail',
      detail:
        brokenLinks.length === 0
          ? `${docLinks.length} tautan terverifikasi aman.`
          : `Ditemukan ${brokenLinks.length} tautan tidak valid atau berisiko.`,
      critical: brokenLinks.length > 0,
    });
  }

  const seoTitleLen = (article.seo.seoTitle || article.title).trim().length;
  const metaDescLen = (article.seo.metaDescription || article.excerpt).trim().length;
  const seoMetaOk = seoTitleLen > 0 && metaDescLen >= 40;
  checks.push({
    id: 'seo-meta',
    label: 'SEO title dan meta description ditinjau',
    status: seoMetaOk ? 'pass' : 'warn',
    detail: `SEO Title ${seoTitleLen} karakter · Meta Description ${metaDescLen} karakter.`,
    critical: false,
  });

  const expectedCanonical = getCanonicalArticleUrl(origin, slugClean || article.slug);
  const actualCanonical = (article.seo.canonicalUrl || expectedCanonical).trim();
  const canonicalMatch = actualCanonical.startsWith(origin.replace(/\/+$/, ''));
  checks.push({
    id: 'canonical',
    label: 'Canonical URL mengarah ke domain resmi',
    status: canonicalMatch ? 'pass' : 'warn',
    detail: actualCanonical,
    critical: false,
  });

  checks.push({
    id: 'noindex',
    label: 'Artikel tidak ditandai noindex secara tidak sengaja',
    status: article.seo.noIndex ? 'warn' : 'pass',
    detail: article.seo.noIndex
      ? 'Peringatan: Artikel ini ditandai noindex dan tidak akan masuk sitemap publik.'
      : 'Status pengindeksan: index (normal untuk halaman publik).',
    critical: false,
  });

  const wordCount = countArticleWords(article);
  checks.push({
    id: 'completeness',
    label: 'Kelengkapan isi & panduan editorial',
    status: wordCount >= 40 ? 'pass' : 'warn',
    detail:
      wordCount >= 40
        ? `Sekitar ${wordCount} kata. Pastikan fakta, tanggal, dan keterangan foto sudah sesuai.`
        : `Baru sekitar ${wordCount} kata. Pertimbangkan menambah konteks kegiatan (apa, kapan, di mana, siapa).`,
    critical: false,
  });

  return checks;
}

export function countArticleWords(article: ArticleRecord): number {
  const headerWords = `${article.title} ${article.excerpt}`
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  if (article.body && article.body.type === 'doc') {
    return headerWords + countDocWords(article.body);
  }
  const parts: string[] = [];
  for (const b of article.blocks) {
    if (b.text) parts.push(b.text);
    if (b.items) parts.push(b.items.join(' '));
  }
  const legacyWords = parts
    .join(' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return headerWords + legacyWords;
}

export function computePublicStats(params: {
  settings: SiteSettings;
  structure: ClassOfficerRecord[];
  gallery: GalleryItemRecord[];
  articles: PublicArticleSummary[];
  events: EventRecord[];
  now?: Date;
}): ComputedStats {
  const now = params.now ?? new Date();
  const publishedArticles = params.articles.filter((a) => isArticlePubliclyVisible(a, now)).length;
  const publishedEvents = params.events.filter((e) => e.publishStatus === 'published').length;
  const publishedGalleryPhotos = params.gallery.filter(
    (g) => g.published && getGalleryMediaType(g) === 'photo',
  ).length;
  const publishedOfficers = params.structure.filter((s) => s.published).length;

  return {
    students: params.settings.studentCount,
    officers: publishedOfficers,
    galleryPhotos: publishedGalleryPhotos,
    articlesAndEvents: publishedArticles + publishedEvents,
  };
}

export function getApprovedGuestbook(messages: GuestbookMessage[]): GuestbookMessage[] {
  return messages
    .filter((m) => m.status === 'approved')
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function getPublishedCategories(
  articles: PublicArticleSummary[],
  now: Date = new Date(),
): Array<{ name: string; count: number }> {
  const map = new Map<string, number>();
  for (const article of articles) {
    if (!isArticlePubliclyVisible(article, now)) continue;
    const cat = article.category.trim();
    if (!cat) continue;
    map.set(cat, (map.get(cat) ?? 0) + 1);
  }
  return Array.from(map.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'id'));
}

export function getPublishedTags(
  articles: PublicArticleSummary[],
  now: Date = new Date(),
): Array<{ name: string; count: number }> {
  const map = new Map<string, { name: string; count: number }>();
  for (const article of articles) {
    if (!isArticlePubliclyVisible(article, now)) continue;
    for (const rawTag of article.tags ?? []) {
      const clean = rawTag.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      const prev = map.get(key);
      if (prev) prev.count += 1;
      else map.set(key, { name: clean, count: 1 });
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'id'),
  );
}

export function buildSitemapXml(params: {
  origin: string;
  articles: PublicArticleSummary[];
  now?: Date;
}): string {
  const cleanOrigin = params.origin.replace(/\/+$/, '');
  const now = params.now ?? new Date();
  const staticRoutes = [
    '/',
    '/tentang-kami',
    '/anggota',
    '/struktur',
    '/galeri',
    '/berita',
    '/agenda',
    '/buku-tamu',
  ];

  const urls: Array<{ loc: string; lastmod?: string }> = staticRoutes.map((route) => ({
    loc: `${cleanOrigin}${route}`,
  }));

  for (const article of params.articles) {
    if (!isArticlePubliclyVisible(article, now)) continue;
    if (article.seo.noIndex) continue;
    urls.push({
      loc: getCanonicalArticleUrl(cleanOrigin, article.slug),
      lastmod: (article.updatedAt || article.publishedAt).slice(0, 10),
    });
  }

  const itemsXml = urls
    .map((u) => {
      const lastmodTag = u.lastmod ? `\n    <lastmod>${escapeXml(u.lastmod)}</lastmod>` : '';
      return `  <url>\n    <loc>${escapeXml(u.loc)}</loc>${lastmodTag}\n  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${itemsXml}\n</urlset>\n`;
}

export function buildRobotsTxt(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/admin',
    '',
    `Sitemap: ${cleanOrigin}/sitemap.xml`,
    '',
  ].join('\n');
}

export function escapeXml(value: string | undefined | null): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function formatIndonesianDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatShortBadgeDate(isoDate: string): { day: string; month: string } {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return { day: '--', month: '---' };
  const day = String(date.getDate()).padStart(2, '0');
  const month = new Intl.DateTimeFormat('id-ID', { month: 'short' }).format(date).toUpperCase();
  return { day, month };
}

export interface SearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  kind: 'Halaman' | 'Berita' | 'Agenda' | 'Siswa' | 'Pengurus';
  href: string;
}

export function searchSiteContent(
  query: string,
  data: {
    articles: PublicArticleSummary[];
    events: EventRecord[];
    students: StudentRecord[];
    structure: ClassOfficerRecord[];
  },
): SearchResultItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const results: SearchResultItem[] = [];
  const staticPages: SearchResultItem[] = [
    { id: 'page-home', title: 'Beranda IX-H', subtitle: 'Halaman utama kelas IX-H SMPN 1 Bojongsari', kind: 'Halaman', href: '/' },
    { id: 'page-about', title: 'Tentang Kami: Visi, Misi & Nilai Kelas', subtitle: 'Profil resmi kelas IX-H periode 2024/2027', kind: 'Halaman', href: '/tentang-kami' },
    { id: 'page-students', title: 'Anggota', subtitle: 'Direktori resmi siswa IX-H SMPN 1 Bojongsari', kind: 'Halaman', href: '/anggota' },
    { id: 'page-structure', title: 'Struktur Kelas & Wali Kelas', subtitle: 'Ibu Nunung, S.Pd dan jajaran pengurus kelas', kind: 'Halaman', href: '/struktur' },
    { id: 'page-gallery', title: 'Galeri Foto & Video Kelas', subtitle: 'Dokumentasi foto, video kegiatan, dan kenangan kelas IX-H', kind: 'Halaman', href: '/galeri' },
    { id: 'page-news', title: 'Berita & Pengumuman', subtitle: 'Arsip kabar, laporan kegiatan, dan pengumuman kelas', kind: 'Halaman', href: '/berita' },
    { id: 'page-events', title: 'Agenda & Jadwal Acara', subtitle: 'Kegiatan mendatang dan arsip agenda IX-H', kind: 'Halaman', href: '/agenda' },
    { id: 'page-guestbook', title: 'Buku Tamu IX-H', subtitle: 'Kirim pesan atau kesan untuk kelas IX-H', kind: 'Halaman', href: '/buku-tamu' },
  ];

  for (const page of staticPages) {
    if (`${page.title} ${page.subtitle}`.toLowerCase().includes(q)) {
      results.push(page);
    }
  }

  for (const article of data.articles) {
    if (!isArticlePubliclyVisible(article)) continue;
    if (`${article.title} ${article.excerpt} ${article.category}`.toLowerCase().includes(q)) {
      results.push({
        id: `art-${article.id}`,
        title: article.title,
        subtitle: `${article.category} · ${formatIndonesianDate(article.publishedAt)}`,
        kind: 'Berita',
        href: `/berita/${article.slug}`,
      });
    }
  }

  for (const ev of data.events) {
    if (ev.publishStatus !== 'published') continue;
    if (`${ev.title} ${ev.venue} ${ev.description}`.toLowerCase().includes(q)) {
      results.push({
        id: `ev-${ev.id}`,
        title: ev.title,
        subtitle: `${ev.venue} · ${formatIndonesianDate(ev.startDate)}`,
        kind: 'Agenda',
        href: '/agenda',
      });
    }
  }

  for (const officer of data.structure) {
    if (!officer.published || !officer.name.trim()) continue;
    if (`${officer.name} ${officer.role}`.toLowerCase().includes(q)) {
      results.push({
        id: `off-${officer.id}`,
        title: officer.name,
        subtitle: officer.role,
        kind: 'Pengurus',
        href: '/struktur',
      });
    }
  }

  for (const student of data.students) {
    if (!student.published || !student.name.trim()) continue;
    if (`${student.name} ${student.roleLabel ?? ''}`.toLowerCase().includes(q)) {
      results.push({
        id: `stu-${student.id}`,
        title: student.name,
        subtitle: student.roleLabel || `Siswa IX-H #${String(student.number).padStart(2, '0')}`,
        kind: 'Siswa',
        href: '/anggota',
      });
    }
  }

  return results.slice(0, 12);
}

export function validateGuestbookInput(input: {
  senderName: string;
  senderRole?: string;
  message: string;
  website?: string; // honeypot
}): { valid: true; clean: { senderName: string; senderRole: string; message: string } } | { valid: false; error: string } {
  if (input.website && input.website.trim().length > 0) {
    return { valid: false, error: 'Permintaan tidak valid.' };
  }
  const name = input.senderName.trim();
  const role = (input.senderRole ?? '').trim();
  const msg = input.message.trim();

  if (name.length < 2 || name.length > 80) {
    return { valid: false, error: 'Nama harus diisi antara 2 sampai 80 karakter.' };
  }
  if (role.length > 60) {
    return { valid: false, error: 'Keterangan peran maksimal 60 karakter.' };
  }
  if (msg.length < 10 || msg.length > 600) {
    return { valid: false, error: 'Pesan harus diisi antara 10 sampai 600 karakter.' };
  }
  return {
    valid: true,
    clean: {
      senderName: name,
      senderRole: role,
      message: msg,
    },
  };
}

export const INSTAGRAM_HANDLE_REGEX = /^@?[A-Za-z0-9._]{1,30}$/;
export const STUDENT_ID_REGEX = /^student-(0[1-9]|[12][0-9]|3[0-2])$/;

export function normalizeInstagramHandle(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim().replace(/^@+/, '');
  if (!trimmed) return '';
  return `@${trimmed}`;
}

export function validateInstagramHandle(
  raw: string | undefined,
): { valid: true; normalized: string } | { valid: false; error: string } {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return { valid: true, normalized: '' };
  if (!INSTAGRAM_HANDLE_REGEX.test(trimmed)) {
    return {
      valid: false,
      error: 'Handle Instagram hanya boleh berisi huruf, angka, titik, atau garis bawah (1-30 karakter).',
    };
  }
  return { valid: true, normalized: `@${trimmed.replace(/^@+/, '')}` };
}

export function getInstagramProfileUrl(handle: string | undefined): string | null {
  const trimmed = (handle ?? '').trim();
  if (!trimmed || !INSTAGRAM_HANDLE_REGEX.test(trimmed)) return null;
  return `https://instagram.com/${trimmed.replace(/^@+/, '')}`;
}

export interface OrgTreeNode {
  officer: ClassOfficerRecord;
  children: OrgTreeNode[];
  depth: number;
}

export interface OrgTreeResult {
  roots: OrgTreeNode[];
  hasCycles: boolean;
  missingParentIds: string[];
}

export function buildTree(structure: ClassOfficerRecord[]): OrgTreeResult {
  const sorted = [...structure].sort((a, b) => a.order - b.order);
  const byId = new Map<string, ClassOfficerRecord>();
  for (const item of sorted) {
    byId.set(item.id, item);
  }

  const homeroom = sorted.find((s) => s.isHomeroom) ?? null;
  const childrenMap = new Map<string, ClassOfficerRecord[]>();
  const rootItems: ClassOfficerRecord[] = [];
  const missingParentIds: string[] = [];

  for (const item of sorted) {
    if (homeroom && item.id === homeroom.id) {
      rootItems.push(item);
      continue;
    }

    const rawParent = item.parentId?.trim();
    if (!rawParent) {
      if (homeroom) {
        const list = childrenMap.get(homeroom.id) ?? [];
        list.push(item);
        childrenMap.set(homeroom.id, list);
      } else {
        rootItems.push(item);
      }
      continue;
    }

    if (rawParent === item.id || !byId.has(rawParent)) {
      if (rawParent !== item.id && !missingParentIds.includes(rawParent)) {
        missingParentIds.push(rawParent);
      }
      if (homeroom) {
        const list = childrenMap.get(homeroom.id) ?? [];
        list.push(item);
        childrenMap.set(homeroom.id, list);
      } else {
        rootItems.push(item);
      }
      continue;
    }

    const list = childrenMap.get(rawParent) ?? [];
    list.push(item);
    childrenMap.set(rawParent, list);
  }

  const visited = new Set<string>();
  let hasCycles = false;

  const buildSubtree = (
    officer: ClassOfficerRecord,
    depth: number,
    ancestors: Set<string>,
  ): OrgTreeNode => {
    visited.add(officer.id);
    const nextAncestors = new Set(ancestors);
    nextAncestors.add(officer.id);

    const rawChildren = (childrenMap.get(officer.id) ?? []).sort((a, b) => a.order - b.order);
    const childNodes: OrgTreeNode[] = [];

    for (const child of rawChildren) {
      if (nextAncestors.has(child.id)) {
        hasCycles = true;
        continue;
      }
      if (visited.has(child.id)) {
        continue;
      }
      childNodes.push(buildSubtree(child, depth + 1, nextAncestors));
    }

    return {
      officer,
      children: childNodes,
      depth,
    };
  };

  const roots: OrgTreeNode[] = rootItems.map((root) => buildSubtree(root, 0, new Set()));

  // Any remaining unvisited nodes must belong to a disconnected cycle
  for (const item of sorted) {
    if (!visited.has(item.id)) {
      hasCycles = true;
      const node = buildSubtree(item, homeroom ? 1 : 0, new Set());
      if (homeroom && roots[0]) {
        roots[0].children.push(node);
      } else {
        roots.push(node);
      }
    }
  }

  return {
    roots,
    hasCycles,
    missingParentIds,
  };
}

export function validateStructureHierarchy(
  structure: ClassOfficerRecord[],
): { valid: true } | { valid: false; error: string } {
  const homerooms = structure.filter((s) => s.isHomeroom);
  if (homerooms.length > 1) {
    return {
      valid: false,
      error: 'Struktur kelas hanya boleh memiliki satu root Wali Kelas.',
    };
  }
  if (structure.length > 0 && homerooms.length === 0) {
    return {
      valid: false,
      error: 'Struktur kelas harus memiliki satu Wali Kelas sebagai puncak pohon.',
    };
  }

  const ids = new Set<string>();
  const usedStudentIds = new Set<string>();

  for (const item of structure) {
    if (!item.id?.trim()) {
      return { valid: false, error: 'Setiap pengurus harus memiliki ID yang valid.' };
    }
    if (ids.has(item.id)) {
      return { valid: false, error: 'Terdapat ID pengurus ganda dalam struktur.' };
    }
    ids.add(item.id);

    if (item.isHomeroom) {
      if (item.parentId?.trim()) {
        return { valid: false, error: 'Wali Kelas tidak boleh memiliki atasan.' };
      }
      if (item.studentId?.trim()) {
        return { valid: false, error: 'Wali Kelas tidak boleh ditautkan ke data siswa.' };
      }
    }

    const stuId = item.studentId?.trim();
    if (stuId) {
      if (!STUDENT_ID_REGEX.test(stuId)) {
        return {
          valid: false,
          error: `ID siswa tertaut "${stuId}" harus berformat student-01 hingga student-32.`,
        };
      }
      if (usedStudentIds.has(stuId)) {
        return {
          valid: false,
          error: `Siswa "${stuId}" tidak boleh ditautkan ke lebih dari satu jabatan pengurus.`,
        };
      }
      usedStudentIds.add(stuId);
    }
  }

  for (const item of structure) {
    const pId = item.parentId?.trim();
    if (!pId) continue;
    if (pId === item.id) {
      return {
        valid: false,
        error: `Pengurus "${item.name || item.role}" tidak boleh menjadi atasan dirinya sendiri.`,
      };
    }
    if (!ids.has(pId)) {
      return {
        valid: false,
        error: `Atasan untuk "${item.name || item.role}" tidak ditemukan di daftar struktur.`,
      };
    }
  }

  // Cycle check along parentId chain
  const parentLookup = new Map(structure.map((s) => [s.id, s.parentId?.trim() || '']));
  for (const item of structure) {
    const seen = new Set<string>([item.id]);
    let cur = parentLookup.get(item.id) || '';
    while (cur) {
      if (seen.has(cur)) {
        return {
          valid: false,
          error: 'Terdeteksi hubungan atasan melingkar (siklus) pada struktur kelas.',
        };
      }
      seen.add(cur);
      cur = parentLookup.get(cur) || '';
    }
  }

  return { valid: true };
}

export function sanitizePublicDirectory(params: {
  students: StudentRecord[];
  structure: ClassOfficerRecord[];
}): {
  students: StudentRecord[];
  structure: ClassOfficerRecord[];
} {
  const allStudentsById = new Map<string, StudentRecord>();
  for (const s of params.students) {
    allStudentsById.set(s.id, s);
  }

  const publicStudents = params.students
    .filter((s) => s.published && s.name.trim().length > 0)
    .map((s) => ({
      ...s,
      photoUrl: s.hidePhoto ? '' : s.photoUrl || '',
      photoAlt: s.hidePhoto ? '' : s.photoAlt || '',
    }));

  const publicStructure = params.structure
    .filter((s) => s.published && s.name.trim().length > 0)
    .sort((a, b) => a.order - b.order)
    .map((officer) => {
      const linked = officer.studentId ? allStudentsById.get(officer.studentId) : undefined;
      if (linked) {
        const hidden = Boolean(linked.hidePhoto);
        return {
          ...officer,
          photoUrl: hidden ? '' : officer.photoUrl || linked.photoUrl || '',
          photoAlt: hidden
            ? ''
            : officer.photoAlt || linked.photoAlt || `${officer.name} - ${officer.role}`,
        };
      }
      return officer;
    });

  return {
    students: publicStudents,
    structure: publicStructure,
  };
}

export function isSafeUrl(
  raw: string | undefined,
  options: { allowEmpty?: boolean; httpOnly?: boolean; allowDemo?: boolean } = {},
): boolean {
  const { allowEmpty = true, httpOnly = false, allowDemo = false } = options;
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return allowEmpty;
  if (trimmed.startsWith('//') || /[\s\u0000-\u001F]/.test(trimmed)) return false;

  if (
    !httpOnly &&
    (trimmed.startsWith('/uploads/') ||
      trimmed.startsWith('/assets/') ||
      (allowDemo && trimmed.startsWith('/demo/')))
  ) {
    return !trimmed.includes('..');
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const VALID_ARTICLE_STATUSES = new Set<ArticleRecord['status']>([
  'draft',
  'review',
  'scheduled',
  'published',
  'archived',
]);
const VALID_ARTICLE_KINDS = new Set<ArticleRecord['kind']>(['berita', 'pengumuman']);
const VALID_BLOCK_TYPES = new Set(['paragraph', 'heading', 'list', 'blockquote', 'quote', 'image']);

export function validateArticleInput(
  incoming: unknown,
  options: { allowDemo?: boolean } = {},
): { valid: true } | { valid: false; error: string } {
  if (!incoming || typeof incoming !== 'object') {
    return { valid: false, error: 'Data artikel tidak valid.' };
  }
  const obj = incoming as Partial<ArticleRecord>;

  const title = String(obj.title ?? '').trim();
  if (!title) {
    return { valid: false, error: 'Judul artikel wajib diisi.' };
  }
  if (title.length > 200) {
    return { valid: false, error: 'Judul artikel maksimal 200 karakter.' };
  }

  if (obj.kind !== undefined && !VALID_ARTICLE_KINDS.has(obj.kind)) {
    return { valid: false, error: 'Jenis konten hanya boleh "berita" atau "pengumuman".' };
  }

  if (obj.status !== undefined && !VALID_ARTICLE_STATUSES.has(obj.status)) {
    return {
      valid: false,
      error: 'Status artikel harus berupa draft, review, scheduled, published, atau archived.',
    };
  }

  if (obj.publishedAt !== undefined && String(obj.publishedAt).trim() !== '') {
    const pubDate = new Date(String(obj.publishedAt));
    if (Number.isNaN(pubDate.getTime())) {
      return { valid: false, error: 'Tanggal publikasi artikel tidak valid.' };
    }
  }

  if (obj.scheduledFor !== undefined && String(obj.scheduledFor).trim() !== '') {
    const schedDate = new Date(String(obj.scheduledFor));
    if (Number.isNaN(schedDate.getTime())) {
      return { valid: false, error: 'Tanggal jadwal tayang artikel tidak valid.' };
    }
  }

  if (!isSafeUrl(obj.featuredImage, { allowDemo: options.allowDemo })) {
    return {
      valid: false,
      error: 'URL gambar utama harus diawali http://, https://, /uploads/, atau /assets/.',
    };
  }

  if (obj.seo) {
    if (typeof obj.seo !== 'object') {
      return { valid: false, error: 'Konfigurasi SEO artikel tidak valid.' };
    }
    if (!isSafeUrl(obj.seo.canonicalUrl, { allowEmpty: true, httpOnly: true })) {
      return { valid: false, error: 'Canonical URL harus berupa tautan http:// atau https://.' };
    }
    if (!isSafeUrl(obj.seo.ogImage, { allowDemo: options.allowDemo })) {
      return {
        valid: false,
        error: 'URL OG Image harus diawali http://, https://, /uploads/, atau /assets/.',
      };
    }
  }

  if (obj.blocks !== undefined) {
    if (!Array.isArray(obj.blocks)) {
      return { valid: false, error: 'Blok konten artikel harus berupa daftar terstruktur.' };
    }
    for (let i = 0; i < obj.blocks.length; i += 1) {
      const blk = obj.blocks[i] as unknown as Record<string, unknown> | null;
      if (!blk || typeof blk !== 'object' || !VALID_BLOCK_TYPES.has(String(blk.type ?? ''))) {
        return { valid: false, error: `Blok konten #${i + 1} memiliki tipe yang tidak dikenali.` };
      }
      if (blk.type === 'list') {
        if (!Array.isArray(blk.items) || blk.items.some((it) => typeof it !== 'string')) {
          return { valid: false, error: `Blok daftar #${i + 1} harus berisi daftar teks.` };
        }
      } else if (blk.type === 'image') {
        if (!isSafeUrl(String(blk.imageUrl ?? ''), { allowEmpty: true })) {
          return { valid: false, error: `URL gambar pada blok #${i + 1} tidak valid.` };
        }
      } else if (blk.text !== undefined && typeof blk.text !== 'string') {
        return { valid: false, error: `Isi teks pada blok #${i + 1} tidak valid.` };
      }
    }
  }

  return { valid: true };
}

const VALID_EVENT_STATUSES = new Set<EventRecord['eventStatus']>([
  'scheduled',
  'postponed',
  'cancelled',
  'completed',
]);
const VALID_EVENT_PUBLISH_STATUSES = new Set<EventRecord['publishStatus']>([
  'draft',
  'published',
  'archived',
]);

export function validateEventInput(
  incoming: unknown,
  existingEvents: Pick<EventRecord, 'id' | 'slug'>[],
  excludeId?: string,
): { valid: true; cleanSlug: string } | { valid: false; error: string } {
  if (!incoming || typeof incoming !== 'object') {
    return { valid: false, error: 'Data agenda tidak valid.' };
  }
  const obj = incoming as Partial<EventRecord>;
  const title = String(obj.title ?? '').trim();
  if (!title) {
    return { valid: false, error: 'Nama agenda wajib diisi.' };
  }
  if (title.length > 200) {
    return { valid: false, error: 'Nama agenda maksimal 200 karakter.' };
  }

  const cleanSlug = slugify(String(obj.slug ?? '').trim() || title);
  if (!cleanSlug) {
    return { valid: false, error: 'Slug agenda tidak valid.' };
  }
  if (existingEvents.some((ev) => ev.id !== excludeId && slugify(ev.slug) === cleanSlug)) {
    return { valid: false, error: `Slug agenda "${cleanSlug}" sudah dipakai agenda lain.` };
  }

  if (obj.startDate !== undefined && String(obj.startDate).trim() !== '') {
    const start = new Date(String(obj.startDate));
    if (Number.isNaN(start.getTime())) {
      return { valid: false, error: 'Tanggal mulai agenda tidak valid.' };
    }
  }
  if (obj.endDate !== undefined && String(obj.endDate).trim() !== '') {
    const end = new Date(String(obj.endDate));
    if (Number.isNaN(end.getTime())) {
      return { valid: false, error: 'Tanggal selesai agenda tidak valid.' };
    }
  }

  if (obj.eventStatus !== undefined && !VALID_EVENT_STATUSES.has(obj.eventStatus)) {
    return { valid: false, error: 'Status pelaksanaan agenda tidak valid.' };
  }
  if (obj.publishStatus !== undefined && !VALID_EVENT_PUBLISH_STATUSES.has(obj.publishStatus)) {
    return { valid: false, error: 'Status publikasi agenda tidak valid.' };
  }

  if (!isSafeUrl(obj.featuredImage)) {
    return { valid: false, error: 'URL gambar agenda tidak valid.' };
  }
  if (!isSafeUrl(obj.reportUrl)) {
    return { valid: false, error: 'URL laporan agenda tidak valid.' };
  }

  return { valid: true, cleanSlug };
}

export function validateSettingsInput(
  incoming: unknown,
): { valid: true } | { valid: false; error: string } {
  if (!incoming || typeof incoming !== 'object') {
    return { valid: false, error: 'Data pengaturan situs tidak valid.' };
  }
  const s = incoming as Partial<SiteSettings>;

  if (!String(s.schoolName ?? '').trim() || !String(s.className ?? '').trim()) {
    return { valid: false, error: 'Nama sekolah dan nama kelas wajib diisi.' };
  }
  if (!String(s.siteOrigin ?? '').trim() || !isSafeUrl(s.siteOrigin, { allowEmpty: false, httpOnly: true })) {
    return { valid: false, error: 'Site Origin harus berupa URL http:// atau https:// yang valid.' };
  }
  if (
    typeof s.studentCount !== 'number' ||
    !Number.isInteger(s.studentCount) ||
    s.studentCount < 1 ||
    s.studentCount > 100
  ) {
    return { valid: false, error: 'Jumlah siswa harus berupa bilangan bulat antara 1 hingga 100.' };
  }
  if (!isSafeUrl(s.instagramUrl) || !isSafeUrl(s.tiktokUrl)) {
    return { valid: false, error: 'Tautan media sosial harus diawali http:// atau https://.' };
  }
  if (!Array.isArray(s.heroSlides)) {
    return { valid: false, error: 'Daftar slide hero harus berupa array.' };
  }
  for (let i = 0; i < s.heroSlides.length; i += 1) {
    const slide = s.heroSlides[i];
    if (!slide || !isSafeUrl(slide.imageUrl, { allowEmpty: false })) {
      return { valid: false, error: `URL gambar slide hero #${i + 1} tidak valid.` };
    }
  }
  if (!Array.isArray(s.mission) || !Array.isArray(s.values)) {
    return { valid: false, error: 'Daftar misi dan nilai kelas harus berupa array.' };
  }
  if (s.classStartDate !== undefined && String(s.classStartDate).trim() !== '') {
    const dt = new Date(String(s.classStartDate));
    if (Number.isNaN(dt.getTime())) {
      return { valid: false, error: 'Tanggal mulai kebersamaan kelas tidak valid (gunakan YYYY-MM-DD).' };
    }
  }
  if (s.pageBanners !== undefined) {
    if (typeof s.pageBanners !== 'object' || s.pageBanners === null || Array.isArray(s.pageBanners)) {
      return { valid: false, error: 'Pengaturan banner halaman tidak valid.' };
    }
    const validBannerKeys: PageBannerKey[] = [
      'about',
      'students',
      'structure',
      'gallery',
      'news',
      'events',
      'guestbook',
    ];
    for (const key of validBannerKeys) {
      const val = s.pageBanners[key];
      if (val !== undefined && !isSafeUrl(String(val), { allowEmpty: true })) {
        return { valid: false, error: `URL banner halaman "${key}" tidak valid.` };
      }
    }
  }
  if (s.mapsUrl !== undefined) {
    const mapsCheck = validateGoogleMapsUrl(s.mapsUrl);
    if (!mapsCheck.valid) {
      return { valid: false, error: mapsCheck.error };
    }
  }
  if (s.instagramShowcase !== undefined) {
    const igShowcaseCheck = validateSocialShowcaseInput('instagram', s.instagramShowcase);
    if (!igShowcaseCheck.valid) {
      return { valid: false, error: igShowcaseCheck.error };
    }
  }
  if (s.tiktokShowcase !== undefined) {
    const ttShowcaseCheck = validateSocialShowcaseInput('tiktok', s.tiktokShowcase);
    if (!ttShowcaseCheck.valid) {
      return { valid: false, error: ttShowcaseCheck.error };
    }
  }
  return { valid: true };
}

const GOOGLE_MAPS_SHORT_HOSTS = new Set(['maps.app.goo.gl']);
const GOOGLE_MAPS_DEDICATED_HOSTS = new Set(['maps.google.com', 'maps.google.co.id']);
const GOOGLE_MAPS_WEB_HOSTS = new Set([
  'google.com',
  'www.google.com',
  'google.co.id',
  'www.google.co.id',
]);

export function validateGoogleMapsUrl(
  raw: unknown,
): { valid: true; normalized: string } | { valid: false; error: string } {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }
  if (/[\s\u0000-\u001F]/.test(trimmed)) {
    return { valid: false, error: 'Tautan Google Maps tidak valid.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Tautan Google Maps tidak valid.' };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Tautan Google Maps wajib menggunakan protokol https://.' };
  }
  const host = parsed.hostname.toLowerCase();
  const isShort = GOOGLE_MAPS_SHORT_HOSTS.has(host);
  const isDedicated = GOOGLE_MAPS_DEDICATED_HOSTS.has(host);
  const isGooGlMaps = host === 'goo.gl' && parsed.pathname.startsWith('/maps/');
  const isGoogleMapsPath =
    GOOGLE_MAPS_WEB_HOSTS.has(host) &&
    (parsed.pathname === '/maps' || parsed.pathname.startsWith('/maps/'));

  if (!isShort && !isDedicated && !isGooGlMaps && !isGoogleMapsPath) {
    return {
      valid: false,
      error: 'Host tautan peta harus berasal dari Google Maps (google.com/maps, maps.google.com, atau maps.app.goo.gl).',
    };
  }
  return { valid: true, normalized: parsed.toString() };
}

const INSTAGRAM_SHOWCASE_HOSTS = new Set(['instagram.com', 'www.instagram.com', 'm.instagram.com']);
const TIKTOK_SHOWCASE_HOSTS = new Set([
  'tiktok.com',
  'www.tiktok.com',
  'm.tiktok.com',
  'vm.tiktok.com',
]);

export function getDefaultShowcaseAltText(platform: 'instagram' | 'tiktok'): string {
  return platform === 'instagram'
    ? 'Tangkapan layar profil Instagram kelas IX-H'
    : 'Tangkapan layar profil TikTok kelas IX-H';
}

export function validateSocialShowcaseInput(
  platform: 'instagram' | 'tiktok',
  incoming: unknown,
): { valid: true; normalized: SocialShowcaseConfig } | { valid: false; error: string } {
  const defaultAlt = getDefaultShowcaseAltText(platform);
  const platformName = platform === 'instagram' ? 'Instagram' : 'TikTok';

  if (incoming === undefined || incoming === null) {
    return {
      valid: true,
      normalized: {
        enabled: false,
        profileUrl: '',
        screenshotUrl: '',
        altText: defaultAlt,
        screenshotUpdatedAt: '',
      },
    };
  }

  if (typeof incoming !== 'object' || Array.isArray(incoming)) {
    return { valid: false, error: `Konfigurasi showcase ${platformName} tidak valid.` };
  }

  const obj = incoming as Partial<SocialShowcaseConfig>;
  const enabled = Boolean(obj.enabled);
  const rawProfileUrl = String(obj.profileUrl ?? '').trim();
  let normalizedProfileUrl = '';

  if (rawProfileUrl) {
    if (/[\s\u0000-\u001F]/.test(rawProfileUrl)) {
      return { valid: false, error: `Tautan profil ${platformName} tidak valid.` };
    }
    let parsed: URL;
    try {
      parsed = new URL(rawProfileUrl);
    } catch {
      return { valid: false, error: `Tautan profil ${platformName} harus berupa URL yang valid.` };
    }
    if (parsed.protocol !== 'https:') {
      return { valid: false, error: `Tautan profil ${platformName} wajib memakai https://.` };
    }
    const host = parsed.hostname.toLowerCase();
    const allowedHosts = platform === 'instagram' ? INSTAGRAM_SHOWCASE_HOSTS : TIKTOK_SHOWCASE_HOSTS;
    if (!allowedHosts.has(host)) {
      return {
        valid: false,
        error:
          platform === 'instagram'
            ? 'Tautan profil Instagram harus berasal dari domain instagram.com.'
            : 'Tautan profil TikTok harus berasal dari domain tiktok.com atau vm.tiktok.com.',
      };
    }
    normalizedProfileUrl = parsed.toString();
  }

  const screenshotUrl = String(obj.screenshotUrl ?? '').trim();
  if (screenshotUrl && !isValidLocalPosterUrl(screenshotUrl)) {
    return {
      valid: false,
      error: `Tangkapan layar ${platformName} harus berupa berkas gambar (JPG, PNG, WebP) yang diunggah ke /uploads/.`,
    };
  }

  const altText = String(obj.altText ?? '').trim() || defaultAlt;
  let screenshotUpdatedAt = String(obj.screenshotUpdatedAt ?? '').trim();
  if (screenshotUpdatedAt) {
    const dt = new Date(screenshotUpdatedAt);
    if (Number.isNaN(dt.getTime())) {
      screenshotUpdatedAt = '';
    }
  }

  return {
    valid: true,
    normalized: {
      enabled,
      profileUrl: normalizedProfileUrl,
      screenshotUrl,
      altText,
      screenshotUpdatedAt,
    },
  };
}

export function isSocialShowcaseVisible(config: SocialShowcaseConfig | undefined): boolean {
  if (!config || !config.enabled) return false;
  return Boolean(config.screenshotUrl?.trim() && config.profileUrl?.trim());
}

export function formatShowcaseUpdatedMonthYear(isoDate: string | undefined): string {
  const trimmed = (isoDate ?? '').trim();
  if (!trimmed) return '';
  const dt = new Date(trimmed);
  if (Number.isNaN(dt.getTime())) return '';
  const label = new Intl.DateTimeFormat('id-ID', {
    month: 'short',
    year: 'numeric',
  }).format(dt);
  return `Tangkapan layar per ${label}`;
}

export interface RouteMetaResult {
  status: number;
  title: string;
  description: string;
  canonical: string;
  ogType?: 'website' | 'article';
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  publishedTime?: string;
  modifiedTime?: string;
  articleSection?: string;
  articleTags?: string[];
  noIndex: boolean;
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildArticleNewsJsonLd(
  article: PublicArticleSummary | ArticleRecord,
  settings: SiteSettings,
): Record<string, unknown> {
  const origin = settings.siteOrigin.replace(/\/+$/, '');
  const canonical = (
    article.seo?.canonicalUrl?.trim() || getCanonicalArticleUrl(origin, article.slug)
  ).replace(/\/+$/, '');
  const absImageUrl = article.featuredImage
    ? article.featuredImage.startsWith('http')
      ? article.featuredImage
      : `${origin}${article.featuredImage}`
    : `${origin}/assets/og-ixh-default.jpg`;
  const authorDisplay = (article.authorName || article.author || 'Tim Redaksi IX-H').trim();
  const editorDisplay = (article.editorName || '').trim();
  const tags = (article.tags ?? []).map((t) => t.trim()).filter(Boolean);
  const wordCount =
    article.body || (article.blocks && article.blocks.length > 0)
      ? countDocWords(getArticleTipTapDoc(article))
      : Math.max(1, (article.readingMinutes ?? 1) * 200);

  return {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: article.title,
    description: article.seo?.metaDescription || article.excerpt,
    image: [
      {
        '@type': 'ImageObject',
        url: absImageUrl,
        ...(article.featuredImageCaption ? { caption: article.featuredImageCaption } : {}),
      },
    ],
    datePublished: article.publishedAt,
    dateModified: article.updatedAt || article.publishedAt,
    articleSection: article.category,
    ...(tags.length > 0 ? { keywords: tags.join(', ') } : {}),
    wordCount,
    inLanguage: 'id-ID',
    author: {
      '@type': 'Person',
      name: authorDisplay,
    },
    ...(editorDisplay
      ? {
          editor: {
            '@type': 'Person',
            name: editorDisplay,
          },
        }
      : {}),
    publisher: {
      '@type': 'Organization',
      name: `Kelas ${settings.className} ${settings.schoolName}`,
      logo: {
        '@type': 'ImageObject',
        url: `${origin}/assets/aistudio/logo-ix-h_71f5fb3d.png`,
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': canonical,
    },
  };
}

export function buildHomeJsonLd(settings: SiteSettings): Array<Record<string, unknown>> {
  const origin = settings.siteOrigin.replace(/\/+$/, '');
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: `Kelas ${settings.className} ${settings.schoolName}`,
      url: `${origin}/`,
      description: settings.heroIntro,
      inLanguage: 'id-ID',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'EducationalOrganization',
      name: `Kelas ${settings.className} ${settings.schoolName} (${settings.schoolShortName})`,
      url: `${origin}/`,
      logo: `${origin}/assets/aistudio/logo-ix-h_71f5fb3d.png`,
      ...(settings.schoolAddress ? { address: settings.schoolAddress } : {}),
      ...(settings.classEmail ? { email: settings.classEmail } : {}),
      sameAs: [settings.instagramUrl, settings.tiktokUrl].filter(Boolean),
    },
  ];
}

export function normalizePublicPath(rawPathname: string): string {
  const pathOnly = rawPathname.split('?')[0].split('#')[0] || '/';
  if (pathOnly.length > 1) {
    return pathOnly.replace(/\/+$/, '') || '/';
  }
  return '/';
}

export function resolveRouteMetaAndStatus(
  rawPathname: string,
  data: {
    settings: SiteSettings;
    articles: Array<PublicArticleSummary | ArticleRecord>;
  },
): RouteMetaResult {
  const pathname = normalizePublicPath(rawPathname);
  const { settings, articles } = data;
  const origin = settings.siteOrigin.replace(/\/+$/, '');
  const defaultOgImage = `${origin}/assets/og-ixh-default.jpg`;

  if (pathname === '/') {
    const title = `${settings.className} ${settings.schoolName} | ${settings.tagline}`;
    return {
      status: 200,
      title,
      description: settings.heroIntro,
      canonical: `${origin}/`,
      ogTitle: `${settings.className} ${settings.schoolName} | Official Class Website`,
      ogDescription: settings.heroIntro,
      ogImage: defaultOgImage,
      noIndex: false,
      jsonLd: buildHomeJsonLd(settings),
    };
  }
  if (pathname === '/tentang-kami') {
    const title = `Tentang Kami | Kelas ${settings.className} ${settings.schoolName}`;
    return {
      status: 200,
      title,
      description: settings.aboutIntro,
      canonical: `${origin}/tentang-kami`,
      ogTitle: title,
      ogDescription: settings.aboutIntro,
      ogImage: defaultOgImage,
      noIndex: false,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'AboutPage',
        name: title,
        description: settings.aboutIntro,
        url: `${origin}/tentang-kami`,
        inLanguage: 'id-ID',
      },
    };
  }
  if (pathname === '/anggota') {
    const title = `Anggota | ${settings.className} ${settings.schoolName}`;
    const desc = `Direktori resmi ${settings.studentCount} siswa kelas ${settings.className} ${settings.schoolName}.`;
    return {
      status: 200,
      title,
      description: desc,
      canonical: `${origin}/anggota`,
      ogTitle: title,
      ogDescription: desc,
      ogImage: defaultOgImage,
      noIndex: false,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: title,
        description: desc,
        url: `${origin}/anggota`,
        inLanguage: 'id-ID',
      },
    };
  }
  if (pathname === '/struktur') {
    const title = `Struktur Kelas | ${settings.className} ${settings.schoolName}`;
    const desc = `Wali kelas ${settings.homeroomTeacher} dan susunan pengurus kelas ${settings.className}.`;
    return {
      status: 200,
      title,
      description: desc,
      canonical: `${origin}/struktur`,
      ogTitle: title,
      ogDescription: desc,
      ogImage: defaultOgImage,
      noIndex: false,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        description: desc,
        url: `${origin}/struktur`,
        inLanguage: 'id-ID',
      },
    };
  }
  if (pathname === '/galeri') {
    const title = `Galeri Foto | Kelas ${settings.className} ${settings.schoolName}`;
    const desc = `Dokumentasi kegiatan dan kenangan kelas ${settings.className} ${settings.schoolName}.`;
    return {
      status: 200,
      title,
      description: desc,
      canonical: `${origin}/galeri`,
      ogTitle: title,
      ogDescription: desc,
      ogImage: defaultOgImage,
      noIndex: false,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'ImageGallery',
        name: title,
        description: desc,
        url: `${origin}/galeri`,
        inLanguage: 'id-ID',
      },
    };
  }
  if (pathname === '/berita') {
    const qIdx = rawPathname.indexOf('?');
    const qs = qIdx >= 0 ? rawPathname.slice(qIdx) : '';
    const params = new URLSearchParams(qs);
    const activeTag = (params.get('tag') ?? '').trim();
    let tagNoIndex = false;
    if (activeTag) {
      const tagLower = activeTag.toLowerCase();
      const matchCount = articles.filter((a) =>
        (a.tags ?? []).some((t) => t.trim().toLowerCase() === tagLower),
      ).length;
      tagNoIndex = matchCount < 3;
    }
    const title = activeTag
      ? `Tag: ${activeTag} | Berita Kelas ${settings.className}`
      : `Berita & Pengumuman | Kelas ${settings.className}`;
    const desc = activeTag
      ? `Kumpulan berita dan pengumuman kelas ${settings.className} dengan tag ${activeTag}.`
      : `Kabar terbaru, laporan kegiatan, dan pengumuman kelas ${settings.className} ${settings.schoolName}.`;
    return {
      status: 200,
      title,
      description: desc,
      canonical: `${origin}/berita`,
      ogType: 'website',
      ogTitle: title,
      ogDescription: desc,
      ogImage: defaultOgImage,
      noIndex: tagNoIndex,
      ...(tagNoIndex
        ? {}
        : {
            jsonLd: {
              '@context': 'https://schema.org',
              '@type': 'CollectionPage',
              name: title,
              description: desc,
              url: `${origin}/berita`,
              inLanguage: 'id-ID',
            },
          }),
    };
  }
  if (pathname.startsWith('/berita/')) {
    const slug = pathname.slice('/berita/'.length);
    const art = slug && !slug.includes('/') ? articles.find((a) => a.slug === slug) : undefined;
    if (art) {
      const rawOg = art.seo.ogImage || art.featuredImage;
      const resolvedOg = rawOg
        ? rawOg.startsWith('http')
          ? rawOg
          : `${origin}${rawOg}`
        : defaultOgImage;
      const title = art.seo.seoTitle || `${art.title} | ${settings.className}`;
      const desc = art.seo.metaDescription || art.excerpt;
      const noIndex = Boolean(art.seo.noIndex);
      return {
        status: 200,
        title,
        description: desc,
        canonical: (art.seo.canonicalUrl || getCanonicalArticleUrl(origin, art.slug)).replace(/\/+$/, ''),
        ogType: 'article',
        ogTitle: art.seo.ogTitle || title,
        ogDescription: art.seo.ogDescription || desc,
        ogImage: resolvedOg,
        publishedTime: art.publishedAt,
        modifiedTime: art.updatedAt || art.publishedAt,
        articleSection: art.category,
        articleTags: art.tags ?? [],
        noIndex,
        ...(noIndex ? {} : { jsonLd: buildArticleNewsJsonLd(art, settings) }),
      };
    }
    return {
      status: 404,
      title: `Artikel Tidak Ditemukan | Kelas ${settings.className}`,
      description: 'Artikel yang diminta tidak ditemukan atau belum diterbitkan.',
      canonical: `${origin}/berita`,
      ogTitle: `Artikel Tidak Ditemukan | Kelas ${settings.className}`,
      ogDescription: 'Artikel yang diminta tidak ditemukan atau belum diterbitkan.',
      ogImage: defaultOgImage,
      noIndex: true,
    };
  }
  if (pathname === '/agenda') {
    const title = `Agenda & Acara | Kelas ${settings.className}`;
    const desc = `Jadwal kegiatan dan arsip acara kelas ${settings.className} ${settings.schoolName}.`;
    return {
      status: 200,
      title,
      description: desc,
      canonical: `${origin}/agenda`,
      ogTitle: title,
      ogDescription: desc,
      ogImage: defaultOgImage,
      noIndex: false,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: title,
        description: desc,
        url: `${origin}/agenda`,
        inLanguage: 'id-ID',
      },
    };
  }
  if (pathname === '/buku-tamu') {
    const title = `Buku Tamu | Kelas ${settings.className} ${settings.schoolName}`;
    const desc = `Tulis kesan dan pesan untuk kelas ${settings.className} ${settings.schoolName}.`;
    return {
      status: 200,
      title,
      description: desc,
      canonical: `${origin}/buku-tamu`,
      ogTitle: title,
      ogDescription: desc,
      ogImage: defaultOgImage,
      noIndex: false,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        description: desc,
        url: `${origin}/buku-tamu`,
        inLanguage: 'id-ID',
      },
    };
  }
  if (pathname === '/admin') {
    return {
      status: 200,
      title: `Panel Admin CMS | ${settings.className}`,
      description: 'Halaman pengelolaan konten privat administrator IX-H.',
      canonical: `${origin}/admin`,
      ogTitle: `Panel Admin CMS | ${settings.className}`,
      ogDescription: 'Halaman pengelolaan konten privat administrator IX-H.',
      ogImage: defaultOgImage,
      noIndex: true,
    };
  }

  return {
    status: 404,
    title: `404 Halaman Tidak Ditemukan | Kelas ${settings.className}`,
    description: 'Tautan yang Anda tuju tidak ditemukan pada situs resmi kelas IX-H SMPN 1 Bojongsari.',
    canonical: `${origin}/`,
    ogTitle: `404 Halaman Tidak Ditemukan | Kelas ${settings.className}`,
    ogDescription: 'Tautan yang Anda tuju tidak ditemukan pada situs resmi kelas IX-H SMPN 1 Bojongsari.',
    ogImage: defaultOgImage,
    noIndex: true,
  };
}

export function injectRouteHeadIntoHtml(
  html: string,
  meta: RouteMetaResult,
  ssrBodyHtml?: string,
): string {
  const esc = escapeXml;
  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(meta.title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${esc(meta.description)}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${esc(meta.ogTitle)}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${esc(meta.ogDescription)}" />`,
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${esc(meta.ogImage)}" />`,
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${esc(meta.ogImage)}" />`,
    )
    .replace(
      /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:type" content="${esc(meta.ogType ?? 'website')}" />`,
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${esc(meta.canonical)}" />`,
    );

  const extraTags: string[] = [];
  if (meta.ogType === 'article') {
    if (meta.publishedTime) {
      extraTags.push(`  <meta property="article:published_time" content="${esc(meta.publishedTime)}" />`);
    }
    if (meta.modifiedTime) {
      extraTags.push(`  <meta property="article:modified_time" content="${esc(meta.modifiedTime)}" />`);
    }
    if (meta.articleSection) {
      extraTags.push(`  <meta property="article:section" content="${esc(meta.articleSection)}" />`);
    }
    for (const tag of meta.articleTags ?? []) {
      const clean = tag.trim();
      if (clean) {
        extraTags.push(`  <meta property="article:tag" content="${esc(clean)}" />`);
      }
    }
  }
  if (meta.noIndex && !/<meta\s+name="robots"/i.test(out)) {
    extraTags.push(`  <meta name="robots" content="noindex, nofollow" />`);
  }
  if (meta.jsonLd) {
    extraTags.push(`  <script type="application/ld+json">${serializeJsonLd(meta.jsonLd)}</script>`);
  }
  if (extraTags.length > 0) {
    out = out.replace('</head>', `${extraTags.join('\n')}\n  </head>`);
  }
  if (ssrBodyHtml && ssrBodyHtml.trim()) {
    out = out.replace(/<div\s+id="root">\s*<\/div>/i, () => `<div id="root">${ssrBodyHtml}</div>`);
  }
  return out;
}



