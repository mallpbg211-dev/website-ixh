import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import compression from 'compression';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { createServer as createViteServer } from 'vite';
import {
  buildRobotsTxt,
  buildSitemapXml,
  computePublicStats,
  getApprovedGuestbook,
  getCanonicalArticleUrl,
  hasSlugCollision,
  injectRouteHeadIntoHtml,
  isArticlePubliclyVisible,
  isSafeUrl,
  resolveRouteMetaAndStatus,
  sanitizePublicDirectory,
  slugify,
  validateArticleInput,
  validateEventInput,
  validateGuestbookInput,
  validateInstagramHandle,
  validateSettingsInput,
  validateStructureHierarchy,
} from './src/lib/cmsLogic';
import type {
  AdminDashboardPayload,
  ArticleRecord,
  ClassOfficerRecord,
  EventRecord,
  GalleryItemRecord,
  MediaAsset,
  PublicSitePayload,
  SiteSettings,
  StudentRecord,
} from './src/lib/types';
import {
  assertAdminAuthConfigOnStartup,
  checkGuestbookRateLimit,
  checkLoginRateLimit,
  clearAdminSessionCookie,
  createSessionToken,
  getAdminSession,
  recordLoginFailure,
  requireAdminAuth,
  resetLoginFailures,
  setAdminSessionCookie,
  validateUploadedImageBuffer,
  verifyAdminCredentials,
} from './server/auth';
import { contentStore } from './server/contentStore';

const PORT = Number(process.env.PORT) || 3000;
const MAX_PENDING_GUESTBOOK = 200;

