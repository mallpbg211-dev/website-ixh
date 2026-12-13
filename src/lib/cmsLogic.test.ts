import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRobotsTxt,
  buildSitemapXml,
  buildTree,
  computePublicStats,
  getInstagramProfileUrl,
  hasSlugCollision,
  injectRouteHeadIntoHtml,
  isArticlePubliclyVisible,
  resolveRouteMetaAndStatus,
  runArticleSeoPreflight,
  sanitizePublicDirectory,
  searchSiteContent,
  slugify,
  toPublicArticleSummary,
  validateGuestbookInput,
  validateInstagramHandle,
  validateStructureHierarchy,
} from './cmsLogic';
import { renderRouteBodyHtml } from './ssrRenderer';
import type { ArticleRecord, ClassOfficerRecord, SiteSettings, StudentRecord } from './types';

function makeArticle(overrides: Partial<ArticleRecord> = {}): ArticleRecord {
  return {
    id: 'art-1',
    kind: 'berita',
    title: 'Upacara Bendera Semester Genap IX-H',
    slug: 'upacara-bendera-semester-genap',
    excerpt: 'Dokumentasi upacara bendera awal semester genap di lapangan SMPN 1 Bojongsari.',
    category: 'Kegiatan Sekolah',
    author: 'Tim Redaksi IX-H',
    status: 'published',
    publishedAt: '2026-08-17T08:00:00.000Z',
    updatedAt: '2026-08-17T09:00:00.000Z',
    featured: true,
    featuredImage: '/assets/aistudio/hero.jpg',
    featuredImageAlt: 'Siswa mengikuti upacara bendera di halaman sekolah',
    blocks: [
      {
        id: 'b-1',
        type: 'paragraph',
        text: 'Seluruh siswa kelas IX-H mengikuti upacara bendera dengan tertib bersama Ibu Nunung, S.Pd di halaman SMPN 1 Bojongsari.',
      },
    ],
    seo: {
      seoTitle: 'Upacara Bendera Semester Genap IX-H | SMPN 1 Bojongsari',
      metaDescription: 'Laporan singkat pelaksanaan upacara bendera awal semester genap oleh kelas IX-H SMPN 1 Bojongsari.',
      canonicalUrl: 'https://ixh-hub.my.id/berita/upacara-bendera-semester-genap',
      ogTitle: 'Upacara Bendera Semester Genap IX-H',
      ogDescription: 'Laporan upacara bendera kelas IX-H.',
      ogImage: '',
      noIndex: false,
    },
    revisions: [],
    ...overrides,
  };
}

test('slugify normalizes accents, spaces, and punctuation', () => {
  assert.equal(slugify('Kunjungan Perpustakaan IX-H 2026!'), 'kunjungan-perpustakaan-ix-h-2026');
  assert.equal(slugify('  Café & Seni   Rupa  '), 'cafe-seni-rupa');
});

test('hasSlugCollision detects duplicates while excluding self', () => {
  const articles = [
    { id: 'a1', slug: 'study-tour-2026' },
    { id: 'a2', slug: 'class-meeting' },
  ];
  assert.equal(hasSlugCollision('study-tour-2026', articles, 'a1'), false);
  assert.equal(hasSlugCollision('study-tour-2026', articles, 'a2'), true);
  assert.equal(hasSlugCollision('baru-2026', articles), false);
});

test('isArticlePubliclyVisible handles published, draft, and scheduled dates', () => {
  const now = new Date('2026-09-01T10:00:00.000Z');
  assert.equal(isArticlePubliclyVisible(makeArticle({ status: 'published' }), now), true);
  assert.equal(isArticlePubliclyVisible(makeArticle({ status: 'draft' }), now), false);
  assert.equal(
    isArticlePubliclyVisible(makeArticle({ status: 'scheduled', scheduledFor: '2026-09-01T09:00:00.000Z' }), now),
    true,
  );
  assert.equal(
    isArticlePubliclyVisible(makeArticle({ status: 'scheduled', scheduledFor: '2026-09-02T09:00:00.000Z' }), now),
    false,
  );
});

test('runArticleSeoPreflight catches missing alt text and duplicate slugs', () => {
  const existing = makeArticle({ id: 'art-other', slug: 'duplikat' });
  const target = makeArticle({
    id: 'art-2',
    slug: 'duplikat',
    featuredImage: '/uploads/foto.jpg',
    featuredImageAlt: '',
  });
  const checks = runArticleSeoPreflight(target, [existing, target], 'https://ixh-hub.my.id');
  const slugCheck = checks.find((c) => c.id === 'slug');
  const altCheck = checks.find((c) => c.id === 'alt-text');
  assert.equal(slugCheck?.status, 'fail');
  assert.equal(altCheck?.status, 'fail');
});

