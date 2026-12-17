import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  ConflictError,
  createContentStore,
  parseBackupRetentionDays,
  shouldBackupIncludeMedia,
  shouldBackupIncludeVideos,
} from '../../server/contentStore';
import {
  filterStudentsForDirectory,
  MAX_BULK_STUDENT_FILES,
  partitionBulkStudentFiles,
  reassignQueueItemTarget,
} from './studentBulkUpload';

function withTempStore(
  options: { retentionDays?: number; includeMedia?: boolean } = {},
  fn: (ctx: {
    rootDir: string;
    contentRoot: string;
    uploadRoot: string;
    backupRoot: string;
    store: ReturnType<typeof createContentStore>;
  }) => void,
) {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ixh-store-test-'));
  const contentRoot = path.join(rootDir, 'content');
  const uploadRoot = path.join(rootDir, 'uploads');
  const backupRoot = path.join(contentRoot, '.backup');
  const store = createContentStore({
    contentRoot,
    uploadRoot,
    backupRoot,
    retentionDays: options.retentionDays ?? 14,
    includeMedia: options.includeMedia ?? true,
    env: { NODE_ENV: 'development', SEED_DEMO_CONTENT: 'false' },
  });
  try {
    fn({ rootDir, contentRoot, uploadRoot, backupRoot, store });
  } finally {
    fs.rmSync(rootDir, { recursive: true, force: true });
  }
}

test('konsistensi package manager: package-lock.json tersedia, bun.lock diabaikan, dan public/ bersih dari .md', () => {
  assert.equal(fs.existsSync(path.resolve(process.cwd(), 'package-lock.json')), true);
  const dockerignore = fs.readFileSync(path.resolve(process.cwd(), '.dockerignore'), 'utf8');
  const gitignore = fs.readFileSync(path.resolve(process.cwd(), '.gitignore'), 'utf8');
  assert.equal(dockerignore.includes('bun.lock') && gitignore.includes('bun.lock'), true);

  const publicDir = path.resolve(process.cwd(), 'public');
  const mdFiles: string[] = [];
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.toLowerCase().endsWith('.md')) mdFiles.push(full);
    }
  };
  walk(publicDir);
  assert.deepEqual(mdFiles, []);
});

test('parseBackupRetentionDays dan shouldBackupIncludeMedia membaca env dengan batas aman', () => {
  assert.equal(parseBackupRetentionDays({}), 14);
  assert.equal(parseBackupRetentionDays({ BACKUP_RETENTION_DAYS: '0' }), 14);
  assert.equal(parseBackupRetentionDays({ BACKUP_RETENTION_DAYS: '30.8' }), 30);
  assert.equal(parseBackupRetentionDays({ BACKUP_RETENTION_DAYS: '9999' }), 365);

  assert.equal(shouldBackupIncludeMedia({}), true);
  assert.equal(shouldBackupIncludeMedia({ BACKUP_INCLUDE_MEDIA: 'false' }), false);
  assert.equal(shouldBackupIncludeMedia({ BACKUP_INCLUDE_MEDIA: 'true' }), true);
});

test('backup snapshot menyimpan JSON + media, mencatat log, dan memangkas retensi lama', () => {
  withTempStore({ retentionDays: 2, includeMedia: true }, ({ uploadRoot, backupRoot, store }) => {
    store.init();
    fs.mkdirSync(uploadRoot, { recursive: true });
    fs.writeFileSync(path.join(uploadRoot, 'foto-siswa-01.webp'), Buffer.from('FAKE_WEBP_BYTES'));

    const settings = store.getSettings();
    settings.homeroomTeacher = 'Ibu Nunung Test';
    store.saveSettings(settings);

    store.createBackupSnapshot({ dateKey: '2099-01-01', scope: 'manual' });
    store.createBackupSnapshot({ dateKey: '2099-01-02', scope: 'manual' });
    const latestRun = store.createBackupSnapshot({ dateKey: '2099-01-03', scope: 'manual' });

    assert.equal(latestRun.status, 'ok');
    assert.ok(latestRun.jsonFiles >= 7);
    assert.equal(latestRun.mediaFiles, 1);
    assert.ok(latestRun.mediaBytes > 0);

    const status = store.getBackupStatus();
    assert.equal(status.retentionDays, 2);
    assert.equal(status.includeMedia, true);
    assert.equal(status.latestRun?.dateKey, '2099-01-03');
    assert.deepEqual(status.availableDates, ['2099-01-03', '2099-01-02']);
    // Snapshot terlama harus terpangkas saat retensi = 2
    assert.equal(fs.existsSync(path.join(backupRoot, 'content', '2099-01-01')), false);
    assert.equal(fs.existsSync(path.join(backupRoot, 'media', '2099-01-01')), false);
    assert.equal(fs.existsSync(path.join(backupRoot, 'content', '2099-01-02')), true);
    assert.equal(fs.existsSync(path.join(backupRoot, 'content', '2099-01-03')), true);
    assert.equal(
      fs.existsSync(path.join(backupRoot, 'media', '2099-01-03', 'foto-siswa-01.webp')),
      true,
    );
  });
});