async function startServer(): Promise<void> {
  assertAdminAuthConfigOnStartup();
  contentStore.init();

  const isProd = process.env.NODE_ENV === 'production';
  const app = express();
  app.set('trust proxy', 1);

  app.use(compression());

  const isPreviewHost = (req: Request): boolean => {
    if (!isProd) return true;
    if (process.env.ALLOW_PREVIEW_IFRAME === 'true') return true;
    const host = String(
      req.headers['x-forwarded-host'] || req.hostname || req.headers.host || '',
    )
      .split(',')[0]
      .trim()
      .toLowerCase();
    return (
      host.startsWith('localhost') ||
      host.startsWith('127.0.0.1') ||
      host.endsWith('.run.app') ||
      host.endsWith('.googleusercontent.com') ||
      host.endsWith('.usercontent.goog')
    );
  };

  const baseCspDirectives = {
    defaultSrc: ["'self'"],
    scriptSrc: isProd ? ["'self'"] : ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    fontSrc: ["'self'", 'data:'],
    imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
    connectSrc: isProd ? ["'self'"] : ["'self'", 'ws:', 'wss:'],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
  };

  const previewHelmet = helmet({
    contentSecurityPolicy: {
      directives: {
        ...baseCspDirectives,
        frameAncestors: [
          "'self'",
          'https://aistudio.google.com',
          'https://*.google.com',
          'https://*.googleusercontent.com',
          'https://*.usercontent.goog',
          'https://*.gstatic.com',
          'https://*.run.app',
          'http://localhost:*',
          'http://127.0.0.1:*',
        ],
        upgradeInsecureRequests: null,
      },
    },
    xContentTypeOptions: true,
    frameguard: false,
    crossOriginOpenerPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    strictTransportSecurity: isProd,
  });

  const strictProdHelmet = helmet({
    contentSecurityPolicy: {
      directives: {
        ...baseCspDirectives,
        frameAncestors: ["'none'"],
      },
    },
    xContentTypeOptions: true,
    frameguard: { action: 'deny' },
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    strictTransportSecurity: true,
  });

  app.use((req, res, next) => {
    if (isPreviewHost(req)) {
      previewHelmet(req, res, next);
    } else {
      strictProdHelmet(req, res, next);
    }
  });

  // Aturan canonical tunggal: redirect 301 bila ada trailing slash pada rute selain root
  app.use((req, res, next) => {
    if (
      (req.method === 'GET' || req.method === 'HEAD') &&
      req.path.length > 1 &&
      req.path.endsWith('/') &&
      !req.path.startsWith('/api/') &&
      !req.path.startsWith('/uploads/') &&
      !req.path.startsWith('/assets/')
    ) {
      const cleanPath = req.path.replace(/\/+$/, '') || '/';
      const qsIdx = req.originalUrl.indexOf('?');
      const qs = qsIdx >= 0 ? req.originalUrl.slice(qsIdx) : '';
      res.redirect(301, `${cleanPath}${qs}`);
      return;
    }
    next();
  });

  const smallJsonParser = express.json({ limit: '32kb' });
  const mediaJsonParser = express.json({ limit: '8mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/admin/media') {
      mediaJsonParser(req, res, next);
    } else {
      smallJsonParser(req, res, next);
    }
  });

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    const bodyErr = err as { status?: number; type?: string } | null;
    if (bodyErr && (bodyErr.type === 'entity.too.large' || bodyErr.status === 413)) {
      res.status(413).json({ error: 'Ukuran data permintaan melebihi batas yang diizinkan.' });
      return;
    }
    if (bodyErr && (bodyErr.type === 'entity.parse.failed' || bodyErr.status === 400)) {
      res.status(400).json({ error: 'Format JSON permintaan tidak valid.' });
      return;
    }
    next(err);
  });

  app.use('/uploads', express.static(contentStore.getUploadRoot()));

  // SEO endpoints generated from actual published content
  app.get('/robots.txt', (_req, res) => {
    const settings = contentStore.getSettings();
    res.type('text/plain').send(buildRobotsTxt(settings.siteOrigin));
  });

  app.get('/sitemap.xml', (_req, res) => {
    const settings = contentStore.getSettings();
    const articles = contentStore.getArticles();
    const xml = buildSitemapXml({
      origin: settings.siteOrigin,
      articles,
    });
    res.type('application/xml').send(xml);
  });

  let cachedPublicPayload: PublicSitePayload | null = null;
  let cachedNextScheduledTs = Number.POSITIVE_INFINITY;

  const invalidatePublicCache = () => {
    cachedPublicPayload = null;
    cachedNextScheduledTs = Number.POSITIVE_INFINITY;
  };

  const getPublicPayload = (): PublicSitePayload => {
    const now = new Date();
    if (cachedPublicPayload && now.getTime() < cachedNextScheduledTs) {
      return cachedPublicPayload;
    }

    const settings = contentStore.getSettings();
    const allArticles = contentStore.getArticles();
    const allEvents = contentStore.getEvents();
    const allStudents = contentStore.getStudents();
    const allStructure = contentStore.getStructure();
    const allGallery = contentStore.getGallery();
    const allGuestbook = contentStore.getGuestbook();

    let nextScheduled = Number.POSITIVE_INFINITY;
    for (const art of allArticles) {
      if (art.status === 'scheduled' && art.scheduledFor) {
        const ts = new Date(art.scheduledFor).getTime();
        if (!Number.isNaN(ts) && ts > now.getTime() && ts < nextScheduled) {
          nextScheduled = ts;
        }
      }
    }

    const cleanDirectory = sanitizePublicDirectory({
      students: allStudents,
      structure: allStructure,
    });

    const payload: PublicSitePayload = {
      settings,
      stats: computePublicStats({
        settings,
        structure: allStructure,
        gallery: allGallery,
        articles: allArticles,
        events: allEvents,
        now,
      }),
      articles: allArticles
        .filter((a) => isArticlePubliclyVisible(a, now))
        .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()),
      events: allEvents
        .filter((e) => e.publishStatus === 'published')
        .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()),
      students: cleanDirectory.students,
      structure: cleanDirectory.structure,
      gallery: allGallery
        .filter((g) => g.published)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
      guestbook: getApprovedGuestbook(allGuestbook),
    };

    cachedPublicPayload = payload;
    cachedNextScheduledTs = nextScheduled;
    return payload;
  };

  // Public read API (excludes drafts, unapproved guestbook, unpublished students)
  app.get('/api/public/site', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json(getPublicPayload());
  });

  // Public Guestbook submission (moderation queue)
  app.post('/api/guestbook', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkGuestbookRateLimit(ip)) {
      res.status(429).json({
        error: 'Terlalu banyak kiriman dalam waktu singkat. Silakan coba lagi sebentar.',
      });
      return;
    }

    const validation = validateGuestbookInput({
      senderName: String(req.body?.senderName ?? ''),
      senderRole: String(req.body?.senderRole ?? ''),
      message: String(req.body?.message ?? ''),
      website: String(req.body?.website ?? ''),
    });

    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const messages = contentStore.getGuestbook();
    const pendingCount = messages.filter((m) => m.status === 'pending').length;
    if (pendingCount >= MAX_PENDING_GUESTBOOK) {
      res.status(429).json({
        error: 'Antrean moderasi buku tamu sedang penuh. Silakan coba lagi setelah admin memoderasi pesan sebelumnya.',
      });
      return;
    }

    const entry = {
      id: `gb-${crypto.randomUUID().slice(0, 8)}`,
      senderName: validation.clean.senderName,
      senderRole: validation.clean.senderRole || 'Pengunjung',
      message: validation.clean.message,
      status: 'pending' as const,
      createdAt: new Date().toISOString(),
    };

    messages.unshift(entry);
    contentStore.saveGuestbook(messages);

    res.status(201).json({
      ok: true,
      message: 'Pesanmu akan tampil setelah disetujui admin.',
    });
  });

  // Admin Auth routes
  app.get('/api/admin/session', (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    const session = getAdminSession(req);
    if (!session) {
      res.json({ authenticated: false });
      return;
    }
    res.json({
      authenticated: true,
      username: session.user,
      csrfToken: session.csrf,
    });
  });

  app.post('/api/admin/login', (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    const ip = req.ip || 'unknown';
    const limit = checkLoginRateLimit(ip);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      res.status(429).json({
        error: 'Terlalu banyak percobaan masuk yang gagal. Silakan coba lagi nanti.',
      });
      return;
    }

    const username = String(req.body?.username ?? '');
    const password = String(req.body?.password ?? '');
    if (!verifyAdminCredentials(username, password)) {
      recordLoginFailure(ip);
      res.status(401).json({ error: 'Username atau kata sandi admin tidak valid.' });
      return;
    }

    resetLoginFailures(ip);
    const { token, csrf } = createSessionToken(username.trim());
    setAdminSessionCookie(res, token, req);
    res.json({ authenticated: true, username: username.trim(), csrfToken: csrf });
  });

  app.post('/api/admin/logout', requireAdminAuth, (req, res) => {
    clearAdminSessionCookie(res, req);
    res.json({ authenticated: false });
  });

  // Protected Admin Dashboard & CRUD routes
  app.get('/api/admin/dashboard', requireAdminAuth, (_req, res) => {
    const articles = contentStore.getArticles();
    const events = contentStore.getEvents();
    const students = contentStore.getStudents();
    const structure = contentStore.getStructure();
    const gallery = contentStore.getGallery();
    const guestbook = contentStore.getGuestbook();
    const media = contentStore.getMedia();
    const settings = contentStore.getSettings();

    const now = new Date();
    const recentEdits = [
      ...articles.map((a) => ({
        id: a.id,
        title: a.title,
        type: a.kind === 'pengumuman' ? 'Pengumuman' : 'Berita',
        updatedAt: a.updatedAt,
        status: a.status,
      })),
      ...events.map((e) => ({
        id: e.id,
        title: e.title,
        type: 'Agenda',
        updatedAt: e.updatedAt,
        status: e.publishStatus,
      })),
    ]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 8);

    const payload: AdminDashboardPayload = {
      counts: {
        publishedArticles: articles.filter((a) => a.status === 'published').length,
        draftArticles: articles.filter((a) => a.status === 'draft' || a.status === 'review').length,
        scheduledArticles: articles.filter((a) => a.status === 'scheduled').length,
        archivedArticles: articles.filter((a) => a.status === 'archived').length,
        upcomingEvents: events.filter(
          (e) => e.publishStatus === 'published' && new Date(e.startDate).getTime() >= now.getTime(),
        ).length,
        pendingGuestbook: guestbook.filter((g) => g.status === 'pending').length,
        approvedGuestbook: guestbook.filter((g) => g.status === 'approved').length,
        verifiedStudents: students.filter((s) => s.published && s.name.trim().length > 0).length,
        galleryItems: gallery.length,
      },
      recentEdits,
      articles,
      events,
      students,
      structure,
      gallery,
      guestbook,
      media,
      settings,
    };

    res.json(payload);
  });

  // Save/Create/Update Article
  app.post('/api/admin/articles', requireAdminAuth, (req, res) => {
    const incoming = req.body as Partial<ArticleRecord>;
    const schemaCheck = validateArticleInput(incoming);
    if (!schemaCheck.valid) {
      res.status(400).json({ error: schemaCheck.error });
      return;
    }

    const settings = contentStore.getSettings();
    const articles = contentStore.getArticles();

    const title = String(incoming.title ?? '').trim();
    const rawSlug = String(incoming.slug ?? '').trim() || title;
    const cleanSlug = slugify(rawSlug);

    if (!cleanSlug) {
      res.status(400).json({ error: 'Slug artikel tidak valid.' });
      return;
    }
    if (hasSlugCollision(cleanSlug, articles, incoming.id)) {
      res.status(409).json({ error: `Slug "${cleanSlug}" sudah dipakai oleh artikel lain.` });
      return;
    }

    const nowIso = new Date().toISOString();
    const existingIdx = incoming.id ? articles.findIndex((a) => a.id === incoming.id) : -1;
    const prev = existingIdx >= 0 ? articles[existingIdx] : null;

    const record: ArticleRecord = {
      id: prev?.id ?? `art-${crypto.randomUUID().slice(0, 8)}`,
      kind: incoming.kind === 'pengumuman' ? 'pengumuman' : 'berita',
      title,
      slug: cleanSlug,
      excerpt: String(incoming.excerpt ?? '').trim(),
      category: String(incoming.category ?? 'Kegiatan Sekolah').trim() || 'Kegiatan Sekolah',
      author: String(incoming.author ?? 'Tim Redaksi IX-H').trim() || 'Tim Redaksi IX-H',
      status: incoming.status ?? 'draft',
      publishedAt: incoming.publishedAt || nowIso,
      scheduledFor: incoming.scheduledFor,
      updatedAt: nowIso,
      featured: Boolean(incoming.featured),
      featuredImage: incoming.featuredImage || '',
      featuredImageAlt: incoming.featuredImageAlt || '',
      featuredImageCaption: incoming.featuredImageCaption || '',
      featuredImageCredit: incoming.featuredImageCredit || '',
      blocks: Array.isArray(incoming.blocks) ? incoming.blocks : [],
      seo: {
        seoTitle: incoming.seo?.seoTitle || title,
        metaDescription: incoming.seo?.metaDescription || String(incoming.excerpt ?? '').trim(),
        canonicalUrl:
          incoming.seo?.canonicalUrl || getCanonicalArticleUrl(settings.siteOrigin, cleanSlug),
        ogTitle: incoming.seo?.ogTitle || incoming.seo?.seoTitle || title,
        ogDescription:
          incoming.seo?.ogDescription ||
          incoming.seo?.metaDescription ||
          String(incoming.excerpt ?? '').trim(),
        ogImage: incoming.seo?.ogImage || incoming.featuredImage || '',
        noIndex: Boolean(incoming.seo?.noIndex),
      },
      revisions: [
        {
          timestamp: nowIso,
          summary: prev ? `Diperbarui (${incoming.status ?? prev.status})` : 'Artikel dibuat',
          editor: 'Admin IX-H',
        },
        ...(prev?.revisions ?? []),
      ].slice(0, 20),
    };

    if (existingIdx >= 0) {
      articles[existingIdx] = record;
    } else {
      articles.unshift(record);
    }

    contentStore.saveArticles(articles);
    invalidatePublicCache();
    res.json({ article: record });
  });

  app.delete('/api/admin/articles/:id', requireAdminAuth, (req, res) => {
    const articles = contentStore.getArticles();
    const filtered = articles.filter((a) => a.id !== req.params.id);
    if (filtered.length === articles.length) {
      res.status(404).json({ error: 'Artikel tidak ditemukan.' });
      return;
    }
    contentStore.saveArticles(filtered);
    invalidatePublicCache();
    res.json({ ok: true });
  });

  // Events CRUD
  app.post('/api/admin/events', requireAdminAuth, (req, res) => {
    const incoming = req.body as Partial<EventRecord>;
    const events = contentStore.getEvents();
    const existingIdx = incoming.id ? events.findIndex((e) => e.id === incoming.id) : -1;
    const evCheck = validateEventInput(incoming, events, incoming.id);
    if (!evCheck.valid) {
      res.status(400).json({ error: evCheck.error });
      return;
    }

    const nowIso = new Date().toISOString();
    const title = String(incoming.title ?? '').trim();

    const record: EventRecord = {
      id: existingIdx >= 0 ? events[existingIdx].id : `ev-${crypto.randomUUID().slice(0, 8)}`,
      title,
      slug: evCheck.cleanSlug,
      description: String(incoming.description ?? '').trim(),
      venue: String(incoming.venue ?? 'SMPN 1 Bojongsari').trim(),
      organizer: String(incoming.organizer ?? 'Kelas IX-H').trim(),
      startDate: incoming.startDate || nowIso,
      endDate: incoming.endDate || undefined,
      eventStatus: incoming.eventStatus ?? 'scheduled',
      publishStatus: incoming.publishStatus ?? 'draft',
      featuredImage: incoming.featuredImage || '',
      featuredImageAlt: incoming.featuredImageAlt || '',
      reportUrl: incoming.reportUrl || '',
      updatedAt: nowIso,
    };

    if (existingIdx >= 0) {
      events[existingIdx] = record;
    } else {
      events.unshift(record);
    }
    contentStore.saveEvents(events);
    invalidatePublicCache();
    res.json({ event: record });
  });

  app.delete('/api/admin/events/:id', requireAdminAuth, (req, res) => {
    const events = contentStore.getEvents();
    const next = events.filter((e) => e.id !== req.params.id);
    contentStore.saveEvents(next);
    invalidatePublicCache();
    res.json({ ok: true });
  });

  // Students 32-roster save
  app.put('/api/admin/students', requireAdminAuth, (req, res) => {
    const incoming = req.body?.students as StudentRecord[] | undefined;
    if (!Array.isArray(incoming) || incoming.length !== 32) {
      res.status(400).json({ error: 'Daftar siswa harus tepat 32 entri.' });
      return;
    }
    const sanitized: StudentRecord[] = [];
    for (let idx = 0; idx < incoming.length; idx++) {
      const s = incoming[idx];
      const igCheck = validateInstagramHandle(s.instagramHandle);
      if (!igCheck.valid) {
        res.status(400).json({ error: `Siswa #${idx + 1}: ${igCheck.error}` });
        return;
      }
      const photoUrl = String(s.photoUrl ?? '').trim();
      if (!isSafeUrl(photoUrl)) {
        res.status(400).json({ error: `Siswa #${idx + 1}: URL foto siswa tidak valid.` });
        return;
      }
      const cleanName = String(s.name ?? '').trim();
      sanitized.push({
        number: idx + 1,
        id: `student-${String(idx + 1).padStart(2, '0')}`,
        name: cleanName,
        roleLabel: String(s.roleLabel ?? '').trim(),
        bio: String(s.bio ?? '').trim(),
        photoUrl,
        photoAlt: String(s.photoAlt ?? '').trim(),
        instagramHandle: igCheck.normalized,
        hidePhoto: Boolean(s.hidePhoto),
        published: Boolean(s.published) && cleanName.length > 0,
      });
    }
    contentStore.saveStudents(sanitized);
    invalidatePublicCache();
    res.json({ students: sanitized });
  });

  // Structure save
  app.put('/api/admin/structure', requireAdminAuth, (req, res) => {
    const incoming = req.body?.structure as ClassOfficerRecord[] | undefined;
    if (!Array.isArray(incoming)) {
      res.status(400).json({ error: 'Format struktur kelas tidak valid.' });
      return;
    }
    const sanitized: ClassOfficerRecord[] = [];
    for (let idx = 0; idx < incoming.length; idx++) {
      const item = incoming[idx];
      const photoUrl = String(item.photoUrl ?? '').trim();
      if (!isSafeUrl(photoUrl)) {
        res.status(400).json({ error: `Pengurus #${idx + 1}: URL foto tidak valid.` });
        return;
      }
      const cleanName = String(item.name ?? '').trim();
      const isHomeroom = Boolean(item.isHomeroom);
      sanitized.push({
        id: String(item.id || `officer-${crypto.randomUUID().slice(0, 6)}`).trim(),
        name: cleanName,
        role: String(item.role ?? '').trim(),
        isHomeroom,
        parentId: isHomeroom ? '' : String(item.parentId ?? '').trim(),
        studentId: isHomeroom ? '' : String(item.studentId ?? '').trim(),
        order: typeof item.order === 'number' && Number.isFinite(item.order) ? item.order : idx + 1,
        photoUrl,
        photoAlt: String(item.photoAlt ?? '').trim(),
        note: String(item.note ?? '').trim(),
        published: Boolean(item.published) && cleanName.length > 0,
      });
    }

    const hierarchyCheck = validateStructureHierarchy(sanitized);
    if (!hierarchyCheck.valid) {
      res.status(400).json({ error: hierarchyCheck.error });
      return;
    }

    contentStore.saveStructure(sanitized);
    invalidatePublicCache();
    res.json({ structure: sanitized });
  });

  // Gallery CRUD
  app.post('/api/admin/gallery', requireAdminAuth, (req, res) => {
    const incoming = req.body as Partial<GalleryItemRecord>;
    if (!incoming.imageUrl?.trim()) {
      res.status(400).json({ error: 'URL foto galeri wajib diisi.' });
      return;
    }
    if (!isSafeUrl(incoming.imageUrl, { allowEmpty: false })) {
      res.status(400).json({ error: 'URL foto galeri harus diawali http://, https://, /uploads/, atau /assets/.' });
      return;
    }
    const cleanTitle = (incoming.title || '').trim();
    const cleanAlt = (incoming.imageAlt || '').trim() || cleanTitle || 'Dokumentasi kelas IX-H';
    const gallery = contentStore.getGallery();
    const item: GalleryItemRecord = {
      id: incoming.id || `gal-${crypto.randomUUID().slice(0, 8)}`,
      title: cleanTitle,
      category: (incoming.category || '').trim(),
      caption: (incoming.caption || '').trim(),
      dateTaken: incoming.dateTaken || undefined,
      credit: incoming.credit || 'Dokumentasi IX-H',
      imageUrl: incoming.imageUrl.trim(),
      imageAlt: cleanAlt,
      featured: Boolean(incoming.featured),
      published: Boolean(incoming.published),
      createdAt: new Date().toISOString(),
    };
    const idx = gallery.findIndex((g) => g.id === item.id);
    if (idx >= 0) gallery[idx] = item;
    else gallery.unshift(item);
    contentStore.saveGallery(gallery);
    invalidatePublicCache();
    res.json({ item });
  });

  app.delete('/api/admin/gallery/:id', requireAdminAuth, (req, res) => {
    const gallery = contentStore.getGallery();
    contentStore.saveGallery(gallery.filter((g) => g.id !== req.params.id));
    invalidatePublicCache();
    res.json({ ok: true });
  });

  // Guestbook moderation
  app.patch('/api/admin/guestbook/:id', requireAdminAuth, (req, res) => {
    const status = req.body?.status;
    if (status !== 'approved' && status !== 'rejected' && status !== 'pending') {
      res.status(400).json({ error: 'Status moderasi tidak valid.' });
      return;
    }
    const messages = contentStore.getGuestbook();
    const target = messages.find((m) => m.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Pesan buku tamu tidak ditemukan.' });
      return;
    }
    target.status = status;
    target.moderatedAt = new Date().toISOString();
    contentStore.saveGuestbook(messages);
    invalidatePublicCache();
    res.json({ message: target });
  });

  app.delete('/api/admin/guestbook/:id', requireAdminAuth, (req, res) => {
    const messages = contentStore.getGuestbook();
    contentStore.saveGuestbook(messages.filter((m) => m.id !== req.params.id));
    invalidatePublicCache();
    res.json({ ok: true });
  });

  // Site settings
  app.put('/api/admin/settings', requireAdminAuth, (req, res) => {
    const incoming = req.body as SiteSettings;
    const settingsCheck = validateSettingsInput(incoming);
    if (!settingsCheck.valid) {
      res.status(400).json({ error: settingsCheck.error });
      return;
    }
    const saved = contentStore.saveSettings(incoming);
    invalidatePublicCache();
    res.json({ settings: saved });
  });

  // Secure image upload (Base64 JSON with magic-byte verification)
  app.post('/api/admin/media', requireAdminAuth, (req, res) => {
    const dataUrl = String(req.body?.dataUrl ?? '');
    const originalName = String(req.body?.filename ?? 'upload');
    const altText = String(req.body?.altText ?? '').trim();
    const credit = String(req.body?.credit ?? '').trim();

    if (!altText) {
      res.status(400).json({ error: 'Alt text deskriptif wajib diisi saat mengunggah foto.' });
      return;
    }

    const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Format data gambar tidak valid.' });
      return;
    }

    const claimedMime = match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    const check = validateUploadedImageBuffer(buffer, claimedMime);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    const baseName = slugify(originalName.replace(/\.[^.]+$/, '')) || 'foto-ixh';
    const filename = `${baseName}-${Date.now()}.${check.ext}`;
    const destPath = path.join(contentStore.getUploadRoot(), filename);
    fs.writeFileSync(destPath, buffer);

    const media = contentStore.getMedia();
    const asset: MediaAsset = {
      id: `med-${crypto.randomUUID().slice(0, 8)}`,
      filename,
      url: `/uploads/${filename}`,
      mimeType: check.mime,
      sizeBytes: buffer.length,
      altText,
      credit,
      uploadedAt: new Date().toISOString(),
    };
    media.unshift(asset);
    contentStore.saveMedia(media);

    res.status(201).json({ asset });
  });

  // Add X-Robots-Tag noindex on /admin route HTML
  app.use('/admin', (_req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  // Mount Vite middleware in dev or serve built static files + SSR meta in prod
  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    const distIndexHtml = fs.readFileSync(distIndexPath, 'utf-8');

    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
      }),
    );
    app.use(express.static(distDir, { index: false }));

    app.get('*', (req, res) => {
      const payload = getPublicPayload();
      const meta = resolveRouteMetaAndStatus(req.path, payload);
      const html = injectRouteHeadIntoHtml(distIndexHtml, meta);
      if (meta.noIndex) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      }
      res.status(meta.status).type('html').send(html);
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      try {
        const rawHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const payload = getPublicPayload();
        const meta = resolveRouteMetaAndStatus(req.path, payload);
        const html = injectRouteHeadIntoHtml(transformed, meta);
        if (meta.noIndex) {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        }
        res.status(meta.status).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IX-H server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start IX-H server:', err);
  process.exit(1);
});
