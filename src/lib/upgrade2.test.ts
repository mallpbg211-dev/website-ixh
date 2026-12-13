import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { getDefaultArticles, getDefaultGallery, getDefaultSettings, shouldSeedDemoContent } from '../../server/contentStore';
import {
  blocksToTipTapDoc,
  computeReadingMinutes,
  extractDocToc,
  getAvatarInitials,
  getPrevNextArticles,
  hexContrastRatio,
  isoToWibInputValue,
  selectRelatedArticles,
  toWibIsoString,
  validateTipTapDoc,
} from './articleDoc';
import { injectRouteHeadIntoHtml, resolveRouteMetaAndStatus } from './cmsLogic';
import { buildMarqueeColumns, getGalleryDisplayMode } from './galleryLogic';
import {
  assignBulkFilesToStudents,
  matchFilenameToStudentIndex,
  parsePastedStudentNames,
} from './studentBulkUpload';
import type { ArticleRecord, ContentBlock, TipTapDoc } from './types';

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

function makeSampleArticle(overrides: Partial<ArticleRecord> = {}): ArticleRecord {
  const slug = overrides.slug ?? 'artikel-uji';
  return {
    id: overrides.id ?? `art-${slug}`,
    kind: overrides.kind ?? 'berita',
    title: overrides.title ?? 'Judul Artikel Uji IX-H',
    slug,
    excerpt: overrides.excerpt ?? 'Ringkasan singkat artikel uji untuk verifikasi portal berita IX-H.',
    category: overrides.category ?? 'Kegiatan Belajar',
    tags: overrides.tags ?? ['belajar', 'ixh'],
    author: overrides.author ?? 'Tim Redaksi IX-H',
    authorName: overrides.authorName ?? 'Tim Redaksi IX-H',
    featured: overrides.featured ?? false,
    featuredImage: overrides.featuredImage ?? '/uploads/sampul.webp',
    featuredImageAlt: overrides.featuredImageAlt ?? 'Foto sampul artikel uji',
    publishedAt: overrides.publishedAt ?? '2026-12-10T08:00:00+07:00',
    updatedAt: overrides.updatedAt ?? '2026-12-10T09:00:00+07:00',
    status: overrides.status ?? 'published',
    blocks: overrides.blocks ?? [],
    body: overrides.body ?? {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Isi paragraf pertama artikel uji.' }] }],
    },
    bodyVersion: 2,
    seo: overrides.seo ?? {
      seoTitle: 'Judul Artikel Uji IX-H',
      metaDescription: 'Ringkasan singkat artikel uji untuk verifikasi portal berita IX-H.',
      canonicalUrl: `https://ixh-hub.my.id/berita/${slug}`,
      ogTitle: 'Judul Artikel Uji IX-H',
      ogDescription: 'Ringkasan singkat artikel uji untuk verifikasi portal berita IX-H.',
      ogImage: '/uploads/sampul.webp',
      noIndex: false,
    },
    revisions: overrides.revisions ?? [],
  };
}

test('public/ tidak mengandung berkas internal (.md, .zip, .env*, .map)', () => {
  const publicDir = path.resolve(process.cwd(), 'public');
  const forbidden = walkFiles(publicDir).filter((filePath) => {
    const base = path.basename(filePath).toLowerCase();
    return (
      base.endsWith('.md') ||
      base.endsWith('.zip') ||
      base.endsWith('.map') ||
      base === '.env' ||
      base.startsWith('.env.')
    );
  });
  assert.deepEqual(forbidden, []);
});

test('src/ tidak memakai sintaks font-[var(--font-*)] atau dangerouslySetInnerHTML', () => {
  const srcDir = path.resolve(process.cwd(), 'src');
  const hits: string[] = [];
  for (const filePath of walkFiles(srcDir)) {
    if (!/\.(ts|tsx|css)$/.test(filePath)) continue;
    if (filePath.endsWith('.test.ts')) continue;
    const content = fs.readFileSync(filePath, 'utf8');
    if (content.includes('font-[var(--font-')) {
      hits.push(`font-var:${path.relative(srcDir, filePath)}`);
    }
    if (content.includes('dangerouslySetInnerHTML')) {
      hits.push(`raw-html:${path.relative(srcDir, filePath)}`);
    }
  }
  assert.deepEqual(hits, []);
});