test('buildSitemapXml includes published indexable articles and excludes drafts and noindex', () => {
  const pub = makeArticle({ id: '1', slug: 'kegiatan-satu', status: 'published' });
  const draft = makeArticle({ id: '2', slug: 'draft-rahasia', status: 'draft' });
  const noindex = makeArticle({
    id: '3',
    slug: 'halaman-khusus',
    status: 'published',
    seo: { ...makeArticle().seo, noIndex: true },
  });

  const xml = buildSitemapXml({
    origin: 'https://ixh-hub.my.id',
    articles: [pub, draft, noindex],
    now: new Date('2026-10-01T00:00:00.000Z'),
  });

  assert.match(xml, /https:\/\/ixh-hub\.my\.id\/berita\/kegiatan-satu<\/loc>/);
  assert.doesNotMatch(xml, /draft-rahasia/);
  assert.doesNotMatch(xml, /halaman-khusus/);
  assert.doesNotMatch(xml, /\/admin/);
});

test('buildRobotsTxt disallows admin and points to sitemap', () => {
  const txt = buildRobotsTxt('https://ixh-hub.my.id');
  assert.match(txt, /Disallow: \/admin/);
  assert.match(txt, /Sitemap: https:\/\/ixh-hub\.my\.id\/sitemap\.xml/);
});

test('computePublicStats counts only published items', () => {
  const stats = computePublicStats({
    settings: { studentCount: 32 } as SiteSettings,
    structure: [
      { id: '1', name: 'Ibu Nunung, S.Pd', role: 'Wali Kelas', isHomeroom: true, order: 1, published: true },
      { id: '2', name: '', role: 'Ketua Kelas', isHomeroom: false, order: 2, published: false },
    ],
    gallery: [
      {
        id: 'g1',
        title: 'Foto 1',
        category: 'Sekolah',
        caption: 'Test',
        imageUrl: '/x.jpg',
        imageAlt: 'x',
        featured: false,
        published: true,
        createdAt: '2026-08-01',
      },
    ],
    articles: [makeArticle({ status: 'published' }), makeArticle({ id: '2', status: 'draft' })],
    events: [],
    now: new Date('2026-10-01T00:00:00.000Z'),
  });

  assert.deepEqual(stats, {
    students: 32,
    officers: 1,
    galleryPhotos: 1,
    articlesAndEvents: 1,
  });
});

test('validateGuestbookInput enforces lengths and honeypot', () => {
  const honeypotHit = validateGuestbookInput({
    senderName: 'Budi',
    message: 'Halo kelas IX-H semoga sukses selalu!',
    website: 'http://spam.example',
  });
  assert.equal(honeypotHit.valid, false);

  const tooShort = validateGuestbookInput({
    senderName: 'A',
    message: 'Hai',
  });
  assert.equal(tooShort.valid, false);

  const valid = validateGuestbookInput({
    senderName: '  Alumni 2025  ',
    senderRole: ' Alumni ',
    message: '  Semangat belajar untuk seluruh siswa kelas IX-H SPENSARI!  ',
  });
  assert.equal(valid.valid, true);
  if (valid.valid) {
    assert.equal(valid.clean.senderName, 'Alumni 2025');
    assert.equal(valid.clean.senderRole, 'Alumni');
  }
});

test('searchSiteContent finds pages and published articles only', () => {
  const res = searchSiteContent('upacara', {
    articles: [
      makeArticle({ title: 'Upacara Hari Kemerdekaan', slug: 'upacara-kemerdekaan', status: 'published' }),
      makeArticle({ id: 'd1', title: 'Upacara Draft Rahasia', slug: 'upacara-draft', status: 'draft' }),
    ],
    events: [],
    students: [],
    structure: [],
  });
  assert.equal(res.length, 1);
  assert.equal(res[0].href, '/berita/upacara-kemerdekaan');
});