test('staging gagal berstatus failed, tidak menimpa snapshot valid sebelumnya, dan bersih dari folder sementara', () => {
  withTempStore({ retentionDays: 7, includeMedia: true }, ({ uploadRoot, backupRoot, store }) => {
    store.init();
    fs.writeFileSync(path.join(uploadRoot, 'awal.webp'), Buffer.from('VALID_INITIAL_MEDIA'));

    const settings = store.getSettings();
    settings.classEmail = 'awal@ixh-hub.my.id';
    store.saveSettings(settings);

    const first = store.createBackupSnapshot({ dateKey: '2026-12-12', scope: 'manual' });
    assert.equal(first.status, 'ok');
    assert.equal(first.mediaIncluded, true);

    // Ubah data aktif lalu simulasikan kegagalan sebelum promosi staging konten
    settings.classEmail = 'baru@ixh-hub.my.id';
    store.saveSettings(settings);
    const failedRun = store.createBackupSnapshot({
      dateKey: '2026-12-12',
      scope: 'manual',
      beforePromoteContent: () => {
        throw new Error('Simulasi disk penuh saat staging');
      },
    });

    assert.equal(failedRun.status, 'failed');
    assert.match(failedRun.error ?? '', /Simulasi disk penuh/);

    // Snapshot JSON & media sebelumnya pada tanggal yang sama tetap utuh & tidak rusak
    const preservedSettings = JSON.parse(
      fs.readFileSync(path.join(backupRoot, 'content', '2026-12-12', 'site', 'settings.json'), 'utf8'),
    );
    assert.equal(preservedSettings.classEmail, 'awal@ixh-hub.my.id');
    assert.equal(
      fs.readFileSync(path.join(backupRoot, 'media', '2026-12-12', 'awal.webp'), 'utf8'),
      'VALID_INITIAL_MEDIA',
    );

    // Simulasikan kegagalan pada staging media — snapshot konten juga tidak dipromosikan (all-or-nothing)
    settings.classEmail = 'gagal-media@ixh-hub.my.id';
    store.saveSettings(settings);
    const failedMediaRun = store.createBackupSnapshot({
      dateKey: '2026-12-12',
      scope: 'manual',
      beforePromoteMedia: () => {
        throw new Error('Simulasi I/O media gagal');
      },
    });
    assert.equal(failedMediaRun.status, 'failed');
    const stillPreserved = JSON.parse(
      fs.readFileSync(path.join(backupRoot, 'content', '2026-12-12', 'site', 'settings.json'), 'utf8'),
    );
    assert.equal(stillPreserved.classEmail, 'awal@ixh-hub.my.id');

    // Tidak ada direktori .staging-* yang tertinggal
    const leftoverStaging = fs
      .readdirSync(path.join(backupRoot, 'content'))
      .filter((n) => n.startsWith('.staging-'));
    assert.deepEqual(leftoverStaging, []);
  });
});

