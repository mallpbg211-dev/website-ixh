import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkLoginRateLimit,
  recordLoginFailure,
  resetLoginFailures,
  validateProductionAuthConfig,
} from '../../server/auth';
import {
  isSafeUrl,
  validateArticleInput,
  validateEventInput,
  validateSettingsInput,
} from './cmsLogic';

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