test('demo seeding dinonaktifkan di produksi atau saat SEED_DEMO_CONTENT=false', () => {
  assert.equal(shouldSeedDemoContent({ NODE_ENV: 'production' }), false);
  assert.equal(shouldSeedDemoContent({ NODE_ENV: 'production', SEED_DEMO_CONTENT: 'true' }), false);
  assert.equal(shouldSeedDemoContent({ NODE_ENV: 'development', SEED_DEMO_CONTENT: 'false' }), false);
  assert.equal(shouldSeedDemoContent({ NODE_ENV: 'development' }), true);

  assert.deepEqual(getDefaultArticles({ NODE_ENV: 'production' }), []);
  assert.deepEqual(getDefaultGallery({ NODE_ENV: 'production' }), []);
  assert.deepEqual(getDefaultArticles({ SEED_DEMO_CONTENT: 'false' }), []);
  assert.deepEqual(getDefaultGallery({ SEED_DEMO_CONTENT: 'false' }), []);

  const devArticles = getDefaultArticles({ NODE_ENV: 'development' });
  const devGallery = getDefaultGallery({ NODE_ENV: 'development' });
  assert.ok(devArticles.length > 0);
  assert.ok(devGallery.length > 0);
  assert.ok((devArticles[0].featuredImage ?? '').startsWith('/demo/'));
  assert.ok(devGallery[0].imageUrl.startsWith('/demo/'));
});

test('blocksToTipTapDoc memigrasi seluruh jenis blok lama tanpa kehilangan data', () => {
  const legacyBlocks: ContentBlock[] = [
    { id: 'b1', type: 'paragraph', text: 'Paragraf pembuka.' },
    { id: 'b2', type: 'heading', level: 2, text: 'Subjudul Dua' },
    { id: 'b3', type: 'heading', level: 3, text: 'Subjudul Tiga' },
    { id: 'b4', type: 'list', ordered: false, items: ['Poin A', 'Poin B'] },
    { id: 'b5', type: 'list', ordered: true, items: ['Langkah 1', 'Langkah 2'] },
    { id: 'b6', type: 'blockquote', text: 'Belajar bersama lebih bermakna.', attribution: 'Wali Kelas IX-H' },
    {
      id: 'b7',
      type: 'image',
      imageUrl: '/uploads/kegiatan.webp',
      imageAlt: 'Dokumentasi kelas',
      imageCaption: 'Suasana ruang kelas',
      imageCredit: 'Tim Dokumentasi',
    },
  ];

  const doc = blocksToTipTapDoc(legacyBlocks);
  assert.equal(validateTipTapDoc(doc, { allowDemo: false }).valid, true);
  const types = (doc.content ?? []).map((n) => n.type);
  assert.deepEqual(types, [
    'paragraph',
    'heading',
    'heading',
    'bulletList',
    'orderedList',
    'blockquote',
    'image',
  ]);
  assert.equal(doc.content?.[1]?.attrs?.level, 2);
  assert.equal(doc.content?.[2]?.attrs?.level, 3);
  assert.equal(doc.content?.[5]?.attrs?.attribution, 'Wali Kelas IX-H');
  assert.equal(doc.content?.[6]?.attrs?.caption, 'Suasana ruang kelas');
  assert.equal(doc.content?.[6]?.attrs?.credit, 'Tim Dokumentasi');
  assert.equal(doc.content?.[6]?.attrs?.alt, 'Dokumentasi kelas');
});