test('BACKUP_INCLUDE_MEDIA=false mencatat mediaIncluded=false dan membersihkan folder media kontradiktif', () => {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ixh-nomedia-test-'));
  try {
    const contentRoot = path.join(rootDir, 'content');
    const uploadRoot = path.join(rootDir, 'uploads');
    const backupRoot = path.join(contentRoot, '.backup');

    const withMediaStore = createContentStore({
      contentRoot,
      uploadRoot,
      backupRoot,
      retentionDays: 7,
      includeMedia: true,
      env: { NODE_ENV: 'development', SEED_DEMO_CONTENT: 'false' },
    });
    withMediaStore.init();
    fs.writeFileSync(path.join(uploadRoot, 'foto.webp'), Buffer.from('IMAGE_BYTES'));
    const runWithMedia = withMediaStore.createBackupSnapshot({ dateKey: '2026-12-10', scope: 'manual' });
    assert.equal(runWithMedia.status, 'ok');
    assert.equal(runWithMedia.mediaIncluded, true);
    assert.equal(fs.existsSync(path.join(backupRoot, 'media', '2026-12-10', 'foto.webp')), true);

    // Jalankan snapshot di tanggal yang sama dengan media dinonaktifkan
    const noMediaStore = createContentStore({
      contentRoot,
      uploadRoot,
      backupRoot,
      retentionDays: 7,
      includeMedia: false,
      env: { NODE_ENV: 'development', SEED_DEMO_CONTENT: 'false' },
    });
    noMediaStore.init();
    const runNoMedia = noMediaStore.createBackupSnapshot({ dateKey: '2026-12-10', scope: 'manual' });
    assert.equal(runNoMedia.status, 'ok');
    assert.equal(runNoMedia.mediaIncluded, false);
    assert.equal(runNoMedia.mediaFiles, 0);
    assert.equal(fs.existsSync(path.join(backupRoot, 'media', '2026-12-10')), false);

    const status = noMediaStore.getBackupStatus();
    assert.equal(status.includeMedia, false);
    assert.equal(status.mediaDates.includes('2026-12-10'), false);
  } finally {
    fs.rmSync(rootDir, { recursive: true, force: true });
  }
});

test('restoreBackupSnapshot memulihkan JSON + media, membersihkan file terkelola usang, dan menjaga drafts.json', () => {
  withTempStore({ retentionDays: 7, includeMedia: true }, ({ contentRoot, uploadRoot, backupRoot, store }) => {
    store.init();
    fs.writeFileSync(path.join(uploadRoot, 'galeri-1.webp'), Buffer.from('ORIGINAL_IMAGE_DATA'));

    const settings = store.getSettings();
    settings.tagline = 'Tagline Cadangan Asli';
    store.saveSettings(settings);

    store.createBackupSnapshot({ dateKey: '2026-12-11', scope: 'manual' });

    // Buat perubahan aktif setelah snapshot: ubah tagline, tambah media baru, tambah file JSON terkelola usang & file runtime drafts.json
    settings.tagline = 'Tagline Setelah Perubahan';
    store.saveSettings(settings);
    fs.rmSync(path.join(uploadRoot, 'galeri-1.webp'));
    fs.writeFileSync(path.join(uploadRoot, 'upload-setelah-snapshot.webp'), Buffer.from('NEW_MEDIA'));
    fs.writeFileSync(path.join(contentRoot, 'articles', 'extra-stale.json'), '[{"id":"stale"}]', 'utf8');
    fs.writeFileSync(path.join(contentRoot, 'articles', 'drafts.json'), '{"drafts":[]}', 'utf8');

    // Tolak format tanggal / path traversal
    assert.throws(() => store.restoreBackupSnapshot('../2026-12-11'), /YYYY-MM-DD/);

    // Pulihkan dari snapshot valid
    const result = store.restoreBackupSnapshot('2026-12-11');
    assert.equal(result.dateKey, '2026-12-11');
    assert.ok(result.restoredJsonFiles >= 7);
    assert.equal(result.restoredMediaFiles, 1);
    assert.equal(result.removedStaleFiles, 1);
    assert.equal(store.getSettings().tagline, 'Tagline Cadangan Asli');
    assert.equal(fs.readFileSync(path.join(uploadRoot, 'galeri-1.webp'), 'utf8'), 'ORIGINAL_IMAGE_DATA');
    assert.equal(fs.existsSync(path.join(uploadRoot, 'upload-setelah-snapshot.webp')), false);
    assert.equal(fs.existsSync(path.join(contentRoot, 'articles', 'extra-stale.json')), false);
    // File runtime drafts.json & .backup/ wajib tetap dipertahankan
    assert.equal(fs.readFileSync(path.join(contentRoot, 'articles', 'drafts.json'), 'utf8'), '{"drafts":[]}');
    assert.equal(fs.existsSync(path.join(backupRoot, 'content', '2026-12-11')), true);
  });
});

