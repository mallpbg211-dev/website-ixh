import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough, Readable } from 'node:stream';
import test from 'node:test';
import express from 'express';
import {
  filterGalleryItems,
  formatCamcorderDate,
  formatShowcaseUpdatedMonthYear,
  formatVideoTimecode,
  getCanonicalPublicUrl,
  isCamcorderOverlayActive,
  isSocialShowcaseVisible,
  isValidLocalVideoUrl,
  mapPlayerStateToRecLabel,
  parseGalleryYouTubeId,
  validateGalleryItemInput,
} from './cmsLogic';
import { createSessionToken, requireAdminAuth, revokeSessionById } from '../../server/auth';
import { serveUploadedVideoFile, streamVideoUploadToDisk } from '../../server/videoUpload';
import type { GalleryItemRecord } from './types';

function makeMp4HeaderBuffer(extraSize = 64): Buffer {
  const buf = Buffer.alloc(16 + extraSize);
  // ISO BMFF size + 'ftyp' + 'isom'
  buf.writeUInt32BE(20, 0);
  buf.write('ftypisom', 4, 'ascii');
  return buf;
}

function makeWebmHeaderBuffer(extraSize = 64): Buffer {
  const buf = Buffer.alloc(16 + extraSize);
  buf[0] = 0x1a;
  buf[1] = 0x45;
  buf[2] = 0xdf;
  buf[3] = 0xa3;
  return buf;
}

test('parseGalleryYouTubeId memparsing URL YouTube valid dan menolak host/ID invalid', () => {
  assert.equal(parseGalleryYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseGalleryYouTubeId('https://youtu.be/dQw4w9WgXcQ?t=12'), 'dQw4w9WgXcQ');
  assert.equal(parseGalleryYouTubeId('https://www.youtube.com/shorts/abc123XYZ_-'), 'abc123XYZ_-');
  assert.equal(parseGalleryYouTubeId('https://m.youtube.com/watch?v=abc123XYZ_-'), 'abc123XYZ_-');

  assert.equal(parseGalleryYouTubeId('https://vimeo.com/12345678'), null);
  assert.equal(parseGalleryYouTubeId('https://youtube.com/watch?v=short'), null);
  assert.equal(parseGalleryYouTubeId('javascript:alert(1)'), null);
  assert.equal(parseGalleryYouTubeId('not a url'), null);
});

test('validateGalleryItemInput mendukung foto legacy, memvalidasi videoCategory, mutual exclusivity, dan izin publikasi', () => {
  // Item foto legacy tanpa mediaType
  const legacyPhoto = validateGalleryItemInput({
    imageUrl: '/uploads/kelas.webp',
    imageAlt: 'Foto Kelas IX-H',
    published: true,
  });
  assert.equal(legacyPhoto.valid, true);
  if (legacyPhoto.valid) {
    assert.equal(legacyPhoto.normalized.mediaType, 'photo');
  }

  // Video YouTube valid dengan consentConfirmed=true
  const validYt = validateGalleryItemInput({
    mediaType: 'video',
    videoSource: 'youtube',
    videoCategory: 'random',
    recordedDate: '2026-10-14',
    youtubeUrl: 'https://youtu.be/dQw4w9WgXcQ',
    published: true,
    consentConfirmed: true,
    title: 'Momen Random Kelas',
  });
  assert.equal(validYt.valid, true);
  if (validYt.valid) {
    assert.equal(validYt.normalized.youtubeId, 'dQw4w9WgXcQ');
    assert.equal(validYt.normalized.videoCategory, 'random');
    assert.equal(validYt.normalized.recordedDate, '2026-10-14');
  }

  // Mutual exclusivity: tidak boleh punya youtubeId & videoUrl sekaligus
  const bothSources = validateGalleryItemInput({
    mediaType: 'video',
    videoSource: 'youtube',
    videoCategory: 'kegiatan',
    youtubeId: 'dQw4w9WgXcQ',
    videoUrl: '/uploads/videos/klip.mp4',
    published: false,
  });
  assert.equal(bothSources.valid, false);

  // Publikasi video tanpa consentConfirmed wajib ditolak; draf boleh tanpa consentConfirmed
  const noConsentPublish = validateGalleryItemInput({
    mediaType: 'video',
    videoSource: 'youtube',
    videoCategory: 'profil',
    youtubeId: 'dQw4w9WgXcQ',
    published: true,
    consentConfirmed: false,
  });
  assert.equal(noConsentPublish.valid, false);

  const draftVideo = validateGalleryItemInput({
    title: 'Video Draf Kegiatan',
    mediaType: 'video',
    videoSource: 'upload',
    videoCategory: 'kegiatan',
    videoUrl: '/uploads/videos/lomba-123.mp4',
    published: false,
    consentConfirmed: false,
  });
  assert.equal(draftVideo.valid, true);

  // videoCategory invalid & path traversal ditolak
  assert.equal(
    validateGalleryItemInput({
      mediaType: 'video',
      videoSource: 'youtube',
      videoCategory: 'musik-ilegal' as never,
      youtubeId: 'dQw4w9WgXcQ',
      published: false,
    }).valid,
    false,
  );
  assert.equal(isValidLocalVideoUrl('/uploads/videos/../secret.mp4'), false);
  assert.equal(isValidLocalVideoUrl('/uploads/videos/valid-clip_01.mp4'), true);
});