test('validateTipTapDoc menerima dokumen kaya yang valid dan menolak payload terlarang', () => {
  const validDoc: TipTapDoc = {
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 2, textAlign: 'left' },
        content: [{ type: 'text', text: 'Rangkuman Kegiatan' }],
      },
      {
        type: 'paragraph',
        attrs: { textAlign: 'justify', lineHeight: '1.75' },
        content: [
          {
            type: 'text',
            text: 'Teks bergaya lengkap',
            marks: [
              { type: 'bold' },
              { type: 'italic' },
              { type: 'underline' },
              {
                type: 'textStyle',
                attrs: {
                  fontFamily: "'Newsreader', Georgia, serif",
                  fontSize: '18px',
                  color: '#17365D',
                },
              },
              { type: 'highlight', attrs: { color: '#FEF08A' } },
              { type: 'link', attrs: { href: 'https://ixh-hub.my.id/tentang-kami' } },
            ],
          },
        ],
      },
      {
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: [
              {
                type: 'tableHeader',
                attrs: { colspan: 1, rowspan: 1 },
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Kolom 1' }] }],
              },
            ],
          },
          {
            type: 'tableRow',
            content: [
              {
                type: 'tableCell',
                attrs: { colspan: 1, rowspan: 1, backgroundColor: '#F8FAFC' },
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Nilai 1' }] }],
              },
            ],
          },
        ],
      },
      {
        type: 'image',
        attrs: { src: '/uploads/foto-1.webp', alt: 'Foto 1', width: 80, align: 'center' },
      },
      { type: 'youtube', attrs: { videoId: 'dQw4w9WgXcQ', start: 12 } },
      {
        type: 'readAlso',
        attrs: { slug: 'artikel-lain', title: 'Artikel Terkait Lainnya', category: 'Berita' },
      },
      {
        type: 'callout',
        attrs: { tone: 'info', title: 'Catatan Penting' },
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Isi catatan.' }] }],
      },
      {
        type: 'pullQuote',
        attrs: { quote: 'Kebersamaan menguatkan langkah kelas IX-H.', attribution: 'Ketua Kelas' },
      },
      {
        type: 'fileAttachment',
        attrs: {
          url: '/uploads/panduan.pdf',
          filename: 'panduan.pdf',
          sizeBytes: 42000,
          mimeType: 'application/pdf',
        },
      },
      {
        type: 'photoGallery',
        attrs: {
          columns: 2,
          caption: 'Dokumentasi kegiatan',
          images: [
            { src: '/uploads/foto-1.webp', alt: 'Satu' },
            { src: '/uploads/foto-2.webp', alt: 'Dua' },
          ],
        },
      },
    ],
  };

  assert.equal(validateTipTapDoc(validDoc, { allowDemo: false }).valid, true);

  // Unknown node / raw HTML node
  assert.equal(
    validateTipTapDoc({ type: 'doc', content: [{ type: 'rawHtml', attrs: { html: '<b>x</b>' } }] }).valid,
    false,
  );
  // Unknown mark
  assert.equal(
    validateTipTapDoc({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x', marks: [{ type: 'onclick' }] }] }],
    }).valid,
    false,
  );
  // Disallowed link scheme
  assert.equal(
    validateTipTapDoc({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'klik', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }],
        },
      ],
    }).valid,
    false,
  );
  // External image URL
  assert.equal(
    validateTipTapDoc({
      type: 'doc',
      content: [{ type: 'image', attrs: { src: 'https://example.com/pic.jpg' } }],
    }).valid,
    false,
  );
  // Demo image rejected when allowDemo is false
  assert.equal(
    validateTipTapDoc(
      {
        type: 'doc',
        content: [{ type: 'image', attrs: { src: '/demo/diskusi-kelompok-ixh.jpg' } }],
      },
      { allowDemo: false },
    ).valid,
    false,
  );
  // Disallowed font family
  assert.equal(
    validateTipTapDoc({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'x', marks: [{ type: 'textStyle', attrs: { fontFamily: 'Comic Sans MS' } }] }],
        },
      ],
    }).valid,
    false,
  );
  // Disallowed font size
  assert.equal(
    validateTipTapDoc({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'x', marks: [{ type: 'textStyle', attrs: { fontSize: '99px' } }] }],
        },
      ],
    }).valid,
    false,
  );
  // Invalid hex color
  assert.equal(
    validateTipTapDoc({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'x', marks: [{ type: 'textStyle', attrs: { color: 'red;position:fixed' } }] }],
        },
      ],
    }).valid,
    false,
  );
  // Image width out of bounds (5 and 150)
  assert.equal(
    validateTipTapDoc({ type: 'doc', content: [{ type: 'image', attrs: { src: '/uploads/a.webp', width: 5 } }] }).valid,
    false,
  );
  assert.equal(
    validateTipTapDoc({ type: 'doc', content: [{ type: 'image', attrs: { src: '/uploads/a.webp', width: 150 } }] }).valid,
    false,
  );
  // Invalid YouTube ID
  assert.equal(
    validateTipTapDoc({ type: 'doc', content: [{ type: 'youtube', attrs: { videoId: 'not-valid' } }] }).valid,
    false,
  );
  // Oversized doc (> 500 KB)
  const hugeText = 'a'.repeat(520 * 1024);
  assert.equal(
    validateTipTapDoc({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: hugeText }] }],
    }).valid,
    false,
  );
});