test('restoreBackupSnapshot melakukan rollback penuh bila gagal di tengah proses serta menolak JSON/media rusak & symlink', () => {
  withTempStore({ retentionDays: 7, includeMedia: true }, ({ uploadRoot, backupRoot, store }) => {
    store.init();
    fs.writeFileSync(path.join(uploadRoot, 'foto-snap.webp'), Buffer.from('SNAP_MEDIA_V1'));
    const s = store.getSettings();
    s.tagline = 'Snapshot V1';
    store.saveSettings(s);
    store.createBackupSnapshot({ dateKey: '2026-12-09', scope: 'manual' });

    // Ubah kondisi aktif menjadi V2
    s.tagline = 'Live Data V2 Aman';
    store.saveSettings(s);
    fs.rmSync(path.join(uploadRoot, 'foto-snap.webp'));
    fs.writeFileSync(path.join(uploadRoot, 'foto-live.webp'), Buffer.from('LIVE_MEDIA_V2'));

    // 1) Simulasikan kegagalan setelah commit konten & media -> wajib rollback keduanya ke Live V2!
    assert.throws(() =>
      store.restoreBackupSnapshot('2026-12-09', {
        afterMediaCommit: () => {
          throw new Error('Simulasi crash saat commit media');
        },
      }),
    );
    assert.equal(store.getSettings().tagline, 'Live Data V2 Aman');
    assert.equal(fs.readFileSync(path.join(uploadRoot, 'foto-live.webp'), 'utf8'), 'LIVE_MEDIA_V2');
    assert.equal(fs.existsSync(path.join(uploadRoot, 'foto-snap.webp')), false);
    assert.deepEqual(
      fs.readdirSync(backupRoot).filter((n) => n.startsWith('.restore-tx-')),
      [],
    );

    // 2) Simulasikan file media hilang ketika manifest mengklaim mediaFiles = 1
    fs.rmSync(path.join(backupRoot, 'media', '2026-12-09', 'foto-snap.webp'));
    assert.throws(() => store.restoreBackupSnapshot('2026-12-09'), /tidak cocok dengan manifest/);
    assert.equal(store.getSettings().tagline, 'Live Data V2 Aman');

    // Pulihkan file media untuk uji selanjutnya
    fs.writeFileSync(path.join(backupRoot, 'media', '2026-12-09', 'foto-snap.webp'), Buffer.from('SNAP_MEDIA_V1'));

    // 3) Symlink di snapshot harus ditolak
    const symlinkTarget = path.join(backupRoot, 'backup-log.json');
    const dangerousLink = path.join(backupRoot, 'media', '2026-12-09', 'evil-link.webp');
    try {
      fs.symlinkSync(symlinkTarget, dangerousLink);
      assert.throws(() => store.restoreBackupSnapshot('2026-12-09'), /Tautan simbolik/);
    } finally {
      if (fs.existsSync(dangerousLink)) fs.unlinkSync(dangerousLink);
    }

    // 4) JSON di snapshot rusak -> data aktif tetap utuh
    fs.writeFileSync(
      path.join(backupRoot, 'content', '2026-12-09', 'site', 'settings.json'),
      '{corrupt-json',
      'utf8',
    );
    assert.throws(() => store.restoreBackupSnapshot('2026-12-09'));
    assert.equal(store.getSettings().tagline, 'Live Data V2 Aman');
  });
});

