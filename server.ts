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
  STUDENT_ID_REGEX,
  toPublicArticleSummary,
  validateArticleInput,
  validateEventInput,
  validateGalleryItemInput,
  validateGoogleMapsUrl,
  validateGuestbookInput,
  validateInstagramHandle,
  validateSettingsInput,
  validateSocialShowcaseInput,
  validateStructureHierarchy,
} from './src/lib/cmsLogic';
import { renderRouteBodyHtml } from './src/lib/ssrRenderer';
import {
  blocksToTipTapDoc,
  computeReadingMinutes,
  countDocWords,
  validateTipTapDoc,
} from './src/lib/articleDoc';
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
  TipTapDoc,
} from './src/lib/types';
import {
  assertAdminAuthConfigOnStartup,
  checkGuestbookRateLimit,
  checkLoginRateLimit,
  checkVideoUploadRateLimit,
  clearAdminSessionCookie,
  createSessionToken,
  getAdminCredentials,
  getAdminSession,
  getVideoUploadMaxBytes,
  getVideoUploadMaxMb,
  recordLoginFailure,
  requireAdminAuth,
  resetLoginFailures,
  revokeAdminSession,
  setAdminSessionCookie,
  validateUploadedDocumentBuffer,
  validateUploadedImageBuffer,
  verifyAdminCredentials,
} from './server/auth';
import { ConflictError, contentStore } from './server/contentStore';
import {
  buildCspDirectives,
  serveUploadedVideoFile,
  streamVideoUploadToDisk,
} from './server/videoUpload';

const IMAGE_UPLOAD_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);
const DRAFT_KEY_RE = /^[a-zA-Z0-9_-]{1,64}$/;

