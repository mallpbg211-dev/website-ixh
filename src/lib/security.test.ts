import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkLoginRateLimit,
  createSessionToken,
  getAdminCredentials,
  recordLoginFailure,
  resetLoginFailures,
  revokeSessionById,
  revokeSessionToken,
  validateProductionAuthConfig,
  verifyAdminCredentials,
  verifySessionToken,
} from '../../server/auth';
import {
  isSafeUrl,
  validateArticleInput,
  validateEventInput,
  validateGoogleMapsUrl,
  validateSettingsInput,
  validateSocialShowcaseInput,
} from './cmsLogic';
import { buildCspDirectives } from '../../server/videoUpload';

test('validateProductionAuthConfig rejects missing, placeholder, and short secrets in production', () => {
  const empty = validateProductionAuthConfig({}, true);
  assert.equal(empty.ok, false);

  const placeholder = validateProductionAuthConfig(
    {
      ADMIN_USERNAME: 'admin-ixh',
      ADMIN_PASSWORD: 'ixh-spensari-admin-change-me',
      ADMIN_SESSION_SECRET: 'replace-with-random-64-char-secret-in-production',
    },
    true,
  );
  assert.equal(placeholder.ok, false);
  if (!placeholder.ok) {
    assert.equal(placeholder.errors.length, 3);
  }

  const shortSecret = validateProductionAuthConfig(
    {
      ADMIN_USERNAME: 'operator-ixh',
      ADMIN_PASSWORD: 'StrongPassword#2026',
      ADMIN_SESSION_SECRET: 'too-short-secret',
    },
    true,
  );
  assert.equal(shortSecret.ok, false);

  const valid = validateProductionAuthConfig(
    {
      ADMIN_USERNAME: 'operator-ixh',
      ADMIN_PASSWORD: 'StrongPassword#2026',
      ADMIN_SESSION_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef',
    },
    true,
  );
  assert.equal(valid.ok, true);
});

test('login rate limiter blocks after 5 failed attempts within 15 minutes with retryAfterSeconds', () => {
  const testIp = '203.0.113.42';
  const baseNow = 1_700_000_000_000;
  resetLoginFailures(testIp);

  for (let i = 0; i < 5; i += 1) {
    assert.deepEqual(checkLoginRateLimit(testIp, baseNow + i * 1000), { allowed: true });
    recordLoginFailure(testIp, baseNow + i * 1000);
  }

  const blocked = checkLoginRateLimit(testIp, baseNow + 10_000);
  assert.equal(blocked.allowed, false);
  if (!blocked.allowed) {
    assert.ok(blocked.retryAfterSeconds > 800 && blocked.retryAfterSeconds <= 900);
  }

  // Allowed again after 15 minutes pass
  const afterWindow = checkLoginRateLimit(testIp, baseNow + 15 * 60_000 + 1000);
  assert.deepEqual(afterWindow, { allowed: true });

  resetLoginFailures(testIp);
});

test('getAdminCredentials and verifyAdminCredentials disable admin auth when .env is unset (no fallback creds)', () => {
  assert.equal(getAdminCredentials({ NODE_ENV: 'development' }), null);
  assert.equal(getAdminCredentials({ NODE_ENV: 'production' }), null);
  assert.equal(
    verifyAdminCredentials('admin-ixh', 'ixh-spensari-admin', { NODE_ENV: 'development' }),
    false,
  );
  assert.equal(
    verifyAdminCredentials('admin-ixh', 'ixh-spensari-admin', {
      NODE_ENV: 'production',
      ADMIN_USERNAME: 'admin-ixh',
      ADMIN_PASSWORD: 'ixh-spensari-admin',
      ADMIN_SESSION_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef',
    }),
    false,
  );
  assert.equal(
    verifyAdminCredentials('operator-ixh', 'StrongPassword#2026', {
      NODE_ENV: 'development',
      ADMIN_USERNAME: 'operator-ixh',
      ADMIN_PASSWORD: 'StrongPassword#2026',
    }),
    true,
  );
});

test('server-side session revocation immediately invalidates revoked tokens', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevUser = process.env.ADMIN_USERNAME;
  const prevPass = process.env.ADMIN_PASSWORD;
  const prevSecret = process.env.ADMIN_SESSION_SECRET;

  process.env.NODE_ENV = 'development';
  process.env.ADMIN_USERNAME = 'operator-ixh';
  process.env.ADMIN_PASSWORD = 'StrongPassword#2026';
  process.env.ADMIN_SESSION_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef';

  try {
    const s1 = createSessionToken('operator-ixh');
    const s2 = createSessionToken('operator-ixh');
    assert.ok(verifySessionToken(s1.token)?.sid === s1.sid);
    assert.ok(verifySessionToken(s2.token)?.sid === s2.sid);

    assert.equal(revokeSessionById(s1.sid), true);
    assert.equal(verifySessionToken(s1.token), null);
    assert.ok(verifySessionToken(s2.token)?.sid === s2.sid);

    assert.equal(revokeSessionToken(s2.token), true);
    assert.equal(verifySessionToken(s2.token), null);
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevUser === undefined) delete process.env.ADMIN_USERNAME;
    else process.env.ADMIN_USERNAME = prevUser;
    if (prevPass === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = prevPass;
    if (prevSecret === undefined) delete process.env.ADMIN_SESSION_SECRET;
    else process.env.ADMIN_SESSION_SECRET = prevSecret;
  }
});