test('patchStudent memperbarui satu siswa dan menolak penyimpanan bila expectedUpdatedAt usang (409)', () => {
  withTempStore({}, ({ store }) => {
    store.init();
    const initialList = store.getStudents();
    const initialUpdatedAt = store.getStudentsUpdatedAt();

    const patched = store.patchStudent(
      'student-01',
      (cur) => ({ ...cur, name: 'Ahmad Fauzan', published: true }),
      initialUpdatedAt,
    );
    assert.equal(patched.student.name, 'Ahmad Fauzan');
    assert.equal(patched.students[0].name, 'Ahmad Fauzan');
    assert.ok(patched.updatedAt.length > 0);

    // Permintaan lain dengan expectedUpdatedAt lama harus gagal dengan ConflictError
    assert.throws(
      () =>
        store.patchStudent(
          'student-02',
          (cur) => ({ ...cur, name: 'Bima Sakti' }),
          initialUpdatedAt,
        ),
      (err) => err instanceof ConflictError && err.currentData !== undefined,
    );

    // saveStudents penuh dengan expectedUpdatedAt lama juga melempar ConflictError
    assert.throws(
      () => store.saveStudents(initialList, initialUpdatedAt),
      (err) => err instanceof ConflictError,
    );
  });
});

test('partitionBulkStudentFiles melaporkan penolakan secara eksplisit dan reassignQueueItemTarget mencegah duplikasi target', () => {
  const validSmall = (name: string) => ({ name, type: 'image/jpeg', size: 120 * 1024 });

  const mixed = [
    validSmall('01.jpg'),
    { name: 'vector.svg', type: 'image/svg+xml', size: 1200 },
    { name: 'dokumen.pdf', type: 'application/pdf', size: 5000 },
    { name: 'kosong.png', type: 'image/png', size: 0 },
    { name: 'raksasa.jpg', type: 'image/jpeg', size: 20 * 1024 * 1024 },
  ];

  const firstPass = partitionBulkStudentFiles(mixed);
  assert.equal(firstPass.accepted.length, 1);
  assert.equal(firstPass.accepted[0].name, '01.jpg');
  assert.equal(firstPass.rejected.length, 4);
  assert.match(firstPass.rejected[0].reason, /Format tidak didukung/);
  assert.match(firstPass.rejected[2].reason, /kosong/);
  assert.match(firstPass.rejected[3].reason, /batas/);

  // Kelebihan > 32 berkas tidak dibuang diam-diam melainkan dilaporkan di rejected
  const thirtyFive = Array.from({ length: 35 }, (_, i) =>
    validSmall(`${String(i + 1).padStart(2, '0')}.webp`),
  );
  const overflowPass = partitionBulkStudentFiles(thirtyFive);
  assert.equal(overflowPass.accepted.length, MAX_BULK_STUDENT_FILES);
  assert.equal(overflowPass.rejected.length, 3);
  assert.match(overflowPass.rejected[0].reason, /Melebihi batas 32/);

  // Cegah duplikasi target antar item antrean
  const students = [
    { number: 1, name: 'Ahmad Fauzan' },
    { number: 2, name: 'Aisyah Putri' },
    { number: 3, name: 'Bagas Pratama' },
  ];
  const queue = [
    {
      id: 'q1',
      file: { name: '01_ahmad.jpg' },
      targetIndex: 0,
      matchReason: 'number' as const,
    },
    {
      id: 'q2',
      file: { name: 'IMG_002.jpg' },
      targetIndex: 1,
      matchReason: 'empty-slot' as const,
    },
  ];

  const blocked = reassignQueueItemTarget(queue, 'q2', 0, students);
  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.match(blocked.error, /01_ahmad\.jpg/);
    assert.match(blocked.error, /Ahmad Fauzan/);
  }

  const allowed = reassignQueueItemTarget(queue, 'q2', 2, students);
  assert.equal(allowed.ok, true);
  if (allowed.ok) {
    assert.equal(allowed.items[1].targetIndex, 2);
    assert.equal(allowed.items[1].matchReason, 'manual');
  }
});