test('buildTree builds 7-node hierarchy, handles missing parents, and detects cycles', () => {
  const sevenNodes: ClassOfficerRecord[] = [
    { id: 'wali', name: 'Ibu Nunung, S.Pd', role: 'Wali Kelas', isHomeroom: true, order: 1, published: true },
    { id: 'ketua', name: 'Ketua', role: 'Ketua Kelas', isHomeroom: false, parentId: 'wali', order: 2, published: true },
    { id: 'wakil', name: 'Wakil', role: 'Wakil Ketua', isHomeroom: false, parentId: 'ketua', order: 3, published: true },
    { id: 'sek2', name: 'Sek 2', role: 'Sekretaris 2', isHomeroom: false, parentId: 'wakil', order: 5, published: true },
    { id: 'sek1', name: 'Sek 1', role: 'Sekretaris 1', isHomeroom: false, parentId: 'wakil', order: 4, published: true },
    { id: 'ben1', name: 'Ben 1', role: 'Bendahara 1', isHomeroom: false, parentId: 'wakil', order: 6, published: true },
    { id: 'ben2', name: 'Ben 2', role: 'Bendahara 2', isHomeroom: false, parentId: 'wakil', order: 7, published: true },
  ];
  const tree = buildTree(sevenNodes);
  assert.equal(tree.hasCycles, false);
  assert.equal(tree.missingParentIds.length, 0);
  assert.equal(tree.roots.length, 1);
  assert.equal(tree.roots[0].children[0].officer.id, 'ketua');
  const wakilChildren = tree.roots[0].children[0].children[0].children.map((c) => c.officer.id);
  assert.deepEqual(wakilChildren, ['sek1', 'sek2', 'ben1', 'ben2']);

  // Missing parent falls back under homeroom
  const orphanRes = buildTree([
    { id: 'wali', name: 'Wali', role: 'Wali Kelas', isHomeroom: true, order: 1, published: true },
    { id: 'o1', name: 'Anak', role: 'Pengurus', isHomeroom: false, parentId: 'tidak-ada', order: 2, published: true },
  ]);
  assert.deepEqual(orphanRes.missingParentIds, ['tidak-ada']);
  assert.equal(orphanRes.roots[0].children[0].officer.id, 'o1');

  // Cycle detection
  const cycleRes = buildTree([
    { id: 'wali', name: 'Wali', role: 'Wali Kelas', isHomeroom: true, order: 1, published: true },
    { id: 'a', name: 'A', role: 'Ketua', isHomeroom: false, parentId: 'b', order: 2, published: true },
    { id: 'b', name: 'B', role: 'Wakil', isHomeroom: false, parentId: 'a', order: 3, published: true },
  ]);
  assert.equal(cycleRes.hasCycles, true);
});

test('validateStructureHierarchy enforces single homeroom, valid parentId, no cycles, and unique studentId', () => {
  const valid: ClassOfficerRecord[] = [
    { id: 'wali', name: 'Wali', role: 'Wali Kelas', isHomeroom: true, order: 1, published: true },
    { id: 'ketua', name: 'Ketua', role: 'Ketua Kelas', isHomeroom: false, parentId: 'wali', studentId: 'student-01', order: 2, published: true },
  ];
  assert.equal(validateStructureHierarchy(valid).valid, true);

  // Self parent
  assert.equal(
    validateStructureHierarchy([
      { id: 'wali', name: 'Wali', role: 'Wali Kelas', isHomeroom: true, order: 1, published: true },
      { id: 'ketua', name: 'Ketua', role: 'Ketua Kelas', isHomeroom: false, parentId: 'ketua', order: 2, published: true },
    ]).valid,
    false,
  );

  // Cycle
  assert.equal(
    validateStructureHierarchy([
      { id: 'wali', name: 'Wali', role: 'Wali Kelas', isHomeroom: true, order: 1, published: true },
      { id: 'a', name: 'A', role: 'Ketua', isHomeroom: false, parentId: 'b', order: 2, published: true },
      { id: 'b', name: 'B', role: 'Wakil', isHomeroom: false, parentId: 'a', order: 3, published: true },
    ]).valid,
    false,
  );

  // Duplicate studentId
  assert.equal(
    validateStructureHierarchy([
      { id: 'wali', name: 'Wali', role: 'Wali Kelas', isHomeroom: true, order: 1, published: true },
      { id: 'a', name: 'A', role: 'Ketua', isHomeroom: false, parentId: 'wali', studentId: 'student-07', order: 2, published: true },
      { id: 'b', name: 'B', role: 'Wakil', isHomeroom: false, parentId: 'a', studentId: 'student-07', order: 3, published: true },
    ]).valid,
    false,
  );

  // Invalid studentId format
  assert.equal(
    validateStructureHierarchy([
      { id: 'wali', name: 'Wali', role: 'Wali Kelas', isHomeroom: true, order: 1, published: true },
      { id: 'a', name: 'A', role: 'Ketua', isHomeroom: false, parentId: 'wali', studentId: 'student-99', order: 2, published: true },
    ]).valid,
    false,
  );

  // Homeroom cannot have parentId or studentId
  assert.equal(
    validateStructureHierarchy([
      { id: 'wali', name: 'Wali', role: 'Wali Kelas', isHomeroom: true, studentId: 'student-01', order: 1, published: true },
    ]).valid,
    false,
  );
});