test('reading time, TOC heading clamping/dedup, related & prev/next articles', () => {
  assert.equal(computeReadingMinutes(0), 1);
  assert.equal(computeReadingMinutes(400), 2);

  const toc = extractDocToc({
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Pendahuluan' }] },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Pendahuluan' }] },
      { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Detail Acara' }] },
    ],
  });
  assert.equal(toc.length, 3);
  assert.equal(toc[0].level, 2);
  assert.notEqual(toc[0].id, toc[1].id);
  assert.equal(toc[2].level, 3);

  const a1 = makeSampleArticle({ slug: 'a1', category: 'Prestasi', tags: ['lomba', 'sains'], publishedAt: '2026-12-01T08:00:00+07:00' });
  const a2 = makeSampleArticle({ slug: 'a2', category: 'Prestasi', tags: ['lomba'], publishedAt: '2026-12-02T08:00:00+07:00' });
  const a3 = makeSampleArticle({ slug: 'a3', category: 'Pengumuman', tags: ['sains'], publishedAt: '2026-12-03T08:00:00+07:00' });
  const a4 = makeSampleArticle({ slug: 'a4', category: 'Lainnya', tags: ['umum'], publishedAt: '2026-12-04T08:00:00+07:00' });
  const a5 = makeSampleArticle({ slug: 'a5', category: 'Lainnya', tags: ['arsip'], publishedAt: '2026-11-20T08:00:00+07:00' });

  const related = selectRelatedArticles(a1, [a1, a2, a3, a4, a5], 3);
  assert.deepEqual(
    related.map((r) => r.slug),
    ['a2', 'a3', 'a4'],
  );

  const nav = getPrevNextArticles(a2, [a1, a2, a3]);
  assert.equal(nav.prev?.slug, 'a1');
  assert.equal(nav.next?.slug, 'a3');
});

test('getGalleryDisplayMode dan buildMarqueeColumns tidak menggandakan foto < 6', () => {
  assert.equal(getGalleryDisplayMode(0), 'empty');
  assert.equal(getGalleryDisplayMode(1), 'single');
  assert.equal(getGalleryDisplayMode(2), 'grid');
  assert.equal(getGalleryDisplayMode(5), 'grid');
  assert.equal(getGalleryDisplayMode(6), 'marquee');

  assert.deepEqual(buildMarqueeColumns([], 3), []);
  const three = [1, 2, 3];
  assert.deepEqual(buildMarqueeColumns(three, 3), [[1, 2, 3]]);

  const six = [1, 2, 3, 4, 5, 6];
  const cols = buildMarqueeColumns(six, 3);
  assert.equal(cols.length, 3);
  assert.deepEqual(cols.flat().sort((a, b) => a - b), six);
});

test('hexContrastRatio, getAvatarInitials, dan konversi WIB', () => {
  assert.ok(hexContrastRatio('#245A92', '#FFFFFF') >= 4.5);
  assert.ok(hexContrastRatio('#17365D', '#FFFFFF') >= 10);

  assert.equal(getAvatarInitials('Ibu Siti Aminah, S.Pd.'), 'SA');
  assert.equal(getAvatarInitials('Drs. Budi Santoso'), 'BS');
  assert.equal(getAvatarInitials('Rafi'), 'RA');

  const wibInput = isoToWibInputValue('2026-12-10T01:30:00.000Z');
  assert.equal(wibInput, '2026-12-10T08:30');
  const backIso = toWibIsoString('2026-12-10T08:30');
  assert.equal(new Date(backIso).toISOString(), '2026-12-10T01:30:00.000Z');
});