test('isSafeUrl permits only http(s) or internal /uploads and /assets paths', () => {
  assert.equal(isSafeUrl('https://ixh-hub.my.id/foto.jpg'), true);
  assert.equal(isSafeUrl('/uploads/kelas.webp'), true);
  assert.equal(isSafeUrl('/assets/aistudio/logo.png'), true);
  assert.equal(isSafeUrl('javascript:alert(1)'), false);
  assert.equal(isSafeUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeUrl('//evil.example/a.png'), false);
  assert.equal(isSafeUrl('/uploads/../secret.json'), false);
  assert.equal(isSafeUrl('', { allowEmpty: false }), false);
});

test('validateArticleInput and validateEventInput reject invalid statuses, dates, URLs, and duplicate slugs', () => {
  const badArticle = validateArticleInput({
    title: 'Judul Valid',
    status: 'unknown-status' as never,
  });
  assert.equal(badArticle.valid, false);

  const badDate = validateArticleInput({
    title: 'Judul Valid',
    status: 'published',
    publishedAt: 'bukan-tanggal',
  });
  assert.equal(badDate.valid, false);

  const badBlock = validateArticleInput({
    title: 'Judul Valid',
    status: 'published',
    blocks: [{ id: '1', type: 'image', imageUrl: 'javascript:alert(1)' }],
  });
  assert.equal(badBlock.valid, false);

  const goodArticle = validateArticleInput({
    title: 'Kegiatan Class Meeting',
    kind: 'berita',
    status: 'published',
    publishedAt: '2026-10-01T08:00:00.000Z',
    featuredImage: '/uploads/cm.jpg',
    blocks: [{ id: '1', type: 'paragraph', text: 'Laporan class meeting IX-H.' }],
  });
  assert.equal(goodArticle.valid, true);

  const dupEvent = validateEventInput(
    { title: 'Rapat Wali Murid', slug: 'rapat-wali-murid', startDate: '2026-11-10T09:00:00.000Z' },
    [{ id: 'ev-1', slug: 'rapat-wali-murid' }],
  );
  assert.equal(dupEvent.valid, false);

  const badEventDate = validateEventInput(
    { title: 'Rapat Baru', startDate: 'tanggal-salah' },
    [],
  );
  assert.equal(badEventDate.valid, false);
});

test('validateSettingsInput checks required fields, integer studentCount, and safe URLs', () => {
  assert.equal(
    validateSettingsInput({
      schoolName: 'SMPN 1 Bojongsari',
      className: 'IX-H',
      siteOrigin: 'javascript:alert(1)',
      studentCount: 32,
      heroSlides: [],
      mission: [],
      values: [],
    }).valid,
    false,
  );

  assert.equal(
    validateSettingsInput({
      schoolName: 'SMPN 1 Bojongsari',
      className: 'IX-H',
      siteOrigin: 'https://ixh-hub.my.id',
      studentCount: 32,
      heroSlides: [{ id: '1', imageUrl: '/assets/hero.jpg', imageAlt: 'Hero', caption: '' }],
      mission: ['Misi 1'],
      values: [],
      classStartDate: '2026-07-13',
    }).valid,
    true,
  );
});

test('buildCspDirectives configures self mediaSrc, YouTube scriptSrc, and youtube-nocookie frameSrc', () => {
  const prod = buildCspDirectives(true);
  assert.deepEqual(prod.mediaSrc, ["'self'"]);
  assert.equal(prod.scriptSrc.includes('https://www.youtube.com'), true);
  assert.equal(prod.frameSrc.includes('https://www.youtube-nocookie.com'), true);
  assert.equal(prod.scriptSrc.includes("'unsafe-eval'"), false);
});

test('validateGoogleMapsUrl and validateSocialShowcaseInput reject unsafe protocols, spoofing hosts, and remote screenshots', () => {
  assert.equal(validateGoogleMapsUrl('https://maps.app.goo.gl/abc123').valid, true);
  assert.equal(validateGoogleMapsUrl('https://www.google.com/maps/place/SMPN+1+Bojongsari').valid, true);
  assert.equal(validateGoogleMapsUrl('http://maps.app.goo.gl/abc123').valid, false);
  assert.equal(validateGoogleMapsUrl('javascript:alert(1)').valid, false);
  assert.equal(validateGoogleMapsUrl('https://maps.google.com.evil.example/maps').valid, false);
  assert.equal(validateGoogleMapsUrl('https://www.google.com/search?q=maps').valid, false);

  assert.equal(
    validateSocialShowcaseInput('instagram', {
      enabled: true,
      profileUrl: 'https://www.instagram.com/9h_spendaboj/',
      screenshotUrl: '/uploads/ig-feed.webp',
      altText: 'IG IX-H',
    }).valid,
    true,
  );
  assert.equal(
    validateSocialShowcaseInput('tiktok', {
      enabled: true,
      profileUrl: 'https://vm.tiktok.com/ZM12345/',
      screenshotUrl: '/uploads/tt-feed.jpg',
    }).valid,
    true,
  );
  assert.equal(
    validateSocialShowcaseInput('instagram', {
      enabled: true,
      profileUrl: 'https://instagram.com.evil.example/9h',
      screenshotUrl: '/uploads/ig.webp',
    }).valid,
    false,
  );
  assert.equal(
    validateSocialShowcaseInput('tiktok', {
      enabled: true,
      profileUrl: 'https://tiktok.com/@9h',
      screenshotUrl: 'https://evil.example/tracker.jpg',
    }).valid,
    false,
  );
});