async function tryGenerateWebpVariants(
  buffer: Buffer,
  uploadRoot: string,
  baseSlug: string,
): Promise<{ thumbUrl?: string; largeUrl?: string }> {
  try {
    const pkgName = 'sharp';
    const mod = (await import(/* @vite-ignore */ pkgName)) as {
      default?: (input: Buffer) => {
        rotate: () => {
          resize: (opts: { width: number; withoutEnlargement: boolean }) => {
            webp: (opts: { quality: number }) => { toFile: (dest: string) => Promise<unknown> };
          };
        };
      };
    };
    const sharpFn = mod.default;
    if (typeof sharpFn !== 'function') {
      console.warn('[media] Paket sharp ditemukan tetapi export default tidak valid; varian WebP dilewati.');
      return {};
    }
    const thumbFile = `${baseSlug}-640w.webp`;
    const largeFile = `${baseSlug}-1280w.webp`;
    await sharpFn(buffer)
      .rotate()
      .resize({ width: 640, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(path.join(uploadRoot, thumbFile));
    await sharpFn(buffer)
      .rotate()
      .resize({ width: 1280, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(path.join(uploadRoot, largeFile));
    return {
      thumbUrl: `/uploads/${thumbFile}`,
      largeUrl: `/uploads/${largeFile}`,
    };
  } catch (err) {
    console.warn(
      '[media] Gagal membuat varian WebP melalui sharp; berkas asli tetap disimpan:',
      err instanceof Error ? err.message : String(err),
    );
    return {};
  }
}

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

  const baseCspDirectives = buildCspDirectives(isProd);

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
  const articleJsonParser = express.json({ limit: '650kb' });
  const mediaJsonParser = express.json({ limit: '15mb' });

  // A3: Untuk seluruh rute /api/admin/* (kecuali /login & /session), autentikasi & CSRF
  // dijalankan terlebih dahulu sebelum body parser berukuran besar membaca payload.
  app.use('/api/admin', (req, res, next) => {
    if (req.path === '/session' || req.path === '/login') {
      smallJsonParser(req, res, next);
      return;
    }
    requireAdminAuth(req, res, () => {
      if (req.path === '/videos') {
        // Biarkan handler /api/admin/videos membaca raw binary stream langsung setelah auth+CSRF lolos
        next();
      } else if (req.path === '/media' || req.path === '/files') {
        mediaJsonParser(req, res, next);
      } else if (
        req.path === '/articles' ||
        req.path.startsWith('/articles/draft') ||
        req.path.startsWith('/students') ||
        req.path === '/structure'
      ) {
        articleJsonParser(req, res, next);
      } else {
        smallJsonParser(req, res, next);
      }
    });
  });

  // Pastikan direktori internal konten/backup tidak pernah dapat diakses publik
  app.use(['/content', '/.backup', '/backups'], (_req, res) => {
    res.status(404).end();
  });

  if (isProd) {
    app.use('/demo', (_req, res) => {
      res.status(404).end();
    });
  }

  // Dedicated range-aware streaming endpoint for uploaded MP4/WebM videos (must precede /uploads static middleware)
  app.get('/uploads/videos/:filename', (req, res) => {
    serveUploadedVideoFile(req, res, contentStore.getUploadRoot());
  });

  app.use(
    '/uploads',
    express.static(contentStore.getUploadRoot(), {
      setHeaders: (res, filePath) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        const ext = path.extname(filePath).toLowerCase();
        if (!IMAGE_UPLOAD_EXTS.has(ext)) {
          res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);
        }
      },
    }),
  );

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

  let cachedPublicState: {
    payload: PublicSitePayload;
    visibleFullArticles: ArticleRecord[];
  } | null = null;
  let cachedNextScheduledTs = Number.POSITIVE_INFINITY;

  const invalidatePublicCache = () => {
    cachedPublicState = null;
    cachedNextScheduledTs = Number.POSITIVE_INFINITY;
  };

  const getPublicState = () => {
    const now = new Date();
    if (cachedPublicState && now.getTime() < cachedNextScheduledTs) {
      return cachedPublicState;
    }

    const settings = contentStore.getSettings();
    const allArticles = contentStore.getArticles();
    const allEvents = contentStore.getEvents();
    const allStudents = contentStore.getStudents();
    const allStructure = contentStore.getStructure();
    const allGallery = contentStore.getGallery();
    const allGuestbook = contentStore.getGuestbook();
    const allMedia = contentStore.getMedia();

    const mediaByAnyUrl = new Map<string, MediaAsset>();
    for (const m of allMedia) {
      if (m.url) mediaByAnyUrl.set(m.url, m);
      if (m.thumbUrl) mediaByAnyUrl.set(m.thumbUrl, m);
      if (m.largeUrl) mediaByAnyUrl.set(m.largeUrl, m);
    }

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

    const visibleFullArticles = allArticles
      .filter((a) => isArticlePubliclyVisible(a, now))
      .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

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
      articles: visibleFullArticles.map((a) => toPublicArticleSummary(a)),
      events: allEvents
        .filter((e) => e.publishStatus === 'published')
        .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()),
      students: cleanDirectory.students,
      structure: cleanDirectory.structure,
      gallery: allGallery
        .filter((g) => g.published)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map((g) => {
          const matched = mediaByAnyUrl.get(g.imageUrl);
          return {
            ...g,
            ...(g.thumbUrl || matched?.thumbUrl ? { thumbUrl: g.thumbUrl || matched?.thumbUrl } : {}),
            ...(g.largeUrl || matched?.largeUrl ? { largeUrl: g.largeUrl || matched?.largeUrl } : {}),
          };
        }),
      guestbook: getApprovedGuestbook(allGuestbook),
    };

    cachedPublicState = { payload, visibleFullArticles };
    cachedNextScheduledTs = nextScheduled;
    return cachedPublicState;
  };

  // Public read API (excludes drafts, unapproved guestbook, unpublished students, and article bodies)
  app.get('/api/public/site', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json(getPublicState().payload);
  });

  // Public single article detail API (full TipTap body loaded on demand per slug)
  app.get('/api/public/articles/:slug', (req, res) => {
    const slug = String(req.params.slug ?? '').trim();
    if (!slug || slug.includes('/')) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(404).json({ error: 'Artikel tidak ditemukan.' });
      return;
    }
    const { visibleFullArticles } = getPublicState();
    const article = visibleFullArticles.find((a) => a.slug === slug);
    if (!article) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(404).json({ error: 'Artikel tidak ditemukan atau belum diterbitkan.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json({ article });
  });

  // Public Guestbook submission (moderation queue)
  app.post('/api/guestbook', smallJsonParser, (req, res) => {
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
    const authConfigured = getAdminCredentials() !== null;
    const session = getAdminSession(req);
    if (!session) {
      res.json({ authenticated: false, authConfigured });
      return;
    }
    res.json({
      authenticated: true,
      authConfigured: true,
      username: session.user,
      csrfToken: session.csrf,
    });
  });

  app.post('/api/admin/login', (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    if (!getAdminCredentials()) {
      res.status(503).json({
        error:
          'Autentikasi admin dinonaktifkan. Lengkapi ADMIN_USERNAME, ADMIN_PASSWORD, dan ADMIN_SESSION_SECRET pada berkas .env server.',
      });
      return;
    }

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
    revokeAdminSession(req);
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
      studentsUpdatedAt: contentStore.getStudentsUpdatedAt(),
      structure,
      gallery,
      guestbook,
      media,
      settings,
      videoMaxMb: getVideoUploadMaxMb(),
    };

    res.json(payload);
  });

  app.get('/api/admin/backups', requireAdminAuth, (_req, res) => {
    res.json(contentStore.getBackupStatus());
  });

  app.post('/api/admin/backups', requireAdminAuth, (req, res) => {
    const includeMedia =
      typeof req.body?.includeMedia === 'boolean' ? req.body.includeMedia : undefined;
    const includeVideos =
      typeof req.body?.includeVideos === 'boolean' ? req.body.includeVideos : undefined;
    const record = contentStore.createBackupSnapshot({
      scope: 'manual',
      includeMedia,
      includeVideos,
    });
    res.status(record.status === 'failed' ? 500 : 201).json({
      record,
      summary: contentStore.getBackupStatus(),
    });
  });

  app.post('/api/admin/backups/restore', requireAdminAuth, (req, res) => {
    const dateKey = String(req.body?.dateKey ?? '').trim();
    const rawRestoreMedia = req.body?.restoreMedia ?? req.body?.includeMedia;
    const restoreMedia = typeof rawRestoreMedia === 'boolean' ? rawRestoreMedia : true;
    try {
      const result = contentStore.restoreBackupSnapshot(dateKey, { restoreMedia });
      invalidatePublicCache();
      res.json({
        result,
        summary: contentStore.getBackupStatus(),
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal memulihkan snapshot cadangan.',
      });
    }
  });

  // Article draft autosave routes
  app.get('/api/admin/articles/draft/:key', requireAdminAuth, (req, res) => {
    const key = String(req.params.key ?? '');
    if (!DRAFT_KEY_RE.test(key)) {
      res.status(400).json({ error: 'Kunci draf tidak valid.' });
      return;
    }
    const drafts = contentStore.getDrafts();
    res.json({ draft: drafts[key] ?? null });
  });

  app.put('/api/admin/articles/draft/:key', requireAdminAuth, (req, res) => {
    const key = String(req.params.key ?? '');
    if (!DRAFT_KEY_RE.test(key)) {
      res.status(400).json({ error: 'Kunci draf tidak valid.' });
      return;
    }
    const incoming = req.body?.article as Partial<ArticleRecord> | undefined;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'Data draf artikel tidak valid.' });
      return;
    }
    if (incoming.body !== undefined) {
      const docCheck = validateTipTapDoc(incoming.body, {
        allowDemo: !isProd,
        allowAssets: true,
      });
      if (!docCheck.valid) {
        res.status(400).json({ error: docCheck.error });
        return;
      }
    }
    const savedAt = new Date().toISOString();
    const drafts = contentStore.getDrafts();
    drafts[key] = { savedAt, article: incoming };
    contentStore.saveDrafts(drafts);
    res.json({ ok: true, savedAt });
  });

  app.delete('/api/admin/articles/draft/:key', requireAdminAuth, (req, res) => {
    const key = String(req.params.key ?? '');
    if (!DRAFT_KEY_RE.test(key)) {
      res.status(400).json({ error: 'Kunci draf tidak valid.' });
      return;
    }
    const drafts = contentStore.getDrafts();
    if (key in drafts) {
      delete drafts[key];
      contentStore.saveDrafts(drafts);
    }
    res.json({ ok: true });
  });

  // Save/Create/Update Article
  app.post('/api/admin/articles', requireAdminAuth, (req, res) => {
    const incoming = req.body as Partial<ArticleRecord>;
    const schemaCheck = validateArticleInput(incoming, { allowDemo: !isProd });
    if (!schemaCheck.valid) {
      res.status(400).json({ error: schemaCheck.error });
      return;
    }

    const legacyBlocks = Array.isArray(incoming.blocks) ? incoming.blocks : [];
    const bodyToSave: TipTapDoc =
      incoming.body !== undefined ? incoming.body : blocksToTipTapDoc(legacyBlocks);

    const docCheck = validateTipTapDoc(bodyToSave, {
      allowDemo: !isProd,
      allowAssets: true,
    });
    if (!docCheck.valid) {
      res.status(400).json({ error: docCheck.error });
      return;
    }

    const settings = contentStore.getSettings();
    const articles = contentStore.getArticles();
    const session = getAdminSession(req);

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

    const authorName =
      String(incoming.authorName ?? incoming.author ?? 'Tim Redaksi IX-H').trim() ||
      'Tim Redaksi IX-H';
    const editorName = String(incoming.editorName ?? '').trim();
    const photographer = String(incoming.photographer ?? '').trim();
    const rawTags = Array.isArray(incoming.tags) ? incoming.tags : [];
    const seenTags = new Set<string>();
    const cleanTags: string[] = [];
    for (const rawTag of rawTags) {
      const t = String(rawTag ?? '').trim().slice(0, 48);
      if (!t) continue;
      const key = t.toLowerCase();
      if (seenTags.has(key)) continue;
      seenTags.add(key);
      cleanTags.push(t);
      if (cleanTags.length >= 20) break;
    }

    const readingMinutes = computeReadingMinutes(countDocWords(bodyToSave));
    const legacyBackup =
      prev?.legacyBlocksBackup ??
      (prev && !prev.body && prev.blocks.length > 0 ? prev.blocks : incoming.legacyBlocksBackup);

    const record: ArticleRecord = {
      id: prev?.id ?? `art-${crypto.randomUUID().slice(0, 8)}`,
      kind: incoming.kind === 'pengumuman' ? 'pengumuman' : 'berita',
      title,
      slug: cleanSlug,
      excerpt: String(incoming.excerpt ?? '').trim(),
      category: String(incoming.category ?? 'Kegiatan Sekolah').trim() || 'Kegiatan Sekolah',
      author: authorName,
      authorName,
      editorName: editorName || undefined,
      photographer: photographer || undefined,
      tags: cleanTags,
      readingMinutes,
      status: incoming.status ?? 'draft',
      publishedAt: incoming.publishedAt || nowIso,
      scheduledFor: incoming.scheduledFor,
      updatedAt: nowIso,
      featured: Boolean(incoming.featured),
      featuredImage: incoming.featuredImage || '',
      featuredImageAlt: incoming.featuredImageAlt || '',
      featuredImageCaption: incoming.featuredImageCaption || '',
      featuredImageCredit: incoming.featuredImageCredit || '',
      blocks: legacyBlocks,
      body: bodyToSave,
      bodyVersion: 2,
      ...(legacyBackup && legacyBackup.length > 0 ? { legacyBlocksBackup: legacyBackup } : {}),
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
          editor: editorName || session?.user || 'Admin IX-H',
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
    const target = articles.find((a) => a.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Artikel tidak ditemukan.' });
      return;
    }
    const targetUrls: string[] = [];
    if (target.featuredImage) targetUrls.push(target.featuredImage);
    if (target.seo?.ogImage) targetUrls.push(target.seo.ogImage);
    for (const b of [...(target.blocks ?? []), ...(target.legacyBlocksBackup ?? [])]) {
      if (b?.imageUrl) targetUrls.push(b.imageUrl);
    }
    const collectDocUrls = (nodes: unknown[]) => {
      for (const rawNode of nodes) {
        if (!rawNode || typeof rawNode !== 'object') continue;
        const n = rawNode as {
          type?: string;
          attrs?: Record<string, unknown>;
          marks?: Array<{ type?: string; attrs?: Record<string, unknown> }>;
          content?: unknown[];
        };
        if (n.type === 'image' && typeof n.attrs?.src === 'string') targetUrls.push(n.attrs.src);
        if (n.type === 'fileAttachment' && typeof n.attrs?.url === 'string') targetUrls.push(n.attrs.url);
        if (n.type === 'photoGallery' && Array.isArray(n.attrs?.images)) {
          for (const img of n.attrs.images as Array<{ src?: string }>) {
            if (img?.src) targetUrls.push(img.src);
          }
        }
        if (Array.isArray(n.marks)) {
          for (const m of n.marks) {
            if (m?.type === 'link' && typeof m.attrs?.href === 'string') targetUrls.push(m.attrs.href);
          }
        }
        if (Array.isArray(n.content)) collectDocUrls(n.content);
      }
    };
    if (target.body?.content) collectDocUrls(target.body.content);

    const filtered = articles.filter((a) => a.id !== req.params.id);
    contentStore.saveArticles(filtered);
    const cleanup =
      targetUrls.length > 0
        ? contentStore.cleanupOrphanUploads({ graceMs: 0, targetUrls })
        : undefined;
    invalidatePublicCache();
    res.json({ ok: true, ...(cleanup ? { cleanup } : {}) });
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
    const target = events.find((e) => e.id === req.params.id);
    const next = events.filter((e) => e.id !== req.params.id);
    contentStore.saveEvents(next);
    const targetUrls = target
      ? [target.featuredImage, target.reportUrl].filter((u): u is string => Boolean(u))
      : [];
    const cleanup =
      targetUrls.length > 0
        ? contentStore.cleanupOrphanUploads({ graceMs: 0, targetUrls })
        : undefined;
    invalidatePublicCache();
    res.json({ ok: true, ...(cleanup ? { cleanup } : {}) });
  });

  // Students 32-roster save (with optimistic concurrency check)
  app.put('/api/admin/students', requireAdminAuth, (req, res) => {
    const incoming = req.body?.students as StudentRecord[] | undefined;
    const expectedUpdatedAt =
      typeof req.body?.expectedUpdatedAt === 'string' ? req.body.expectedUpdatedAt : undefined;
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
    try {
      contentStore.saveStudents(sanitized, expectedUpdatedAt);
      const updatedAt = contentStore.getStudentsUpdatedAt();
      invalidatePublicCache();
      res.json({ students: sanitized, updatedAt });
    } catch (err) {
      if (err instanceof ConflictError) {
        res.status(409).json({
          error: err.message,
          currentUpdatedAt: err.currentUpdatedAt,
          students: err.currentData,
        });
        return;
      }
      throw err;
    }
  });

  // Per-student partial update (prevents overwriting concurrent edits to other students)
  app.patch('/api/admin/students/:id', requireAdminAuth, (req, res) => {
    const studentId = String(req.params.id ?? '').trim();
    if (!STUDENT_ID_REGEX.test(studentId)) {
      res.status(400).json({ error: 'ID siswa harus student-01 hingga student-32.' });
      return;
    }

    const patch = (req.body?.student ?? req.body) as Partial<StudentRecord> | undefined;
    if (!patch || typeof patch !== 'object') {
      res.status(400).json({ error: 'Data pembaruan siswa tidak valid.' });
      return;
    }

    const expectedUpdatedAt =
      typeof req.body?.expectedUpdatedAt === 'string' ? req.body.expectedUpdatedAt : undefined;

    let normalizedInstagram: string | undefined;
    if (patch.instagramHandle !== undefined) {
      const igCheck = validateInstagramHandle(patch.instagramHandle);
      if (!igCheck.valid) {
        res.status(400).json({ error: igCheck.error });
        return;
      }
      normalizedInstagram = igCheck.normalized;
    }
    if (patch.photoUrl !== undefined && !isSafeUrl(String(patch.photoUrl ?? '').trim())) {
      res.status(400).json({ error: 'URL foto siswa tidak valid.' });
      return;
    }

    try {
      const result = contentStore.patchStudent(
        studentId,
        (current) => {
          const nextName =
            patch.name !== undefined ? String(patch.name).trim() : current.name;
          const igVal =
            normalizedInstagram !== undefined ? normalizedInstagram : current.instagramHandle;
          const nextPublished =
            patch.published !== undefined ? Boolean(patch.published) : current.published;

          return {
            ...current,
            name: nextName,
            roleLabel:
              patch.roleLabel !== undefined ? String(patch.roleLabel).trim() : current.roleLabel,
            bio: patch.bio !== undefined ? String(patch.bio).trim() : current.bio,
            photoUrl:
              patch.photoUrl !== undefined ? String(patch.photoUrl).trim() : current.photoUrl,
            photoAlt:
              patch.photoAlt !== undefined ? String(patch.photoAlt).trim() : current.photoAlt,
            instagramHandle: igVal,
            hidePhoto:
              patch.hidePhoto !== undefined ? Boolean(patch.hidePhoto) : current.hidePhoto,
            published: nextPublished && nextName.length > 0,
          };
        },
        expectedUpdatedAt,
      );
      invalidatePublicCache();
      res.json(result);
    } catch (err) {
      if (err instanceof ConflictError) {
        res.status(409).json({
          error: err.message,
          currentUpdatedAt: err.currentUpdatedAt,
          students: err.currentData,
        });
        return;
      }
      res.status(404).json({ error: err instanceof Error ? err.message : 'Siswa tidak ditemukan.' });
    }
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

  // Gallery CRUD (Foto & Video)
  app.post('/api/admin/gallery', requireAdminAuth, (req, res) => {
    const incoming = req.body as Partial<GalleryItemRecord> & { youtubeUrl?: string };
    const check = validateGalleryItemInput(incoming, { allowDemo: !isProd });
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    const gallery = contentStore.getGallery();
    const existingItem = incoming.id ? gallery.find((g) => g.id === incoming.id) : undefined;
    const prevUrls = existingItem
      ? [
          existingItem.imageUrl,
          existingItem.thumbUrl,
          existingItem.largeUrl,
          existingItem.videoUrl,
          existingItem.posterUrl,
        ].filter((u): u is string => Boolean(u))
      : [];

    const cleanTitle = String(incoming.title ?? '').trim();
    const norm = check.normalized;

    let item: GalleryItemRecord;
    if (norm.mediaType === 'photo') {
      const matchedMedia = contentStore
        .getMedia()
        .find(
          (m) =>
            m.url === norm.imageUrl ||
            m.largeUrl === norm.imageUrl ||
            m.thumbUrl === norm.imageUrl,
        );
      const thumbUrl =
        incoming.thumbUrl && isSafeUrl(incoming.thumbUrl, { allowEmpty: true, allowDemo: !isProd })
          ? incoming.thumbUrl.trim()
          : matchedMedia?.thumbUrl;
      const largeUrl =
        incoming.largeUrl && isSafeUrl(incoming.largeUrl, { allowEmpty: true, allowDemo: !isProd })
          ? incoming.largeUrl.trim()
          : matchedMedia?.largeUrl;
      item = {
        id: existingItem?.id || incoming.id || `gal-${crypto.randomUUID().slice(0, 8)}`,
        title: cleanTitle,
        category: String(incoming.category ?? '').trim(),
        caption: String(incoming.caption ?? '').trim(),
        dateTaken: incoming.dateTaken || undefined,
        credit: incoming.credit || 'Dokumentasi IX-H',
        mediaType: 'photo',
        imageUrl: norm.imageUrl,
        ...(thumbUrl ? { thumbUrl } : {}),
        ...(largeUrl ? { largeUrl } : {}),
        imageAlt: norm.imageAlt,
        featured: Boolean(incoming.featured),
        published: Boolean(incoming.published),
        createdAt: existingItem?.createdAt || new Date().toISOString(),
      };
    } else {
      const matchedVideoMedia = norm.videoUrl
        ? contentStore.getMedia().find((m) => m.url === norm.videoUrl)
        : undefined;
      item = {
        id: existingItem?.id || incoming.id || `vid-${crypto.randomUUID().slice(0, 8)}`,
        title: cleanTitle,
        category: String(incoming.category ?? '').trim(),
        caption: String(incoming.caption ?? '').trim(),
        dateTaken: incoming.dateTaken || undefined,
        credit: incoming.credit || 'Dokumentasi IX-H',
        mediaType: 'video',
        videoSource: norm.videoSource,
        videoCategory: norm.videoCategory,
        ...(norm.recordedDate ? { recordedDate: norm.recordedDate } : {}),
        ...(norm.videoSource === 'youtube' && norm.youtubeId
          ? { youtubeId: norm.youtubeId }
          : {}),
        ...(norm.videoSource === 'upload' && norm.videoUrl
          ? {
              videoUrl: norm.videoUrl,
              videoMime: norm.videoMime,
              videoSize: norm.videoSize ?? matchedVideoMedia?.sizeBytes,
            }
          : {}),
        ...(norm.posterUrl ? { posterUrl: norm.posterUrl } : {}),
        consentConfirmed: Boolean(norm.consentConfirmed),
        imageUrl: norm.imageUrl,
        imageAlt: norm.imageAlt,
        featured: Boolean(incoming.featured),
        published: Boolean(incoming.published),
        createdAt: existingItem?.createdAt || new Date().toISOString(),
      };
    }

    const idx = gallery.findIndex((g) => g.id === item.id);
    if (idx >= 0) gallery[idx] = item;
    else gallery.unshift(item);
    contentStore.saveGallery(gallery);

    if (prevUrls.length > 0) {
      contentStore.cleanupOrphanUploads({ graceMs: 0, targetUrls: prevUrls });
    }
    invalidatePublicCache();
    res.json({ item });
  });

  app.delete('/api/admin/gallery/:id', requireAdminAuth, (req, res) => {
    const gallery = contentStore.getGallery();
    const target = gallery.find((g) => g.id === req.params.id);
    contentStore.saveGallery(gallery.filter((g) => g.id !== req.params.id));
    const targetUrls = target
      ? [
          target.imageUrl,
          target.thumbUrl,
          target.largeUrl,
          target.videoUrl,
          target.posterUrl,
        ].filter((u): u is string => Boolean(u))
      : [];
    const cleanup =
      targetUrls.length > 0
        ? contentStore.cleanupOrphanUploads({ graceMs: 0, targetUrls })
        : undefined;
    invalidatePublicCache();
    res.json({ ok: true, ...(cleanup ? { cleanup } : {}) });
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
    const prevSettings = contentStore.getSettings();
    const mapsCheck = validateGoogleMapsUrl(incoming.mapsUrl);
    const igShowcaseCheck = validateSocialShowcaseInput('instagram', incoming.instagramShowcase);
    const ttShowcaseCheck = validateSocialShowcaseInput('tiktok', incoming.tiktokShowcase);
    const nowIso = new Date().toISOString();

    const finalizeShowcase = (
      nextNorm: ReturnType<typeof validateSocialShowcaseInput>,
      prev?: SiteSettings['instagramShowcase'],
    ) => {
      if (!nextNorm.valid) return undefined;
      const clean = nextNorm.normalized;
      if (!clean.screenshotUrl) {
        return { ...clean, screenshotUpdatedAt: '' };
      }
      const changedScreenshot = clean.screenshotUrl !== (prev?.screenshotUrl ?? '');
      return {
        ...clean,
        screenshotUpdatedAt: changedScreenshot
          ? clean.screenshotUpdatedAt || nowIso
          : clean.screenshotUpdatedAt || prev?.screenshotUpdatedAt || nowIso,
      };
    };

    const normalizedSettings: SiteSettings = {
      ...incoming,
      mapsUrl: mapsCheck.valid ? mapsCheck.normalized : '',
      instagramShowcase: finalizeShowcase(igShowcaseCheck, prevSettings.instagramShowcase),
      tiktokShowcase: finalizeShowcase(ttShowcaseCheck, prevSettings.tiktokShowcase),
    };

    const prevUrls = [
      ...(prevSettings.heroSlides ?? []).map((s) => s.imageUrl),
      ...Object.values(prevSettings.pageBanners ?? {}),
      prevSettings.instagramShowcase?.screenshotUrl,
      prevSettings.tiktokShowcase?.screenshotUrl,
    ].filter((u): u is string => Boolean(u));

    const saved = contentStore.saveSettings(normalizedSettings);
    if (prevUrls.length > 0) {
      contentStore.cleanupOrphanUploads({ graceMs: 0, targetUrls: prevUrls });
    }
    invalidatePublicCache();
    res.json({ settings: saved });
  });

  // Streaming video upload (MP4/WebM) with byte cap & magic-bytes validation
  app.post('/api/admin/videos', requireAdminAuth, async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkVideoUploadRateLimit(ip)) {
      res.status(429).json({
        error: 'Terlalu banyak unggahan video dalam waktu singkat. Silakan coba lagi sebentar.',
      });
      return;
    }

    const maxBytes = getVideoUploadMaxBytes();
    const contentLenHeader = req.headers['content-length'];
    if (contentLenHeader) {
      const declared = Number(contentLenHeader);
      if (Number.isFinite(declared) && declared > maxBytes) {
        res.status(413).json({
          error: `Ukuran berkas video melebihi batas maksimal server (${getVideoUploadMaxMb()} MB).`,
        });
        return;
      }
    }

    const rawHeaderName = String(req.headers['x-file-name'] ?? 'video-ixh.mp4');
    let originalFilename = 'video-ixh.mp4';
    try {
      originalFilename = decodeURIComponent(rawHeaderName).trim() || 'video-ixh.mp4';
    } catch {
      originalFilename = rawHeaderName.trim() || 'video-ixh.mp4';
    }

    const result = await streamVideoUploadToDisk({
      stream: req,
      uploadRoot: contentStore.getUploadRoot(),
      maxBytes,
      originalFilename,
    });

    if (!result.ok) {
      if (!res.headersSent) {
        res.status(result.status >= 400 && result.status < 600 ? result.status : 400).json({
          error: result.error,
        });
      }
      return;
    }

    const media = contentStore.getMedia();
    const asset: MediaAsset = {
      id: `vid-${crypto.randomUUID().slice(0, 8)}`,
      filename: originalFilename.slice(0, 180) || result.filename,
      url: result.url,
      kind: 'video',
      mimeType: result.mimeType,
      sizeBytes: result.sizeBytes,
      altText: originalFilename.slice(0, 180) || result.filename,
      uploadedAt: new Date().toISOString(),
    };
    media.unshift(asset);
    contentStore.saveMedia(media);

    res.status(201).json({ asset });
  });

  // Secure image upload (Base64 JSON with magic-byte verification + optional WebP variants via sharp)
  app.post('/api/admin/media', requireAdminAuth, async (req, res) => {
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
    const stamp = Date.now();
    const baseSlug = `${baseName}-${stamp}`;
    const filename = `${baseSlug}.${check.ext}`;
    const uploadRoot = contentStore.getUploadRoot();
    const destPath = path.join(uploadRoot, filename);
    fs.writeFileSync(destPath, buffer);

    const variants = await tryGenerateWebpVariants(buffer, uploadRoot, baseSlug);

    const media = contentStore.getMedia();
    const asset: MediaAsset = {
      id: `med-${crypto.randomUUID().slice(0, 8)}`,
      filename,
      url: `/uploads/${filename}`,
      ...(variants.thumbUrl ? { thumbUrl: variants.thumbUrl } : {}),
      ...(variants.largeUrl ? { largeUrl: variants.largeUrl } : {}),
      kind: 'image',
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

  // Secure document upload for article file attachments (PDF / Office docs)
  app.post('/api/admin/files', requireAdminAuth, (req, res) => {
    const dataUrl = String(req.body?.dataUrl ?? '');
    const originalName = String(req.body?.filename ?? 'dokumen.pdf').trim();

    const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Format data berkas tidak valid.' });
      return;
    }

    const buffer = Buffer.from(match[2], 'base64');
    const check = validateUploadedDocumentBuffer(buffer, originalName);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    const baseName = slugify(originalName.replace(/\.[^.]+$/, '')) || 'lampiran-ixh';
    const filename = `${baseName}-${Date.now()}.${check.ext}`;
    const destPath = path.join(contentStore.getUploadRoot(), filename);
    fs.writeFileSync(destPath, buffer);

    const media = contentStore.getMedia();
    const asset: MediaAsset = {
      id: `doc-${crypto.randomUUID().slice(0, 8)}`,
      filename: originalName.slice(0, 180) || filename,
      url: `/uploads/${filename}`,
      kind: 'file',
      mimeType: check.mime,
      sizeBytes: buffer.length,
      altText: originalName.slice(0, 180) || filename,
      uploadedAt: new Date().toISOString(),
    };
    media.unshift(asset);
    contentStore.saveMedia(media);

    res.status(201).json({ asset });
  });

  // Orphan upload inspection & manual cleanup endpoints (B5)
  app.get('/api/admin/media/orphans', requireAdminAuth, (_req, res) => {
    const summary = contentStore.cleanupOrphanUploads({ dryRun: true, graceMs: 0 });
    res.json(summary);
  });

  app.post('/api/admin/media/cleanup', requireAdminAuth, (_req, res) => {
    const summary = contentStore.cleanupOrphanUploads({ dryRun: false, graceMs: 0 });
    res.json({
      ...summary,
      media: contentStore.getMedia(),
    });
  });

  // JSON body size / parse error handler positioned after API parsers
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

  // Add X-Robots-Tag noindex on /admin route HTML
  app.use('/admin', (_req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  // Mount Vite middleware in dev or serve built static files + SSR meta/body/JSON-LD in prod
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
      const { payload, visibleFullArticles } = getPublicState();
      const meta = resolveRouteMetaAndStatus(req.originalUrl, {
        settings: payload.settings,
        articles: visibleFullArticles,
      });
      const ssrBodyHtml = renderRouteBodyHtml(
        req.originalUrl,
        { ...payload, articles: visibleFullArticles },
        { allowDemo: false },
      );
      const html = injectRouteHeadIntoHtml(distIndexHtml, meta, ssrBodyHtml);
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
        const { payload, visibleFullArticles } = getPublicState();
        const meta = resolveRouteMetaAndStatus(req.originalUrl, {
          settings: payload.settings,
          articles: visibleFullArticles,
        });
        const ssrBodyHtml = renderRouteBodyHtml(
          req.originalUrl,
          { ...payload, articles: visibleFullArticles },
          { allowDemo: true },
        );
        const html = injectRouteHeadIntoHtml(transformed, meta, ssrBodyHtml);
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