test('resolveRouteMetaAndStatus dan injectRouteHeadIntoHtml untuk artikel dan tag noindex', () => {
  const settings = getDefaultSettings();
  const article = makeSampleArticle({
    slug: 'kegiatan-literasi',
    title: 'Kegiatan Literasi Pagi IX-H',
    tags: ['literasi', 'spensari'],
  });

  const articleMeta = resolveRouteMetaAndStatus('/berita/kegiatan-literasi', {
    settings,
    articles: [article],
  });
  assert.equal(articleMeta.status, 200);
  assert.equal(articleMeta.ogType, 'article');
  assert.equal(articleMeta.noIndex, false);

  const baseHtml = `<!doctype html><html><head>
    <title>Default</title>
    <meta name="description" content="Default" />
    <meta property="og:title" content="Default" />
    <meta property="og:description" content="Default" />
    <meta property="og:type" content="website" />
    <meta property="og:image" content="https://ixh-hub.my.id/assets/og-ixh-default.jpg" />
    <meta name="twitter:image" content="https://ixh-hub.my.id/assets/og-ixh-default.jpg" />
    <link rel="canonical" href="https://ixh-hub.my.id/" />
  </head><body></body></html>`;

  const renderedArticleHtml = injectRouteHeadIntoHtml(baseHtml, articleMeta);
  assert.match(renderedArticleHtml, /property="og:type" content="article"/);
  assert.match(renderedArticleHtml, /property="article:published_time"/);
  assert.match(renderedArticleHtml, /property="article:modified_time"/);
  assert.match(renderedArticleHtml, /property="article:tag" content="literasi"/);

  const tagMeta = resolveRouteMetaAndStatus('/berita?tag=literasi', {
    settings,
    articles: [article],
  });
  assert.equal(tagMeta.status, 200);
  assert.equal(tagMeta.noIndex, true);
  const renderedTagHtml = injectRouteHeadIntoHtml(baseHtml, tagMeta);
  assert.match(renderedTagHtml, /name="robots" content="noindex,\s*(no)?follow"/i);
});

test('parsePastedStudentNames, matchFilenameToStudentIndex, dan assignBulkFilesToStudents', () => {
  const names = parsePastedStudentNames('1. Ahmad Fauzan\n02) Aisyah Putri\n#3 - Bagas Pratama\n\nSiti Rahma');
  assert.deepEqual(names, ['Ahmad Fauzan', 'Aisyah Putri', 'Bagas Pratama', 'Siti Rahma']);

  const students = [
    { number: 1, name: 'Ahmad Fauzan', photoUrl: '/uploads/01.webp' },
    { number: 2, name: 'Aisyah Putri', photoUrl: '' },
    { number: 3, name: 'Bagas Pratama', photoUrl: '' },
    { number: 4, name: 'Citra Lestari', photoUrl: '' },
  ];

  assert.equal(matchFilenameToStudentIndex('02.jpg', students), 1);
  assert.equal(matchFilenameToStudentIndex('absen-03-foto.png', students), 2);
  assert.equal(matchFilenameToStudentIndex('citra_lestari.webp', students), 3);
  assert.equal(matchFilenameToStudentIndex('IMG_20261211_001.jpg', students), null);

  const mockFiles = [
    { name: '03_bagas.jpg' } as File,
    { name: 'IMG_20261211_999.jpg' } as File,
  ];
  const assignments = assignBulkFilesToStudents(mockFiles, students, true);
  assert.equal(assignments[0].targetIndex, 2);
  assert.equal(assignments[0].matchReason, 'number');
  // IMG_... mengisi slot kosong pertama yang belum diambil (#02 -> index 1)
  assert.equal(assignments[1].targetIndex, 1);
  assert.equal(assignments[1].matchReason, 'empty-slot');
});