test('validateInstagramHandle and getInstagramProfileUrl validate and normalize handles', () => {
  assert.deepEqual(validateInstagramHandle('ixh.official_9'), { valid: true, normalized: '@ixh.official_9' });
  assert.deepEqual(validateInstagramHandle('@spensari'), { valid: true, normalized: '@spensari' });
  assert.deepEqual(validateInstagramHandle(''), { valid: true, normalized: '' });
  assert.equal(validateInstagramHandle('https://instagram.com/bad').valid, false);
  assert.equal(getInstagramProfileUrl('@siswa.ixh'), 'https://instagram.com/siswa.ixh');
  assert.equal(getInstagramProfileUrl(''), null);
});

test('sanitizePublicDirectory strips photoUrl/photoAlt when hidePhoto is true and propagates to linked officer', () => {
  const students: StudentRecord[] = [
    {
      number: 1,
      id: 'student-01',
      name: 'Siswa Terbuka',
      photoUrl: '/uploads/s1.jpg',
      photoAlt: 'Siswa 1',
      hidePhoto: false,
      published: true,
    },
    {
      number: 2,
      id: 'student-02',
      name: 'Siswa Tersembunyi',
      photoUrl: '/uploads/rahasia.jpg',
      photoAlt: 'Siswa 2',
      hidePhoto: true,
      published: true,
    },
    {
      number: 3,
      id: 'student-03',
      name: '',
      photoUrl: '/uploads/x.jpg',
      hidePhoto: false,
      published: true,
    },
  ];
  const structure: ClassOfficerRecord[] = [
    { id: 'wali', name: 'Ibu Nunung, S.Pd', role: 'Wali Kelas', isHomeroom: true, order: 1, published: true },
    { id: 'ketua', name: 'Siswa Terbuka', role: 'Ketua', isHomeroom: false, parentId: 'wali', studentId: 'student-01', order: 2, published: true },
    { id: 'wakil', name: 'Siswa Tersembunyi', role: 'Wakil', isHomeroom: false, parentId: 'ketua', studentId: 'student-02', photoUrl: '/uploads/pengurus.jpg', photoAlt: 'Alt pengurus', order: 3, published: true },
  ];

  const result = sanitizePublicDirectory({ students, structure });
  assert.equal(result.students.length, 2);
  assert.equal(result.students[0].photoUrl, '/uploads/s1.jpg');
  assert.equal(result.students[1].photoUrl, '');
  assert.equal(result.students[1].photoAlt, '');

  const ketua = result.structure.find((o) => o.id === 'ketua');
  const wakil = result.structure.find((o) => o.id === 'wakil');
  assert.equal(ketua?.photoUrl, '/uploads/s1.jpg');
  assert.equal(wakil?.photoUrl, '');
  assert.equal(wakil?.photoAlt, '');
});