test('cleanupOrphanUploads menghapus berkas & varian WebP yatim serta menjaga berkas tereferensi dan cadangan', () => {
  withTempStore({ retentionDays: 7, includeMedia: true }, ({ uploadRoot, store }) => {
    store.init();
    fs.mkdirSync(uploadRoot, { recursive: true });

    // Buat file tereferensi oleh artikel + varian WebP
    fs.writeFileSync(path.join(uploadRoot, 'art-cover.png'), Buffer.from('ART_COVER'));
    fs.writeFileSync(path.join(uploadRoot, 'art-cover-640w.webp'), Buffer.from('ART_640'));
    fs.writeFileSync(path.join(uploadRoot, 'art-cover-1280w.webp'), Buffer.from('ART_1280'));

    // File tereferensi di galeri (hanya URL utama & thumbUrl)
    fs.writeFileSync(path.join(uploadRoot, 'gal-1.jpg'), Buffer.from('GAL_1'));
    fs.writeFileSync(path.join(uploadRoot, 'gal-1-640w.webp'), Buffer.from('GAL_640'));
    fs.writeFileSync(path.join(uploadRoot, 'gal-1-1280w.webp'), Buffer.from('GAL_1280'));

    // File orphan + varian WebP yang tidak direferensikan di mana pun
    fs.writeFileSync(path.join(uploadRoot, 'orphan-1.png'), Buffer.from('ORPHAN'));
    fs.writeFileSync(path.join(uploadRoot, 'orphan-1-640w.webp'), Buffer.from('ORPHAN_640'));
    fs.writeFileSync(path.join(uploadRoot, 'orphan-1-1280w.webp'), Buffer.from('ORPHAN_1280'));

    // File tereferensi di draf autosave
    fs.writeFileSync(path.join(uploadRoot, 'draft-pic.webp'), Buffer.from('DRAFT_PIC'));

    const settings = store.getSettings();
    settings.heroSlides = [
      { id: 'h1', imageUrl: '/uploads/art-cover.png', imageAlt: 'Hero', caption: '' },
    ];
    store.saveSettings(settings);

    store.saveGallery([
      {
        id: 'g1',
        title: 'Galeri Uji',
        category: 'Sekolah',
        caption: '',
        imageUrl: '/uploads/gal-1.jpg',
        thumbUrl: '/uploads/gal-1-640w.webp',
        largeUrl: '/uploads/gal-1-1280w.webp',
        imageAlt: 'Galeri',
        featured: true,
        published: true,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ]);

    store.saveDrafts({
      'draft-1': {
        savedAt: '2026-12-01T00:00:00.000Z',
        article: {
          id: 'draft-1',
          kind: 'berita',
          title: 'Draf Berkas',
          slug: 'draf-berkas',
          excerpt: 'Ringkasan',
          category: 'Umum',
          author: 'Admin',
          status: 'draft',
          publishedAt: '2026-12-01T00:00:00.000Z',
          updatedAt: '2026-12-01T00:00:00.000Z',
          featured: false,
          featuredImage: '/uploads/draft-pic.webp',
          blocks: [],
          seo: {
            seoTitle: '',
            metaDescription: '',
            canonicalUrl: '',
            ogTitle: '',
            ogDescription: '',
            ogImage: '',
            noIndex: false,
          },
          revisions: [],
        },
      },
    });

    const dry = store.cleanupOrphanUploads({ dryRun: true, graceMs: 0 });
    assert.deepEqual(dry.deletedFiles, []);
    assert.deepEqual(
      [...dry.orphanFiles].sort(),
      ['orphan-1-1280w.webp', 'orphan-1-640w.webp', 'orphan-1.png'],
    );
    assert.equal(fs.existsSync(path.join(uploadRoot, 'orphan-1.png')), true);

    const cleaned = store.cleanupOrphanUploads({ dryRun: false, graceMs: 0 });
    assert.equal(cleaned.deletedFiles.length, 3);
    assert.equal(fs.existsSync(path.join(uploadRoot, 'orphan-1.png')), false);
    assert.equal(fs.existsSync(path.join(uploadRoot, 'orphan-1-640w.webp')), false);
    assert.equal(fs.existsSync(path.join(uploadRoot, 'orphan-1-1280w.webp')), false);

    // Semua berkas tereferensi & variannya wajib tetap ada
    assert.equal(fs.existsSync(path.join(uploadRoot, 'art-cover.png')), true);
    assert.equal(fs.existsSync(path.join(uploadRoot, 'art-cover-640w.webp')), true);
    assert.equal(fs.existsSync(path.join(uploadRoot, 'art-cover-1280w.webp')), true);
    assert.equal(fs.existsSync(path.join(uploadRoot, 'gal-1.jpg')), true);
    assert.equal(fs.existsSync(path.join(uploadRoot, 'gal-1-640w.webp')), true);
    assert.equal(fs.existsSync(path.join(uploadRoot, 'draft-pic.webp')), true);
  });
});

test('BACKUP_INCLUDE_VIDEOS default false mengecualikan uploads/videos dan restore menjaga video yang ada', () => {
  assert.equal(shouldBackupIncludeVideos({}), false);
  assert.equal(shouldBackupIncludeVideos({ BACKUP_INCLUDE_VIDEOS: 'false' }), false);
  assert.equal(shouldBackupIncludeVideos({ BACKUP_INCLUDE_VIDEOS: 'true' }), true);

  withTempStore({ retentionDays: 7, includeMedia: true }, ({ uploadRoot, backupRoot, store }) => {
    store.init();
    const videosDir = path.join(uploadRoot, 'videos');
    fs.mkdirSync(videosDir, { recursive: true });
    fs.writeFileSync(path.join(uploadRoot, 'foto-kelas.webp'), Buffer.from('IMG_OK'));
    fs.writeFileSync(path.join(videosDir, 'klip-random.mp4'), Buffer.from('MP4_VIDEO_BYTES'));

    // Default includeVideos=false -> snapshot media tidak menyalin uploads/videos/
    const snapNoVid = store.createBackupSnapshot({ dateKey: '2026-12-14', scope: 'manual' });
    assert.equal(snapNoVid.status, 'ok');
    assert.equal(snapNoVid.videosIncluded, false);
    assert.equal(fs.existsSync(path.join(backupRoot, 'media', '2026-12-14', 'foto-kelas.webp')), true);
    assert.equal(
      fs.existsSync(path.join(backupRoot, 'media', '2026-12-14', 'videos', 'klip-random.mp4')),
      false,
    );

    // Restore snapshot tanpa video TIDAK boleh menghapus video aktif di uploads/videos/
    fs.writeFileSync(path.join(videosDir, 'klip-baru.mp4'), Buffer.from('NEW_VIDEO_KEEP'));
    const restored = store.restoreBackupSnapshot('2026-12-14', { restoreMedia: true });
    assert.equal(restored.videosRestored, false);
    assert.equal(fs.existsSync(path.join(videosDir, 'klip-random.mp4')), true);
    assert.equal(fs.existsSync(path.join(videosDir, 'klip-baru.mp4')), true);

    // Snapshot dengan includeVideos=true wajib menyertakan uploads/videos/
    const snapWithVid = store.createBackupSnapshot({
      dateKey: '2026-12-15',
      scope: 'manual',
      includeVideos: true,
    });
    assert.equal(snapWithVid.status, 'ok');
    assert.equal(snapWithVid.videosIncluded, true);
    assert.equal(
      fs.existsSync(path.join(backupRoot, 'media', '2026-12-15', 'videos', 'klip-random.mp4')),
      true,
    );
  });
});

test('cleanupOrphanUploads melindungi videoUrl, posterUrl, showcase screenshot, serta menghapus video orphan', () => {
  withTempStore({ retentionDays: 7, includeMedia: true }, ({ uploadRoot, store }) => {
    store.init();
    const videosDir = path.join(uploadRoot, 'videos');
    fs.mkdirSync(videosDir, { recursive: true });

    fs.writeFileSync(path.join(videosDir, 'vid-keep.mp4'), Buffer.from('VIDEO_KEEP'));
    fs.writeFileSync(path.join(videosDir, 'vid-orphan.mp4'), Buffer.from('VIDEO_ORPHAN'));
    fs.writeFileSync(path.join(uploadRoot, 'poster-keep.webp'), Buffer.from('POSTER_KEEP'));
    fs.writeFileSync(path.join(uploadRoot, 'ig-showcase.webp'), Buffer.from('IG_SCREENSHOT'));
    fs.writeFileSync(path.join(uploadRoot, 'tt-showcase.webp'), Buffer.from('TT_SCREENSHOT'));

    const settings = store.getSettings();
    settings.instagramShowcase = {
      enabled: true,
      profileUrl: 'https://instagram.com/9h_spendaboj',
      screenshotUrl: '/uploads/ig-showcase.webp',
      altText: 'IG IX-H',
    };
    settings.tiktokShowcase = {
      enabled: true,
      profileUrl: 'https://www.tiktok.com/@9h_spendaboj',
      screenshotUrl: '/uploads/tt-showcase.webp',
      altText: 'TT IX-H',
    };
    store.saveSettings(settings);

    store.saveGallery([
      {
        id: 'vid-1',
        title: 'Video Random',
        category: 'Random',
        caption: '',
        mediaType: 'video',
        videoSource: 'upload',
        videoCategory: 'random',
        videoUrl: '/uploads/videos/vid-keep.mp4',
        posterUrl: '/uploads/poster-keep.webp',
        imageUrl: '/uploads/poster-keep.webp',
        imageAlt: 'Video Random',
        featured: false,
        published: true,
        consentConfirmed: true,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ]);

    const res = store.cleanupOrphanUploads({
      dryRun: false,
      graceMs: 0,
      targetUrls: ['/uploads/videos/vid-orphan.mp4'],
    });
    assert.deepEqual(res.deletedFiles, ['videos/vid-orphan.mp4']);
    assert.equal(fs.existsSync(path.join(videosDir, 'vid-orphan.mp4')), false);
    assert.equal(fs.existsSync(path.join(videosDir, 'vid-keep.mp4')), true);
    assert.equal(fs.existsSync(path.join(uploadRoot, 'poster-keep.webp')), true);
    assert.equal(fs.existsSync(path.join(uploadRoot, 'ig-showcase.webp')), true);
    assert.equal(fs.existsSync(path.join(uploadRoot, 'tt-showcase.webp')), true);
  });
});

test('filterStudentsForDirectory membagi rentang 1-16 dan 17-32 serta mencari lintas seluruh kelas', () => {
  const roster = Array.from({ length: 32 }, (_, idx) => ({
    id: `stu-${idx + 1}`,
    number: idx + 1,
    name: idx === 20 ? 'Zidan Pratama' : `Siswa ${idx + 1}`,
    photoUrl: idx < 5 ? `/uploads/s${idx + 1}.webp` : '',
    published: idx !== 30,
    hidePhoto: idx === 2,
    roleLabel: idx === 0 ? 'Ketua Kelas' : '',
    instagramHandle: idx === 20 ? '@zidan.ixh' : '',
  }));

  const firstHalf = filterStudentsForDirectory(roster, {
    searchQuery: '',
    filter: 'all',
    range: '1-16',
  });
  assert.equal(firstHalf.length, 16);
  assert.equal(firstHalf[0].stu.number, 1);
  assert.equal(firstHalf[15].stu.number, 16);

  const secondHalf = filterStudentsForDirectory(roster, {
    searchQuery: '',
    filter: 'all',
    range: '17-32',
  });
  assert.equal(secondHalf.length, 16);
  assert.equal(secondHalf[0].stu.number, 17);
  assert.equal(secondHalf[15].stu.number, 32);

  // Pencarian lintas rentang menemukan siswa #21 meskipun rentang aktif 1-16
  const searchCrossRange = filterStudentsForDirectory(roster, {
    searchQuery: 'zidan',
    filter: 'all',
    range: '1-16',
  });
  assert.equal(searchCrossRange.length, 1);
  assert.equal(searchCrossRange[0].stu.number, 21);

  const hiddenOnly = filterStudentsForDirectory(roster, {
    searchQuery: '',
    filter: 'hidden',
    range: '1-16',
  });
  assert.deepEqual(
    hiddenOnly.map((item) => item.stu.number),
    [3, 31],
  );
});