test('streamVideoUploadToDisk menerima MP4/WebM valid, menolak magic bytes palsu, dan memutus stream melebihi batas', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ixh-vid-stream-'));
  try {
    // 1. MP4 valid
    const mp4Res = await streamVideoUploadToDisk({
      stream: Readable.from([makeMp4HeaderBuffer(128)]),
      uploadRoot: tmpRoot,
      maxBytes: 1024 * 1024,
      originalFilename: 'Kegiatan IX-H.mp4',
    });
    assert.equal(mp4Res.ok, true);
    if (mp4Res.ok) {
      assert.equal(mp4Res.mimeType, 'video/mp4');
      assert.match(mp4Res.url, /^\/uploads\/videos\/.+\.mp4$/);
      assert.equal(fs.existsSync(path.join(tmpRoot, 'videos', mp4Res.filename)), true);
    }

    // 2. WebM valid
    const webmRes = await streamVideoUploadToDisk({
      stream: Readable.from([makeWebmHeaderBuffer(128)]),
      uploadRoot: tmpRoot,
      maxBytes: 1024 * 1024,
      originalFilename: 'clip.webm',
    });
    assert.equal(webmRes.ok, true);
    if (webmRes.ok) {
      assert.equal(webmRes.mimeType, 'video/webm');
    }

    // 3. Magic bytes palsu (header PNG disamarkan sebagai MP4) -> wajib ditolak & file temp dihapus
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const spoofed = await streamVideoUploadToDisk({
      stream: Readable.from([pngMagic]),
      uploadRoot: tmpRoot,
      maxBytes: 1024 * 1024,
      originalFilename: 'fake.mp4',
    });
    assert.equal(spoofed.ok, false);
    if (!spoofed.ok) {
      assert.equal(spoofed.status, 400);
    }

    // 4. Melebihi batas byte -> stream diputus mid-flight dengan status 413 dan tidak ada file temp tertinggal
    const pass = new PassThrough();
    const limitPromise = streamVideoUploadToDisk({
      stream: pass,
      uploadRoot: tmpRoot,
      maxBytes: 100,
      originalFilename: 'oversize.mp4',
    });
    pass.write(makeMp4HeaderBuffer(64));
    pass.write(Buffer.alloc(64));
    pass.end();
    const overRes = await limitPromise;
    assert.equal(overRes.ok, false);
    if (!overRes.ok) {
      assert.equal(overRes.status, 413);
    }
    const leftovers = fs
      .readdirSync(path.join(tmpRoot, 'videos'))
      .filter((name) => name.startsWith('.tmp-'));
    assert.deepEqual(leftovers, []);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('serveUploadedVideoFile mendukung HTTP 206 Partial Content, header nosniff, dan auth sebelum stream body', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ixh-vid-http-'));
  const prevUser = process.env.ADMIN_USERNAME;
  const prevPass = process.env.ADMIN_PASSWORD;
  const prevSecret = process.env.ADMIN_SESSION_SECRET;
  process.env.ADMIN_USERNAME = 'test-admin';
  process.env.ADMIN_PASSWORD = 'TestPassword#2026';
  process.env.ADMIN_SESSION_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef';

  const app = express();
  app.get('/uploads/videos/:filename', (req, res) => {
    serveUploadedVideoFile(req, res, tmpRoot);
  });

  let streamReached = false;
  app.post('/api/admin/videos', requireAdminAuth, (_req, res) => {
    streamReached = true;
    res.status(200).json({ ok: true });
  });

  const server = app.listen(0);
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const videosDir = path.join(tmpRoot, 'videos');
    fs.mkdirSync(videosDir, { recursive: true });
    const payload = makeMp4HeaderBuffer(84); // total 100 bytes
    fs.writeFileSync(path.join(videosDir, 'sample-test.mp4'), payload);

    // 1. Partial Content HTTP 206
    const partialRes = await fetch(`${baseUrl}/uploads/videos/sample-test.mp4`, {
      headers: { Range: 'bytes=0-19' },
    });
    assert.equal(partialRes.status, 206);
    assert.equal(partialRes.headers.get('content-range'), 'bytes 0-19/100');
    assert.equal(partialRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(partialRes.headers.get('content-type'), 'video/mp4');
    const chunk = Buffer.from(await partialRes.arrayBuffer());
    assert.equal(chunk.length, 20);
    assert.deepEqual(chunk, payload.subarray(0, 20));

    // 2. Range invalid -> 416
    const badRangeRes = await fetch(`${baseUrl}/uploads/videos/sample-test.mp4`, {
      headers: { Range: 'bytes=500-900' },
    });
    assert.equal(badRangeRes.status, 416);

    // 3. Unauthenticated upload -> 401 sebelum body stream diproses
    const unauthRes = await fetch(`${baseUrl}/api/admin/videos`, {
      method: 'POST',
      body: new Uint8Array(makeMp4HeaderBuffer(32)),
    });
    assert.equal(unauthRes.status, 401);
    assert.equal(streamReached, false);

    // 4. Authenticated upload with valid CSRF passes auth gate
    const sess = createSessionToken('test-admin');
    try {
      const authRes = await fetch(`${baseUrl}/api/admin/videos`, {
        method: 'POST',
        headers: {
          Cookie: `ixh_admin_session=${encodeURIComponent(sess.token)}`,
          'X-CSRF-Token': sess.csrf,
        },
        body: new Uint8Array(makeMp4HeaderBuffer(32)),
      });
      assert.equal(authRes.status, 200);
      assert.equal(streamReached, true);
    } finally {
      revokeSessionById(sess.sid);
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    if (prevUser === undefined) delete process.env.ADMIN_USERNAME;
    else process.env.ADMIN_USERNAME = prevUser;
    if (prevPass === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = prevPass;
    if (prevSecret === undefined) delete process.env.ADMIN_SESSION_SECRET;
    else process.env.ADMIN_SESSION_SECRET = prevSecret;
  }
});

test('Camcorder overlay helpers, filterGalleryItems, URL canonical & Social Showcase helpers bekerja akurat', () => {
  const randomVideo: GalleryItemRecord = {
    id: 'v-rand',
    title: 'Random Pagi',
    category: 'Random',
    caption: '',
    mediaType: 'video',
    videoSource: 'youtube',
    videoCategory: 'random',
    recordedDate: '2026-10-14',
    youtubeId: 'dQw4w9WgXcQ',
    imageUrl: '/uploads/p.jpg',
    imageAlt: 'Random',
    featured: false,
    published: true,
    createdAt: '2026-10-14T00:00:00.000Z',
  };
  const profilVideo: GalleryItemRecord = {
    ...randomVideo,
    id: 'v-prof',
    category: 'Profil',
    videoCategory: 'profil',
  };
  const legacyPhoto: GalleryItemRecord = {
    id: 'p-1',
    title: 'Foto Kebersamaan',
    category: 'Kebersamaan',
    caption: '',
    imageUrl: '/uploads/k.jpg',
    imageAlt: 'Foto',
    featured: true,
    published: true,
    createdAt: '2026-10-14T00:00:00.000Z',
  };

  assert.equal(isCamcorderOverlayActive(randomVideo), true);
  assert.equal(isCamcorderOverlayActive(profilVideo), false);
  assert.equal(isCamcorderOverlayActive(legacyPhoto), false);

  assert.equal(formatVideoTimecode(0), '00:00:00');
  assert.equal(formatVideoTimecode(65), '00:01:05');
  assert.equal(formatVideoTimecode(3661), '01:01:01');
  assert.equal(formatVideoTimecode(Number.NaN), '00:00:00');
  assert.equal(formatVideoTimecode(-12), '00:00:00');

  assert.match(formatCamcorderDate('2026-10-14'), /14/);
  assert.match(formatCamcorderDate('2026-10-14'), /2026/);
  assert.deepEqual(mapPlayerStateToRecLabel('playing'), {
    text: 'REC',
    shouldBlink: true,
    isBuffering: false,
  });
  assert.deepEqual(mapPlayerStateToRecLabel('paused'), {
    text: 'PAUSE',
    shouldBlink: false,
    isBuffering: false,
  });
  assert.deepEqual(mapPlayerStateToRecLabel('buffering'), {
    text: 'BUF',
    shouldBlink: false,
    isBuffering: true,
  });
  assert.deepEqual(mapPlayerStateToRecLabel('ended'), {
    text: 'STOP',
    shouldBlink: false,
    isBuffering: false,
  });

  const allItems = [randomVideo, profilVideo, legacyPhoto];
  assert.equal(filterGalleryItems(allItems, 'all', 'Semua').length, 3);
  assert.equal(filterGalleryItems(allItems, 'photo', 'Semua').length, 1);
  assert.equal(filterGalleryItems(allItems, 'video', 'Semua').length, 2);
  assert.deepEqual(
    filterGalleryItems(allItems, 'video', 'Random').map((i) => i.id),
    ['v-rand'],
  );

  assert.equal(
    getCanonicalPublicUrl('https://ixh-hub.my.id/', 'galeri?item=v-rand'),
    'https://ixh-hub.my.id/galeri?item=v-rand',
  );

  assert.equal(isSocialShowcaseVisible(undefined), false);
  assert.equal(
    isSocialShowcaseVisible({
      enabled: true,
      profileUrl: 'https://instagram.com/9h_spendaboj',
      screenshotUrl: '',
    }),
    false,
  );
  assert.equal(
    isSocialShowcaseVisible({
      enabled: true,
      profileUrl: 'https://instagram.com/9h_spendaboj',
      screenshotUrl: '/uploads/ig.webp',
    }),
    true,
  );
  assert.match(formatShowcaseUpdatedMonthYear('2026-12-15T10:00:00.000Z'), /^Tangkapan layar per /);
});