test('resolveRouteMetaAndStatus returns real 404 status for unknown routes and missing article slugs and injects HTML meta', () => {
  const settings = {
    siteOrigin: 'https://ixh-hub.my.id',
    className: 'IX-H',
    schoolName: 'SMPN 1 Bojongsari',
    tagline: 'Together We Learn, Together We Grow',
    heroIntro: 'Selamat datang di portal IX-H.',
    aboutIntro: 'Profil resmi kelas IX-H.',
    homeroomTeacher: 'Ibu Nunung, S.Pd',
    studentCount: 32,
  } as SiteSettings;
  const articles = [makeArticle({ slug: 'kegiatan-penting', title: 'Kegiatan Penting IX-H' })];

  const homeMeta = resolveRouteMetaAndStatus('/', { settings, articles });
  assert.equal(homeMeta.status, 200);
  assert.equal(homeMeta.canonical, 'https://ixh-hub.my.id/');

  const membersMeta = resolveRouteMetaAndStatus('/anggota/', { settings, articles });
  assert.equal(membersMeta.status, 200);
  assert.equal(membersMeta.canonical, 'https://ixh-hub.my.id/anggota');

  const artMeta = resolveRouteMetaAndStatus('/berita/kegiatan-penting', { settings, articles });
  assert.equal(artMeta.status, 200);
  assert.equal(artMeta.canonical, 'https://ixh-hub.my.id/berita/upacara-bendera-semester-genap');

  const missingArt = resolveRouteMetaAndStatus('/berita/tidak-ada-slug', { settings, articles });
  assert.equal(missingArt.status, 404);
  assert.equal(missingArt.noIndex, true);

  const missingPage = resolveRouteMetaAndStatus('/halaman-palsu', { settings, articles });
  assert.equal(missingPage.status, 404);
  assert.equal(missingPage.noIndex, true);

  const sampleHtml = `<html><head><title>Old</title><meta name="description" content="old" /><meta property="og:title" content="old" /><meta property="og:description" content="old" /><meta property="og:image" content="old" /><meta name="twitter:image" content="old" /><link rel="canonical" href="old" /></head><body><div id="root"></div></body></html>`;
  const injected = injectRouteHeadIntoHtml(sampleHtml, missingPage);
  assert.match(injected, /<title>404 Halaman Tidak Ditemukan \| Kelas IX-H<\/title>/);
  assert.match(injected, /<meta name="robots" content="noindex, nofollow" \/>/);

  const injectedHome = injectRouteHeadIntoHtml(sampleHtml, homeMeta, '<main><h1>IX-H</h1></main>');
  assert.match(injectedHome, /<script type="application\/ld\+json">.*"@type":"WebSite".*<\/script>/);
  assert.match(injectedHome, /<div id="root"><main><h1>IX-H<\/h1><\/main><\/div>/);

  const injectedArt = injectRouteHeadIntoHtml(sampleHtml, artMeta);
  assert.match(injectedArt, /<script type="application\/ld\+json">.*"@type":"NewsArticle".*<\/script>/);
});

test('toPublicArticleSummary strips full body/blocks/revisions while retaining summary metadata', () => {
  const full = makeArticle({
    readingMinutes: undefined,
    revisions: [
      { timestamp: '2026-08-17T08:00:00.000Z', summary: 'x', editor: 'Admin' },
    ],
    legacyBlocksBackup: [{ id: 'old', type: 'paragraph', text: 'lama' }],
    body: {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Konten lengkap artikel IX-H.' }] }],
    },
  });
  const summary = toPublicArticleSummary(full);
  assert.equal(summary.slug, full.slug);
  assert.equal(summary.title, full.title);
  assert.equal(summary.readingMinutes, 1);
  assert.equal('body' in summary, false);
  assert.equal('blocks' in summary, false);
  assert.equal('revisions' in summary, false);
  assert.equal('legacyBlocksBackup' in summary, false);
});

test('renderRouteBodyHtml renders full escaped article SSR content and public route HTML', () => {
  const settings = {
    siteOrigin: 'https://ixh-hub.my.id',
    className: 'IX-H',
    schoolName: 'SMPN 1 Bojongsari',
    schoolShortName: 'SPENSARI',
    tagline: 'Together We Learn, Together We Grow',
    heroEyebrow: 'Kelas Resmi',
    heroTitleLine1: 'Together We Learn,',
    heroTitleLine2: 'Together We Grow',
    heroIntro: 'Portal resmi kelas IX-H.',
    aboutIntro: 'Profil resmi kelas IX-H.',
    vision: 'Berprestasi.',
    mission: ['Belajar aktif'],
    homeroomTeacher: 'Ibu Nunung, S.Pd',
    studentCount: 32,
  } as SiteSettings;
  const article = makeArticle({
    slug: 'ssr-artikel',
    title: 'Judul <script>alert(1)</script> SSR',
    body: {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Bagian Pertama' }] },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Isi paragraf lengkap untuk crawler & tanpa JS.',
              marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
            },
          ],
        },
      ],
    },
  });

  const articleHtml = renderRouteBodyHtml('/berita/ssr-artikel', {
    settings,
    articles: [article],
    events: [],
    students: [],
    structure: [],
    gallery: [],
    guestbook: [],
  });
  assert.match(articleHtml, /<h1>Judul &lt;script&gt;alert\(1\)&lt;\/script&gt; SSR<\/h1>/);
  assert.match(articleHtml, /<h2(?:\s+[^>]*)?>Bagian Pertama<\/h2>/);
  assert.match(articleHtml, /Isi paragraf lengkap untuk crawler &amp; tanpa JS\./);
  assert.doesNotMatch(articleHtml, /javascript:alert/);
  assert.doesNotMatch(articleHtml, /<script/);

  const homeHtml = renderRouteBodyHtml('/', {
    settings,
    articles: [article],
    events: [],
    students: [],
    structure: [],
    gallery: [],
    guestbook: [],
  });
  assert.match(homeHtml, /Together We Learn/);
  assert.match(homeHtml, /\/berita\/ssr-artikel/);
});


