import fs from 'node:fs';
import path from 'node:path';
import type {
  ArticleRecord,
  BackupRunRecord,
  BackupStatusSummary,
  ClassOfficerRecord,
  EventRecord,
  GalleryItemRecord,
  GuestbookMessage,
  MediaAsset,
  SiteSettings,
  StudentRecord,
} from '../src/lib/types';
import { blocksToTipTapDoc, computeReadingMinutes, countDocWords } from '../src/lib/articleDoc';

export interface ArticleDraftEntry {
  savedAt: string;
  article: Partial<ArticleRecord>;
}

export class ConflictError<T = unknown> extends Error {
  readonly currentUpdatedAt: string;
  readonly currentData: T;

  constructor(message: string, currentUpdatedAt: string, currentData: T) {
    super(message);
    this.name = 'ConflictError';
    this.currentUpdatedAt = currentUpdatedAt;
    this.currentData = currentData;
  }
}

export function shouldSeedDemoContent(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.NODE_ENV === 'production') return false;
  if (env.SEED_DEMO_CONTENT === 'false') return false;
  return true;
}

export function parseBackupRetentionDays(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = Number(env.BACKUP_RETENTION_DAYS);
  if (!Number.isFinite(raw) || raw < 1) return 14;
  return Math.min(365, Math.floor(raw));
}

export function shouldBackupIncludeMedia(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.BACKUP_INCLUDE_MEDIA !== 'false';
}

export function shouldBackupIncludeVideos(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.BACKUP_INCLUDE_VIDEOS === 'true';
}

const HERO_CEREMONY_IMAGE =
  '/assets/aistudio/AABkmLe6JqpR6Jzc8elL4IbUs1udG1orE-KMjkbobPULcltkO7su-ntPakjaKff_tDxRJRXjzCJ0ChV5TeyaROkp5yI48eluRxzPUPW9rgI5japKawemUj_yv_zFVp45i7h4KEtx_1KZs0_736c3524.jpg';

const DATE_DIR_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_BACKUP_LOG_ENTRIES = 30;
const BACKUP_MANIFEST_FILENAME = '.backup-manifest.json';
const MANAGED_CONTENT_DOMAINS = new Set([
  'site',
  'articles',
  'events',
  'students',
  'structure',
  'gallery',
  'guestbook',
  'media',
]);
const RUNTIME_PRESERVED_REL_PATHS = new Set(['articles/drafts.json']);
const ARRAY_SCHEMA_REL_PATHS = new Set([
  'articles/index.json',
  'events/index.json',
  'students/students.json',
  'structure/structure.json',
  'gallery/index.json',
  'guestbook/messages.json',
  'media/index.json',
]);

interface BackupSnapshotManifest {
  version: 2;
  dateKey: string;
  timestamp: string;
  status: 'ok';
  complete: true;
  jsonFiles: number;
  mediaIncluded: boolean;
  videosIncluded?: boolean;
  mediaFiles: number;
  mediaBytes: number;
}

export interface RestoreSnapshotResult {
  dateKey: string;
  restoredJsonFiles: number;
  restoredMediaFiles: number;
  removedStaleFiles: number;
  mediaRestored: boolean;
  videosRestored: boolean;
}

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function isDangerousEntryName(name: string): boolean {
  if (!name || name === '.' || name === '..') return true;
  if (name.includes('/') || name.includes('\\') || name.includes('\0')) return true;
  return /[\x00-\x1f]/.test(name);
}

function assertNotSymlink(targetPath: string, label = targetPath): void {
  const stat = fs.lstatSync(targetPath);
  if (stat.isSymbolicLink()) {
    throw new Error(`Tautan simbolik tidak diizinkan dalam direktori penyimpanan (${path.basename(label)}).`);
  }
}

function assertConfinedPath(baseDir: string, candidatePath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(candidatePath);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Akses jalur di luar direktori penyimpanan ditolak.');
  }
  return resolvedTarget;
}

function normalizeRelPosix(relPath: string): string {
  return relPath.split(path.sep).join('/');
}

function validateSnapshotJsonStructure(relPosix: string, parsed: unknown): void {
  if (relPosix === 'site/settings.json') {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Struktur site/settings.json pada snapshot tidak valid.');
    }
    return;
  }
  if (ARRAY_SCHEMA_REL_PATHS.has(relPosix) && !Array.isArray(parsed)) {
    throw new Error(`Struktur ${relPosix} pada snapshot harus berupa daftar (array).`);
  }
}

function atomicWriteString(filePath: string, payload: string): void {
  ensureDir(path.dirname(filePath));
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, payload, 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

function atomicCopyFile(srcPath: string, destPath: string): void {
  ensureDir(path.dirname(destPath));
  const tmpPath = `${destPath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.copyFileSync(srcPath, tmpPath);
    fs.renameSync(tmpPath, destPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

function getTodayDateKey(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function copyContentSnapshot(
  srcDir: string,
  destDir: string,
  stats = { files: 0 },
): { files: number } {
  if (!fs.existsSync(srcDir)) return stats;
  assertNotSymlink(srcDir);
  ensureDir(destDir);
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (
      entry.name === '.backup' ||
      entry.name.startsWith('.staging-') ||
      entry.name.startsWith('.restore-')
    ) {
      continue;
    }
    if (isDangerousEntryName(entry.name)) continue;
    const srcPath = path.join(srcDir, entry.name);
    assertNotSymlink(srcPath);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyContentSnapshot(srcPath, destPath, stats);
    } else if (entry.isFile() && entry.name.endsWith('.json')) {
      fs.copyFileSync(srcPath, destPath);
      stats.files++;
    }
  }
  return stats;
}

function copyMediaSnapshot(
  srcDir: string,
  destDir: string,
  stats = { files: 0, bytes: 0 },
  opts?: { excludeTopDirs?: Set<string> },
  isRoot = true,
): { files: number; bytes: number } {
  if (!fs.existsSync(srcDir)) return stats;
  assertNotSymlink(srcDir);
  ensureDir(destDir);
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || isDangerousEntryName(entry.name)) continue;
    if (isRoot && entry.isDirectory() && opts?.excludeTopDirs?.has(entry.name)) {
      continue;
    }
    const srcPath = path.join(srcDir, entry.name);
    assertNotSymlink(srcPath);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyMediaSnapshot(srcPath, destPath, stats, opts, false);
    } else if (entry.isFile()) {
      const st = fs.statSync(srcPath);
      fs.copyFileSync(srcPath, destPath);
      stats.files++;
      stats.bytes += st.size;
    }
  }
  return stats;
}

function promoteStagedDir(stagingDir: string, targetDir: string): void {
  const prevDir = `${targetDir}.prev-${process.pid}-${Date.now()}`;
  let movedPrev = false;
  try {
    if (fs.existsSync(targetDir)) {
      fs.renameSync(targetDir, prevDir);
      movedPrev = true;
    }
    fs.renameSync(stagingDir, targetDir);
    if (movedPrev && fs.existsSync(prevDir)) {
      fs.rmSync(prevDir, { recursive: true, force: true });
    }
  } catch (err) {
    if (movedPrev && !fs.existsSync(targetDir) && fs.existsSync(prevDir)) {
      try {
        fs.renameSync(prevDir, targetDir);
      } catch {
        // ignore rollback error
      }
    }
    throw err;
  }
}

function pruneOldDateDirs(parentDir: string, retentionDays: number, minKeep = 1): void {
  if (!fs.existsSync(parentDir)) return;
  const keepCount = Math.max(minKeep, retentionDays);
  const existing = fs
    .readdirSync(parentDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && DATE_DIR_REGEX.test(e.name))
    .map((e) => e.name)
    .sort();

  if (existing.length > keepCount) {
    const toRemove = existing.slice(0, existing.length - keepCount);
    for (const folder of toRemove) {
      fs.rmSync(path.join(parentDir, folder), { recursive: true, force: true });
    }
  }
}

function collectManagedJsonRelPaths(rootDir: string, relPrefix = ''): string[] {
  if (!fs.existsSync(rootDir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    if (
      entry.name.startsWith('.') ||
      entry.name.endsWith('.tmp') ||
      isDangerousEntryName(entry.name)
    ) {
      continue;
    }
    const fullPath = path.join(rootDir, entry.name);
    const stat = fs.lstatSync(fullPath);
    if (stat.isSymbolicLink()) continue;
    const relPath = relPrefix ? path.join(relPrefix, entry.name) : entry.name;
    if (stat.isDirectory()) {
      const topDomain = normalizeRelPosix(relPath).split('/')[0];
      if (!relPrefix && !MANAGED_CONTENT_DOMAINS.has(topDomain)) {
        continue;
      }
      results.push(...collectManagedJsonRelPaths(fullPath, relPath));
    } else if (stat.isFile() && entry.name.endsWith('.json')) {
      results.push(normalizeRelPosix(relPath));
    }
  }
  return results;
}

function readJsonOrInit<T>(filePath: string, fallback: T): T {
  ensureDir(path.dirname(filePath));
  if (!fs.existsSync(filePath)) {
    atomicWriteString(filePath, JSON.stringify(fallback, null, 2));
    return fallback;
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  try {
    return JSON.parse(raw) as T;
  } catch (err) {
    const corruptCopy = `${filePath}.corrupt-${Date.now()}`;
    try {
      fs.copyFileSync(filePath, corruptCopy);
    } catch {
      // ignore copy error, still throw below
    }
    throw new Error(
      `Berkas JSON rusak terdeteksi di ${path.basename(filePath)} (salinan disimpan ke ${path.basename(corruptCopy)}): ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export function getDefaultSettings(): SiteSettings {
  return {
    siteOrigin: process.env.SITE_ORIGIN || 'https://ixh-hub.my.id',
    className: 'IX-H',
    tagline: 'Together We Learn, Together We Grow.',
    taglineId: 'Belajar bersama, tumbuh bersama.',
    schoolName: 'SMPN 1 Bojongsari',
    schoolShortName: 'SPENSARI',
    schoolAddress: 'Jl. Raya Bojongsari, Kec. Bojongsari, Kab. Purbalingga, Jawa Tengah 53362',
    schoolPhone: '(0281) 6597061',
    schoolEmail: 'smpn1bojongsari@yahoo.co.id',
    classEmail: 'classixh.spensari@gmail.com',
    homeroomTeacher: 'Ibu Nunung, S.Pd',
    academicPeriod: '2024/2027',
    studentCount: 32,
    mapsUrl: '',
    instagramHandle: '@theclass.of_ixh',
    instagramUrl: 'https://www.instagram.com/theclass.of_ixh',
    tiktokHandle: '@theclass.of_ixh',
    tiktokUrl: 'https://www.tiktok.com/@theclass.of_ixh',
    instagramShowcase: {
      enabled: false,
      profileUrl: 'https://www.instagram.com/theclass.of_ixh',
      screenshotUrl: '',
      altText: 'Tangkapan layar profil Instagram kelas IX-H',
      screenshotUpdatedAt: '',
    },
    tiktokShowcase: {
      enabled: false,
      profileUrl: 'https://www.tiktok.com/@theclass.of_ixh',
      screenshotUrl: '',
      altText: 'Tangkapan layar profil TikTok kelas IX-H',
      screenshotUpdatedAt: '',
    },
    heroEyebrow: 'SELAMAT DATANG DI IX-H',
    heroTitleLine1: 'Together We Learn,',
    heroTitleLine2: 'Together We Grow.',
    heroIntro:
      'Situs resmi kelas IX-H, tempat kami mendokumentasikan kegiatan, mengenalkan anggota, dan menyimpan kenangan selama belajar bersama.',
    heroSlides: [
      {
        id: 'slide-1',
        imageUrl: HERO_CEREMONY_IMAGE,
        imageAlt:
          'Upacara bendera siswa SMPN 1 Bojongsari di halaman sekolah dengan latar gunung Slamet',
        caption: 'Upacara Bendera di Halaman SMPN 1 Bojongsari',
        credit: 'Dokumentasi Sekolah SMPN 1 Bojongsari',
      },
    ],
    aboutHeadingLead: 'Mengenal Lebih Dekat',
    aboutHeadingHighlight: 'Kelas IX-H.',
    aboutIntro:
      'IX-H adalah kelas beranggotakan 32 siswa. Di sini kami mencatat kegiatan, saling mengenal, dan menyimpan kenangan yang kami buat bersama.',
    vision:
      'Menjadi kelas yang kompak, berprestasi, dan berkarakter, tempat setiap siswa belajar, berkembang, dan saling menguatkan.',
    mission: [
      'Menumbuhkan semangat belajar dan kebiasaan saling membantu dalam kegiatan akademik.',
      'Menjaga kekompakan, saling menghargai, dan kerja sama antaranggota kelas.',
      'Mendorong setiap siswa mengembangkan minat, bakat, dan kreativitas.',
      'Mendokumentasikan kegiatan dan kenangan kelas secara jujur dan terbuka.',
      'Menjaga kedisiplinan, kebersihan, dan nama baik kelas serta sekolah.',
    ],
    values: [
      {
        id: 'val-1',
        title: 'Kebersamaan',
        description: 'Kami maju sebagai satu kelas.',
        icon: 'users',
      },
      {
        id: 'val-2',
        title: 'Kejujuran',
        description: 'Kami berkata dan bertindak apa adanya.',
        icon: 'shield-check',
      },
      {
        id: 'val-3',
        title: 'Tanggung jawab',
        description: 'Kami menyelesaikan apa yang menjadi bagian kami.',
        icon: 'target',
      },
      {
        id: 'val-4',
        title: 'Saling menghargai',
        description: 'Kami mendengar dan menghormati perbedaan.',
        icon: 'handshake',
      },
      {
        id: 'val-5',
        title: 'Semangat belajar',
        description: 'Kami terus ingin tahu dan mau berusaha.',
        icon: 'book-open',
      },
      {
        id: 'val-6',
        title: 'Kreativitas',
        description: 'Kami berani mencoba dan menghadirkan ide baru.',
        icon: 'lightbulb',
      },
    ],
    ctaBannerText: 'Punya kesan atau pesan untuk IX-H? Tulis di Buku Tamu.',
    copyApproved: false,
    searchConsoleVerificationCode: '',
    searchConsoleConnected: false,
  };
}

export function getDefaultStudents(): StudentRecord[] {
  return Array.from({ length: 32 }, (_, idx) => {
    const num = idx + 1;
    return {
      number: num,
      id: `student-${String(num).padStart(2, '0')}`,
      name: '',
      roleLabel: '',
      bio: '',
      photoUrl: '',
      photoAlt: '',
      instagramHandle: '',
      hidePhoto: false,
      published: false,
    };
  });
}

export function getDefaultStructure(): ClassOfficerRecord[] {
  return [
    {
      id: 'wali-kelas',
      name: 'Ibu Nunung, S.Pd',
      role: 'Wali Kelas IX-H',
      isHomeroom: true,
      parentId: '',
      studentId: '',
      order: 1,
      photoUrl: '',
      photoAlt: 'Wali Kelas IX-H Ibu Nunung, S.Pd',
      note: 'Pembimbing dan wali kelas IX-H SMPN 1 Bojongsari periode 2024/2027.',
      published: true,
    },
  ];
}

export function getDefaultArticles(
  env: Record<string, string | undefined> = process.env,
): ArticleRecord[] {
  if (!shouldSeedDemoContent(env)) return [];
  const origin = env.SITE_ORIGIN || 'https://ixh-hub.my.id';
  const slug = 'diskusi-kelompok-dan-penyusunan-target-belajar-ix-h';
  const blocks: ArticleRecord['blocks'] = [
    {
      id: 'blk-1',
      type: 'paragraph',
      text: 'Bertempat di ruang kelas IX-H SMPN 1 Bojongsari, seluruh siswa melaksanakan sesi diskusi kelompok untuk mengevaluasi perkembangan belajar sekaligus menyusun target akademik bersama pada semester berjalan. Kegiatan ini berlangsung dengan suasana akrab, tertib, dan penuh semangat kolaborasi.',
    },
    {
      id: 'blk-2',
      type: 'heading',
      level: 2,
      text: 'Kesepakatan Belajar dan Budaya Kelas',
    },
    {
      id: 'blk-3',
      type: 'paragraph',
      text: 'Dalam diskusi tersebut, setiap kelompok memetakan mata pelajaran yang membutuhkan pendalaman tambahan serta membagi peran belajar sebaya agar tidak ada teman sekelas yang tertinggal. Selain target nilai dan persiapan ujian, kelas IX-H juga meninjau kembali penerapan budaya 5S (Senyum, Salam, Sapa, Sopan, Santun) serta 7 Kebiasaan Anak Indonesia Hebat dalam keseharian di sekolah.',
    },
    {
      id: 'blk-4',
      type: 'list',
      ordered: false,
      items: [
        'Membentuk kelompok belajar lintas minat untuk saling membantu memahami materi pelajaran.',
        'Menjaga kedisiplinan jadwal piket kebersihan dan kerapian ruang kelas setiap pagi.',
        'Mendokumentasikan kegiatan kelas secara rutin melalui tim redaksi dan galeri resmi IX-H.',
      ],
    },
    {
      id: 'blk-5',
      type: 'blockquote',
      text: 'Belajar bersama bukan hanya soal nilai di rapor, tetapi tentang bagaimana kita saling menguatkan, menghargai pendapat teman, dan tumbuh menjadi pribadi yang bertanggung jawab.',
      attribution: 'Kesepakatan Bersama Kelas IX-H SMPN 1 Bojongsari',
    },
    {
      id: 'blk-6',
      type: 'heading',
      level: 2,
      text: 'Langkah Selanjutnya',
    },
    {
      id: 'blk-7',
      type: 'paragraph',
      text: 'Hasil diskusi kelompok ini selanjutnya dirangkum menjadi agenda kerja pengurus kelas bersama wali kelas Ibu Nunung, S.Pd. Orang tua, guru, serta teman-teman sekolah dapat memantau pembaruan kegiatan berikutnya melalui laman Berita dan Agenda pada situs resmi IX-H ini.',
    },
  ];
  const body = blocksToTipTapDoc(blocks);
  return [
    {
      id: 'art-contoh-ixh-01',
      kind: 'berita',
      title: 'Diskusi Kelompok dan Penyusunan Target Belajar Kelas IX-H',
      slug,
      excerpt:
        'Siswa kelas IX-H SMPN 1 Bojongsari menggelar diskusi kelompok di ruang kelas untuk menyepakati target belajar semester ini serta pembiasaan 7 Kebiasaan Anak Indonesia Hebat.',
      category: 'Kegiatan Kelas',
      author: 'Tim Redaksi IX-H',
      authorName: 'Tim Redaksi IX-H',
      photographer: 'Dokumentasi Kelas IX-H',
      tags: ['Diskusi Kelas', 'Target Belajar', '7 Kebiasaan'],
      readingMinutes: computeReadingMinutes(countDocWords(body)),
      status: 'published',
      publishedAt: '2026-12-10T08:00:00+07:00',
      updatedAt: '2026-12-10T08:00:00+07:00',
      featured: true,
      featuredImage: '/demo/diskusi-kelompok-ixh.jpg',
      featuredImageAlt:
        'Siswa kelas IX-H SMPN 1 Bojongsari berdiskusi kelompok bersama di ruang kelas dengan buku catatan terbuka',
      featuredImageCaption:
        'Suasana diskusi kelompok siswa kelas IX-H saat menyusun gagasan utama dan kesepakatan belajar kelas.',
      featuredImageCredit: 'Dokumentasi Kelas IX-H',
      blocks,
      body,
      bodyVersion: 2,
      seo: {
        seoTitle: 'Diskusi Kelompok dan Penyusunan Target Belajar Kelas IX-H | IX-H SPENSARI',
        metaDescription:
          'Laporan kegiatan diskusi kelompok 32 siswa kelas IX-H SMPN 1 Bojongsari dalam menyepakati target belajar semester ini dan budaya kelas.',
        canonicalUrl: `${origin.replace(/\/+$/, '')}/berita/${slug}`,
        ogTitle: 'Diskusi Kelompok dan Penyusunan Target Belajar Kelas IX-H',
        ogDescription:
          'Siswa kelas IX-H SMPN 1 Bojongsari berdiskusi kelompok menyepakati target belajar dan budaya kelas bersama.',
        ogImage: '/demo/diskusi-kelompok-ixh.jpg',
        noIndex: false,
      },
      revisions: [
        {
          timestamp: '2026-12-10T08:00:00+07:00',
          summary: 'Contoh artikel berita perdana diterbitkan',
          editor: 'Tim Redaksi IX-H',
        },
      ],
    },
  ];
}

export function getDefaultGallery(
  env: Record<string, string | undefined> = process.env,
): GalleryItemRecord[] {
  if (!shouldSeedDemoContent(env)) return [];
  return [
    {
      id: 'gal-diskusi-ixh-01',
      title: 'Diskusi Kelompok Kelas IX-H',
      category: 'Kegiatan Belajar',
      caption:
        'Suasana diskusi kelompok siswa kelas IX-H saat bertukar gagasan dan menyusun kesimpulan materi pelajaran di ruang kelas.',
      dateTaken: '2026-12-10',
      credit: 'Dokumentasi Kelas IX-H',
      imageUrl: '/demo/diskusi-kelompok-ixh.jpg',
      imageAlt:
        'Siswa kelas IX-H SMPN 1 Bojongsari berseragam putih biru berdiskusi kelompok di meja kelas',
      featured: true,
      published: true,
      createdAt: '2026-12-10T08:30:00+07:00',
    },
  ];
}

export interface ContentStoreOptions {
  contentRoot?: string;
  uploadRoot?: string;
  backupRoot?: string;
  retentionDays?: number;
  includeMedia?: boolean;
  includeVideos?: boolean;
  env?: Record<string, string | undefined>;
}

export function createContentStore(options: ContentStoreOptions = {}) {
  const env = options.env ?? process.env;
  const CONTENT_ROOT = path.resolve(
    options.contentRoot ?? env.CONTENT_ROOT ?? path.join(process.cwd(), 'content'),
  );
  const UPLOAD_ROOT = path.resolve(
    options.uploadRoot ?? env.UPLOAD_ROOT ?? path.join(process.cwd(), 'public', 'uploads'),
  );
  const BACKUP_ROOT = path.resolve(
    options.backupRoot ?? env.BACKUP_ROOT ?? path.join(CONTENT_ROOT, '.backup'),
  );
  const retentionDays =
    typeof options.retentionDays === 'number' && options.retentionDays >= 1
      ? Math.min(365, Math.floor(options.retentionDays))
      : parseBackupRetentionDays(env);
  const includeMediaDefault =
    typeof options.includeMedia === 'boolean' ? options.includeMedia : shouldBackupIncludeMedia(env);
  const includeVideosDefault =
    typeof options.includeVideos === 'boolean'
      ? options.includeVideos
      : shouldBackupIncludeVideos(env);

  const CONTENT_BACKUP_DIR = path.join(BACKUP_ROOT, 'content');
  const MEDIA_BACKUP_DIR = path.join(BACKUP_ROOT, 'media');
  const BACKUP_LOG_PATH = path.join(BACKUP_ROOT, 'backup-log.json');

  function readBackupHistory(): BackupRunRecord[] {
    if (!fs.existsSync(BACKUP_LOG_PATH)) return [];
    try {
      const parsed = JSON.parse(fs.readFileSync(BACKUP_LOG_PATH, 'utf8'));
      if (!Array.isArray(parsed)) return [];
      return parsed.map((row) => ({
        ...row,
        mediaIncluded:
          typeof row.mediaIncluded === 'boolean' ? row.mediaIncluded : Number(row.mediaFiles ?? 0) > 0,
        videosIncluded: typeof row.videosIncluded === 'boolean' ? row.videosIncluded : false,
      })) as BackupRunRecord[];
    } catch {
      return [];
    }
  }

  function appendBackupLog(entry: BackupRunRecord): void {
    ensureDir(BACKUP_ROOT);
    const history = readBackupHistory();
    history.unshift(entry);
    atomicWriteString(
      BACKUP_LOG_PATH,
      JSON.stringify(history.slice(0, MAX_BACKUP_LOG_ENTRIES), null, 2),
    );
  }

  function readVerifiedManifest(snapshotDir: string): BackupSnapshotManifest | null {
    const manifestPath = path.join(snapshotDir, BACKUP_MANIFEST_FILENAME);
    if (!fs.existsSync(manifestPath)) return null;
    try {
      assertNotSymlink(manifestPath);
      const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Partial<BackupSnapshotManifest>;
      if (parsed?.complete === true && parsed?.status === 'ok' && parsed?.version === 2) {
        return parsed as BackupSnapshotManifest;
      }
      return null;
    } catch {
      return null;
    }
  }

  function isValidContentSnapshotDir(dirPath: string): boolean {
    if (!fs.existsSync(dirPath)) return false;
    const manifestPath = path.join(dirPath, BACKUP_MANIFEST_FILENAME);
    if (fs.existsSync(manifestPath)) {
      return readVerifiedManifest(dirPath) !== null;
    }
    return true;
  }

  function listDateDirs(dirPath: string, validateManifest = false): string[] {
    if (!fs.existsSync(dirPath)) return [];
    return fs
      .readdirSync(dirPath, { withFileTypes: true })
      .filter(
        (e) =>
          e.isDirectory() &&
          DATE_DIR_REGEX.test(e.name) &&
          (!validateManifest || isValidContentSnapshotDir(path.join(dirPath, e.name))),
      )
      .map((e) => e.name)
      .sort()
      .reverse();
  }

  function createBackupSnapshot(opts?: {
    dateKey?: string;
    scope?: 'daily' | 'manual';
    includeMedia?: boolean;
    includeVideos?: boolean;
    beforePromoteContent?: () => void;
    beforePromoteMedia?: () => void;
  }): BackupRunRecord {
    const dateKey = opts?.dateKey ?? getTodayDateKey();
    if (!DATE_DIR_REGEX.test(dateKey)) {
      throw new Error('Format tanggal backup harus YYYY-MM-DD.');
    }
    const scope = opts?.scope ?? 'manual';
    const withMedia = opts?.includeMedia ?? includeMediaDefault;
    const withVideos = withMedia && (opts?.includeVideos ?? includeVideosDefault);
    const timestamp = new Date().toISOString();

    ensureDir(BACKUP_ROOT);
    ensureDir(CONTENT_BACKUP_DIR);
    if (withMedia) ensureDir(MEDIA_BACKUP_DIR);

    let jsonFiles = 0;
    let mediaFiles = 0;
    let mediaBytes = 0;
    let status: BackupRunRecord['status'] = 'failed';
    let errorMessage: string | undefined;

    const stamp = `${dateKey}-${process.pid}-${Date.now()}`;
    const contentStaging = path.join(CONTENT_BACKUP_DIR, `.staging-${stamp}`);
    const mediaStaging = path.join(MEDIA_BACKUP_DIR, `.staging-${stamp}`);

    try {
      // Tahap 1: Siapkan seluruh staging (JSON + Media bila diaktifkan) sebelum mempromosikan apa pun
      const cStats = copyContentSnapshot(CONTENT_ROOT, contentStaging);
      jsonFiles = cStats.files;

      if (withMedia) {
        const mStats = copyMediaSnapshot(
          UPLOAD_ROOT,
          mediaStaging,
          { files: 0, bytes: 0 },
          withVideos ? undefined : { excludeTopDirs: new Set(['videos']) },
        );
        mediaFiles = mStats.files;
        mediaBytes = mStats.bytes;
      }

      // Tulis manifest selesai di staging hanya setelah seluruh pengumpulan data sukses
      const manifest: BackupSnapshotManifest = {
        version: 2,
        dateKey,
        timestamp,
        status: 'ok',
        complete: true,
        jsonFiles,
        mediaIncluded: withMedia,
        videosIncluded: withVideos,
        mediaFiles,
        mediaBytes,
      };
      atomicWriteString(
        path.join(contentStaging, BACKUP_MANIFEST_FILENAME),
        JSON.stringify(manifest, null, 2),
      );

      // Tahap 2: Promosi atomik seluruh bagian; jika hook uji atau OS gagal sebelum promosi media/konten selesai,
      // snapshot valid sebelumnya tidak tersentuh.
      opts?.beforePromoteContent?.();
      if (withMedia) {
        opts?.beforePromoteMedia?.();
      }

      const contentTarget = path.join(CONTENT_BACKUP_DIR, dateKey);
      const mediaTarget = path.join(MEDIA_BACKUP_DIR, dateKey);
      promoteStagedDir(contentStaging, contentTarget);
      if (withMedia) {
        promoteStagedDir(mediaStaging, mediaTarget);
      } else if (fs.existsSync(mediaTarget)) {
        fs.rmSync(mediaTarget, { recursive: true, force: true });
      }
      status = 'ok';
    } catch (err) {
      status = 'failed';
      errorMessage = err instanceof Error ? err.message : String(err);
      for (const leftover of [contentStaging, mediaStaging]) {
        try {
          if (fs.existsSync(leftover)) {
            fs.rmSync(leftover, { recursive: true, force: true });
          }
        } catch {
          // ignore cleanup error
        }
      }
    }

    if (status === 'ok') {
      try {
        pruneOldDateDirs(CONTENT_BACKUP_DIR, retentionDays, 1);
        pruneOldDateDirs(MEDIA_BACKUP_DIR, retentionDays, 1);
        pruneOldDateDirs(BACKUP_ROOT, retentionDays, 0);
      } catch (err) {
        errorMessage = `Retensi: ${err instanceof Error ? err.message : String(err)}`;
      }
    }

    const record: BackupRunRecord = {
      timestamp,
      dateKey,
      scope,
      status,
      jsonFiles,
      mediaIncluded: withMedia,
      videosIncluded: withVideos,
      mediaFiles,
      mediaBytes,
      ...(errorMessage ? { error: errorMessage } : {}),
    };
    try {
      appendBackupLog(record);
    } catch (err) {
      console.warn('Gagal mencatat log backup:', err);
    }
    return record;
  }

  function ensureDailyBackup(): void {
    try {
      const dateKey = getTodayDateKey();
      const contentTarget = path.join(CONTENT_BACKUP_DIR, dateKey);
      const mediaTarget = path.join(MEDIA_BACKUP_DIR, dateKey);
      const contentValid = isValidContentSnapshotDir(contentTarget);
      const needsContent = !contentValid;
      const needsMedia = includeMediaDefault && (!contentValid || !fs.existsSync(mediaTarget));
      if (needsContent || needsMedia) {
        createBackupSnapshot({
          dateKey,
          scope: 'daily',
          includeMedia: includeMediaDefault,
          includeVideos: includeVideosDefault,
        });
      }
    } catch (err) {
      console.warn('Gagal membuat backup harian konten:', err);
    }
  }

  function writeJson(filePath: string, data: unknown): void {
    atomicWriteString(filePath, JSON.stringify(data, null, 2));
    ensureDailyBackup();
  }

  function getBackupStatus(): BackupStatusSummary {
    const history = readBackupHistory();
    const structuredDates = listDateDirs(CONTENT_BACKUP_DIR, true);
    const legacyDates = listDateDirs(BACKUP_ROOT, false);
    const availableDates = Array.from(new Set([...structuredDates, ...legacyDates])).sort().reverse();
    const validMediaSet = new Set(structuredDates);
    const mediaDates = listDateDirs(MEDIA_BACKUP_DIR).filter((d) => {
      if (!validMediaSet.has(d)) return true;
      const m = readVerifiedManifest(path.join(CONTENT_BACKUP_DIR, d));
      return m ? m.mediaIncluded : true;
    });
    return {
      retentionDays,
      includeMedia: includeMediaDefault,
      includeVideos: includeVideosDefault,
      availableDates,
      mediaDates,
      latestRun: history[0] ?? null,
      history,
    };
  }

  function restoreBackupSnapshot(
    dateKey: string,
    opts?: {
      restoreMedia?: boolean;
      targetContentRoot?: string;
      targetUploadRoot?: string;
      beforeCommitRestore?: () => void;
      afterContentCommit?: () => void;
      afterMediaCommit?: () => void;
    },
  ): RestoreSnapshotResult {
    if (!DATE_DIR_REGEX.test(dateKey)) {
      throw new Error('Tanggal snapshot backup harus berformat YYYY-MM-DD.');
    }

    const destContentRoot = path.resolve(opts?.targetContentRoot ?? CONTENT_ROOT);
    const destUploadRoot = path.resolve(opts?.targetUploadRoot ?? UPLOAD_ROOT);

    const structuredContentSnap = path.join(CONTENT_BACKUP_DIR, dateKey);
    const legacyContentSnap = path.join(BACKUP_ROOT, dateKey);
    const contentSnapDir = fs.existsSync(structuredContentSnap)
      ? structuredContentSnap
      : fs.existsSync(legacyContentSnap)
        ? legacyContentSnap
        : null;

    if (!contentSnapDir) {
      throw new Error(`Snapshot konten untuk tanggal ${dateKey} tidak ditemukan.`);
    }
    assertNotSymlink(contentSnapDir);

    const manifestPath = path.join(contentSnapDir, BACKUP_MANIFEST_FILENAME);
    const manifest = fs.existsSync(manifestPath) ? readVerifiedManifest(contentSnapDir) : null;
    if (fs.existsSync(manifestPath) && !manifest) {
      throw new Error(`Snapshot ${dateKey} berstatus tidak lengkap atau rusak.`);
    }

    // Tahap 1: Validasi seluruh JSON, struktur data, dan jalur di snapshot sebelum menyentuh data aktif
    const jsonPairs: Array<{ relPosix: string; raw: string }> = [];
    const collectJson = (dir: string, relPrefix = '') => {
      assertNotSymlink(dir);
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === BACKUP_MANIFEST_FILENAME) continue;
        if (isDangerousEntryName(entry.name) || entry.name.startsWith('.')) {
          throw new Error(`Nama entri tidak aman ditemukan di snapshot: ${entry.name}`);
        }
        const srcPath = assertConfinedPath(contentSnapDir, path.join(dir, entry.name));
        assertNotSymlink(srcPath);
        const relPath = relPrefix ? path.join(relPrefix, entry.name) : entry.name;
        const relPosix = normalizeRelPosix(relPath);
        if (entry.isDirectory()) {
          collectJson(srcPath, relPath);
        } else if (entry.isFile() && entry.name.endsWith('.json')) {
          const raw = fs.readFileSync(srcPath, 'utf8');
          const parsed = JSON.parse(raw) as unknown;
          validateSnapshotJsonStructure(relPosix, parsed);
          assertConfinedPath(destContentRoot, path.join(destContentRoot, relPath));
          jsonPairs.push({ relPosix, raw });
        }
      }
    };
    collectJson(contentSnapDir);

    if (jsonPairs.length === 0) {
      throw new Error(`Snapshot ${dateKey} tidak memiliki berkas data JSON yang dapat dipulihkan.`);
    }
    if (manifest && manifest.jsonFiles !== jsonPairs.length) {
      throw new Error(
        `Jumlah berkas JSON pada snapshot ${dateKey} (${jsonPairs.length}) tidak cocok dengan manifest (${manifest.jsonFiles}).`,
      );
    }

    // Validasi snapshot media sebelum menyentuh folder aktif apa pun
    const mediaSnapDir = path.join(MEDIA_BACKUP_DIR, dateKey);
    const wantMediaRestore = opts?.restoreMedia !== false && (manifest ? manifest.mediaIncluded : fs.existsSync(mediaSnapDir));
    const mediaEntries: Array<{ srcPath: string; relPath: string }> = [];

    if (wantMediaRestore) {
      if (manifest && manifest.mediaFiles > 0 && !fs.existsSync(mediaSnapDir)) {
        throw new Error(`Direktori cadangan media untuk tanggal ${dateKey} hilang atau tidak dapat dibaca.`);
      }
      if (fs.existsSync(mediaSnapDir)) {
        assertNotSymlink(mediaSnapDir);
        const collectMedia = (dir: string, relPrefix = '') => {
          assertNotSymlink(dir);
          for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (entry.name.startsWith('.') || isDangerousEntryName(entry.name)) {
              throw new Error(`Nama berkas media tidak aman di snapshot: ${entry.name}`);
            }
            const srcPath = assertConfinedPath(mediaSnapDir, path.join(dir, entry.name));
            assertNotSymlink(srcPath);
            const relPath = relPrefix ? path.join(relPrefix, entry.name) : entry.name;
            assertConfinedPath(destUploadRoot, path.join(destUploadRoot, relPath));
            if (entry.isDirectory()) {
              collectMedia(srcPath, relPath);
            } else if (entry.isFile()) {
              mediaEntries.push({ srcPath, relPath });
            }
          }
        };
        collectMedia(mediaSnapDir);

        if (manifest && manifest.mediaFiles !== mediaEntries.length) {
          throw new Error(
            `Jumlah berkas media pada snapshot ${dateKey} (${mediaEntries.length}) tidak cocok dengan manifest (${manifest.mediaFiles}).`,
          );
        }
      }
    }

    // Tahap 2: Siapkan seluruh hasil restore di direktori staging sementara
    const txId = `${dateKey}-${process.pid}-${Date.now()}`;
    const txRoot = path.join(BACKUP_ROOT, `.restore-tx-${txId}`);
    const stagingContentDir = path.join(txRoot, 'staging-content');
    const stagingMediaDir = path.join(txRoot, 'staging-media');
    const safetyContentDir = path.join(txRoot, 'safety-content');
    const safetyMediaDir = path.join(txRoot, 'safety-media');

    let mediaWillBeReplaced = false;
    let videosWillBeRestored = false;
    let removedStaleFiles = 0;

    try {
      ensureDir(stagingContentDir);
      for (const pair of jsonPairs) {
        const stagedFile = assertConfinedPath(stagingContentDir, path.join(stagingContentDir, pair.relPosix));
        atomicWriteString(stagedFile, pair.raw);
      }

      if (wantMediaRestore && (fs.existsSync(mediaSnapDir) || mediaEntries.length > 0)) {
        mediaWillBeReplaced = true;
        videosWillBeRestored = Boolean(
          manifest?.videosIncluded ??
            mediaEntries.some((m) => normalizeRelPosix(m.relPath).startsWith('videos/')),
        );
        ensureDir(stagingMediaDir);
        for (const m of mediaEntries) {
          const stagedMedia = assertConfinedPath(stagingMediaDir, path.join(stagingMediaDir, m.relPath));
          atomicCopyFile(m.srcPath, stagedMedia);
        }
      }

      // Tahap 3: Buat snapshot keselamatan dari kondisi aktif sebelum perubahan apa pun diterapkan
      ensureDir(destContentRoot);
      const liveJsonPaths = collectManagedJsonRelPaths(destContentRoot);
      ensureDir(safetyContentDir);
      for (const relPosix of liveJsonPaths) {
        const liveFile = assertConfinedPath(destContentRoot, path.join(destContentRoot, relPosix));
        const safeFile = assertConfinedPath(safetyContentDir, path.join(safetyContentDir, relPosix));
        atomicCopyFile(liveFile, safeFile);
      }

      if (mediaWillBeReplaced) {
        ensureDir(destUploadRoot);
        ensureDir(safetyMediaDir);
        copyMediaSnapshot(
          destUploadRoot,
          safetyMediaDir,
          { files: 0, bytes: 0 },
          videosWillBeRestored ? undefined : { excludeTopDirs: new Set(['videos']) },
        );
      }

      // Tahap 4: Terapkan perubahan secara terkontrol + rollback penuh jika gagal di tengah proses
      const snapshotSet = new Set(jsonPairs.map((p) => p.relPosix));

      try {
        opts?.beforeCommitRestore?.();

        for (const pair of jsonPairs) {
          const destFile = assertConfinedPath(destContentRoot, path.join(destContentRoot, pair.relPosix));
          const stagedFile = assertConfinedPath(stagingContentDir, path.join(stagingContentDir, pair.relPosix));
          atomicCopyFile(stagedFile, destFile);
        }

        // Bersihkan file JSON terkelola yang tidak ada di snapshot (kecuali file runtime seperti drafts.json)
        for (const relPosix of liveJsonPaths) {
          if (!snapshotSet.has(relPosix) && !RUNTIME_PRESERVED_REL_PATHS.has(relPosix)) {
            const staleFile = assertConfinedPath(destContentRoot, path.join(destContentRoot, relPosix));
            if (fs.existsSync(staleFile)) {
              fs.unlinkSync(staleFile);
              removedStaleFiles++;
            }
          }
        }

        opts?.afterContentCommit?.();

        if (mediaWillBeReplaced) {
          ensureDir(destUploadRoot);
          // Hapus media aktif lama (kecualikan folder videos bila tidak termasuk dalam snapshot cadangan)
          for (const entry of fs.readdirSync(destUploadRoot, { withFileTypes: true })) {
            if (entry.name.startsWith('.')) continue;
            if (!videosWillBeRestored && entry.name === 'videos') continue;
            fs.rmSync(path.join(destUploadRoot, entry.name), { recursive: true, force: true });
          }
          for (const m of mediaEntries) {
            const stagedMedia = assertConfinedPath(stagingMediaDir, path.join(stagingMediaDir, m.relPath));
            const destMedia = assertConfinedPath(destUploadRoot, path.join(destUploadRoot, m.relPath));
            atomicCopyFile(stagedMedia, destMedia);
          }
          opts?.afterMediaCommit?.();
        }
      } catch (commitErr) {
        // Rollback penuh ke snapshot keselamatan
        try {
          const postFailPaths = collectManagedJsonRelPaths(destContentRoot);
          const safetySet = new Set(liveJsonPaths);
          for (const relPosix of postFailPaths) {
            if (!safetySet.has(relPosix) && !RUNTIME_PRESERVED_REL_PATHS.has(relPosix)) {
              const target = assertConfinedPath(destContentRoot, path.join(destContentRoot, relPosix));
              if (fs.existsSync(target)) fs.unlinkSync(target);
            }
          }
          for (const relPosix of liveJsonPaths) {
            const safeFile = assertConfinedPath(safetyContentDir, path.join(safetyContentDir, relPosix));
            const destFile = assertConfinedPath(destContentRoot, path.join(destContentRoot, relPosix));
            if (fs.existsSync(safeFile)) {
              atomicCopyFile(safeFile, destFile);
            }
          }
          if (mediaWillBeReplaced && fs.existsSync(safetyMediaDir)) {
            ensureDir(destUploadRoot);
            for (const entry of fs.readdirSync(destUploadRoot, { withFileTypes: true })) {
              if (entry.name.startsWith('.')) continue;
              if (!videosWillBeRestored && entry.name === 'videos') continue;
              fs.rmSync(path.join(destUploadRoot, entry.name), { recursive: true, force: true });
            }
            copyMediaSnapshot(
              safetyMediaDir,
              destUploadRoot,
              { files: 0, bytes: 0 },
              videosWillBeRestored ? undefined : { excludeTopDirs: new Set(['videos']) },
            );
          }
        } catch (rollbackErr) {
          console.error('Kegagalan saat melakukan rollback pemulihan:', rollbackErr);
        }
        throw commitErr;
      }

      console.info(
        `[backup-restore] Snapshot ${dateKey} dipulihkan (${jsonPairs.length} JSON, ${mediaEntries.length} media, ${removedStaleFiles} file usang dibersihkan).`,
      );

      return {
        dateKey,
        restoredJsonFiles: jsonPairs.length,
        restoredMediaFiles: mediaEntries.length,
        removedStaleFiles,
        mediaRestored: mediaWillBeReplaced,
        videosRestored: videosWillBeRestored,
      };
    } finally {
      try {
        if (fs.existsSync(txRoot)) {
          fs.rmSync(txRoot, { recursive: true, force: true });
        }
      } catch {
        // ignore cleanup error
      }
    }
  }

  function getStudentsMetaPath(): string {
    return path.join(CONTENT_ROOT, 'students', 'meta.json');
  }

  function getStudentsUpdatedAt(): string {
    const metaPath = getStudentsMetaPath();
    if (fs.existsSync(metaPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as { updatedAt?: string };
        if (parsed?.updatedAt) return parsed.updatedAt;
      } catch {
        // fallback ke mtime file students.json
      }
    }
    const stuFile = path.join(CONTENT_ROOT, 'students', 'students.json');
    if (fs.existsSync(stuFile)) {
      return fs.statSync(stuFile).mtime.toISOString();
    }
    return new Date(0).toISOString();
  }

  function touchStudentsUpdatedAt(): string {
    const updatedAt = new Date().toISOString();
    atomicWriteString(getStudentsMetaPath(), JSON.stringify({ updatedAt }, null, 2));
    return updatedAt;
  }

  function getStudents(): StudentRecord[] {
    const rawList = readJsonOrInit<Array<StudentRecord & { consentApproved?: boolean }>>(
      path.join(CONTENT_ROOT, 'students', 'students.json'),
      getDefaultStudents(),
    );
    return rawList.map((row, idx) => ({
      number: row.number || idx + 1,
      id: row.id || `student-${String(idx + 1).padStart(2, '0')}`,
      name: String(row.name ?? ''),
      roleLabel: String(row.roleLabel ?? ''),
      bio: String(row.bio ?? ''),
      photoUrl: String(row.photoUrl ?? ''),
      photoAlt: String(row.photoAlt ?? ''),
      instagramHandle: String(row.instagramHandle ?? ''),
      hidePhoto: Boolean(row.hidePhoto ?? false),
      published: Boolean(row.published),
    }));
  }

  return {
    init(): void {
      ensureDir(CONTENT_ROOT);
      ensureDir(UPLOAD_ROOT);
      this.getSettings();
      this.getArticles();
      this.getEvents();
      this.getStudents();
      this.getStructure();
      this.getGallery();
      this.getGuestbook();
      this.getMedia();
      ensureDailyBackup();
    },

    getContentRoot(): string {
      ensureDir(CONTENT_ROOT);
      return CONTENT_ROOT;
    },

    getUploadRoot(): string {
      ensureDir(UPLOAD_ROOT);
      return UPLOAD_ROOT;
    },

    getBackupRoot(): string {
      ensureDir(BACKUP_ROOT);
      return BACKUP_ROOT;
    },

    createBackupSnapshot,
    getBackupStatus,
    restoreBackupSnapshot,

    getSettings(): SiteSettings {
      return readJsonOrInit(path.join(CONTENT_ROOT, 'site', 'settings.json'), getDefaultSettings());
    },

    saveSettings(settings: SiteSettings): SiteSettings {
      writeJson(path.join(CONTENT_ROOT, 'site', 'settings.json'), settings);
      return settings;
    },

    getArticles(): ArticleRecord[] {
      return readJsonOrInit<ArticleRecord[]>(
        path.join(CONTENT_ROOT, 'articles', 'index.json'),
        getDefaultArticles(),
      );
    },

    saveArticles(articles: ArticleRecord[]): ArticleRecord[] {
      writeJson(path.join(CONTENT_ROOT, 'articles', 'index.json'), articles);
      return articles;
    },

    getEvents(): EventRecord[] {
      return readJsonOrInit<EventRecord[]>(path.join(CONTENT_ROOT, 'events', 'index.json'), []);
    },

    saveEvents(events: EventRecord[]): EventRecord[] {
      writeJson(path.join(CONTENT_ROOT, 'events', 'index.json'), events);
      return events;
    },

    getStudents,
    getStudentsUpdatedAt,

    saveStudents(students: StudentRecord[], expectedUpdatedAt?: string): StudentRecord[] {
      if (expectedUpdatedAt) {
        const currentUpdatedAt = getStudentsUpdatedAt();
        if (currentUpdatedAt !== expectedUpdatedAt) {
          throw new ConflictError(
            'Data siswa baru saja diperbarui oleh sesi lain. Muat ulang data terbaru sebelum menyimpan.',
            currentUpdatedAt,
            getStudents(),
          );
        }
      }
      writeJson(path.join(CONTENT_ROOT, 'students', 'students.json'), students);
      touchStudentsUpdatedAt();
      return students;
    },

    patchStudent(
      studentId: string,
      updater: (current: StudentRecord) => StudentRecord,
      expectedUpdatedAt?: string,
    ): { student: StudentRecord; students: StudentRecord[]; updatedAt: string } {
      if (expectedUpdatedAt) {
        const currentUpdatedAt = getStudentsUpdatedAt();
        if (currentUpdatedAt !== expectedUpdatedAt) {
          throw new ConflictError(
            'Data siswa baru saja berubah di sesi lain. Muat ulang agar perubahan sebelumnya tidak tertimpa.',
            currentUpdatedAt,
            getStudents(),
          );
        }
      }
      const list = getStudents();
      const idx = list.findIndex((s) => s.id === studentId);
      if (idx === -1) {
        throw new Error(`Data siswa ${studentId} tidak ditemukan.`);
      }
      const updated = updater(list[idx]);
      list[idx] = updated;
      writeJson(path.join(CONTENT_ROOT, 'students', 'students.json'), list);
      const updatedAt = touchStudentsUpdatedAt();
      return { student: updated, students: list, updatedAt };
    },

    getStructure(): ClassOfficerRecord[] {
      const rawList = readJsonOrInit<ClassOfficerRecord[]>(
        path.join(CONTENT_ROOT, 'structure', 'structure.json'),
        getDefaultStructure(),
      );
      return rawList.map((row, idx) => ({
        ...row,
        order: typeof row.order === 'number' ? row.order : idx + 1,
        parentId: row.parentId ? String(row.parentId) : '',
        studentId: row.studentId ? String(row.studentId) : '',
      }));
    },

    saveStructure(structure: ClassOfficerRecord[]): ClassOfficerRecord[] {
      writeJson(path.join(CONTENT_ROOT, 'structure', 'structure.json'), structure);
      return structure;
    },

    getGallery(): GalleryItemRecord[] {
      const rawList = readJsonOrInit<Array<GalleryItemRecord & { consentApproved?: boolean }>>(
        path.join(CONTENT_ROOT, 'gallery', 'index.json'),
        getDefaultGallery(),
      );
      return rawList.map(({ consentApproved: _legacy, ...rest }) => rest);
    },

    saveGallery(gallery: GalleryItemRecord[]): GalleryItemRecord[] {
      writeJson(path.join(CONTENT_ROOT, 'gallery', 'index.json'), gallery);
      return gallery;
    },

    getGuestbook(): GuestbookMessage[] {
      return readJsonOrInit<GuestbookMessage[]>(
        path.join(CONTENT_ROOT, 'guestbook', 'messages.json'),
        [],
      );
    },

    saveGuestbook(messages: GuestbookMessage[]): GuestbookMessage[] {
      writeJson(path.join(CONTENT_ROOT, 'guestbook', 'messages.json'), messages);
      return messages;
    },

    getMedia(): MediaAsset[] {
      return readJsonOrInit<MediaAsset[]>(path.join(CONTENT_ROOT, 'media', 'index.json'), []);
    },

    saveMedia(media: MediaAsset[]): MediaAsset[] {
      writeJson(path.join(CONTENT_ROOT, 'media', 'index.json'), media);
      return media;
    },

    getDrafts(): Record<string, ArticleDraftEntry> {
      return readJsonOrInit<Record<string, ArticleDraftEntry>>(
        path.join(CONTENT_ROOT, 'articles', 'drafts.json'),
        {},
      );
    },

    saveDrafts(drafts: Record<string, ArticleDraftEntry>): void {
      atomicWriteString(
        path.join(CONTENT_ROOT, 'articles', 'drafts.json'),
        JSON.stringify(drafts, null, 2),
      );
    },

    cleanupOrphanUploads(opts?: {
      dryRun?: boolean;
      graceMs?: number;
      targetUrls?: string[];
    }): {
      scannedFiles: number;
      referencedCount: number;
      deletedFiles: string[];
      deletedMediaIds: string[];
      orphanFiles: string[];
      skippedRecentFiles: string[];
    } {
      ensureDir(UPLOAD_ROOT);
      const dryRun = Boolean(opts?.dryRun);
      const graceMs =
        typeof opts?.graceMs === 'number' && Number.isFinite(opts.graceMs) && opts.graceMs >= 0
          ? opts.graceMs
          : 0;
      const nowMs = Date.now();

      const referenced = new Set<string>();
      const addUrlRef = (raw: unknown) => {
        const fn = extractUploadFilename(raw);
        if (fn) referenced.add(fn);
      };

      const scanArticleLike = (art: Partial<ArticleRecord> | null | undefined) => {
        if (!art || typeof art !== 'object') return;
        addUrlRef(art.featuredImage);
        addUrlRef(art.seo?.ogImage);
        for (const blk of art.blocks ?? []) {
          if (blk && typeof blk === 'object') addUrlRef(blk.imageUrl);
        }
        for (const blk of art.legacyBlocksBackup ?? []) {
          if (blk && typeof blk === 'object') addUrlRef(blk.imageUrl);
        }
        const doc = art.body;
        if (doc && typeof doc === 'object' && Array.isArray(doc.content)) {
          const walkNodes = (nodes: unknown[]) => {
            for (const rawNode of nodes) {
              if (!rawNode || typeof rawNode !== 'object') continue;
              const node = rawNode as {
                type?: unknown;
                attrs?: Record<string, unknown>;
                marks?: Array<{ type?: unknown; attrs?: Record<string, unknown> }>;
                content?: unknown[];
              };
              if (node.type === 'image') {
                addUrlRef(node.attrs?.src);
              } else if (node.type === 'fileAttachment') {
                addUrlRef(node.attrs?.url);
              } else if (node.type === 'photoGallery' && Array.isArray(node.attrs?.images)) {
                for (const img of node.attrs.images as Array<{ src?: unknown }>) {
                  addUrlRef(img?.src);
                }
              }
              if (Array.isArray(node.marks)) {
                for (const mark of node.marks) {
                  if (mark?.type === 'link') addUrlRef(mark.attrs?.href);
                }
              }
              if (Array.isArray(node.content)) walkNodes(node.content);
            }
          };
          walkNodes(doc.content);
        }
      };

      for (const art of this.getArticles()) {
        scanArticleLike(art);
      }
      const drafts = this.getDrafts();
      for (const entry of Object.values(drafts)) {
        scanArticleLike(entry?.article);
      }
      for (const ev of this.getEvents()) {
        addUrlRef(ev.featuredImage);
        addUrlRef(ev.reportUrl);
      }
      for (const g of this.getGallery()) {
        addUrlRef(g.imageUrl);
        addUrlRef(g.thumbUrl);
        addUrlRef(g.largeUrl);
        addUrlRef(g.videoUrl);
        addUrlRef(g.posterUrl);
      }
      for (const st of this.getStudents()) {
        addUrlRef(st.photoUrl);
      }
      for (const off of this.getStructure()) {
        addUrlRef(off.photoUrl);
      }
      const settings = this.getSettings();
      for (const slide of settings.heroSlides ?? []) {
        addUrlRef(slide?.imageUrl);
      }
      if (settings.pageBanners) {
        for (const bannerUrl of Object.values(settings.pageBanners)) {
          addUrlRef(bannerUrl);
        }
      }
      addUrlRef(settings.instagramShowcase?.screenshotUrl);
      addUrlRef(settings.tiktokShowcase?.screenshotUrl);

      // Preserve sibling variants (-640w.webp, -1280w.webp, original) for any referenced MediaAsset or basename.
      const media = this.getMedia();
      const retained = new Set<string>(referenced);
      const referencedBases = new Set<string>();
      for (const fn of referenced) {
        referencedBases.add(stripUploadVariantSuffix(fn));
      }

      for (const asset of media) {
        const assetFiles = [
          extractUploadFilename(asset.url),
          extractUploadFilename(asset.thumbUrl),
          extractUploadFilename(asset.largeUrl),
        ].filter((fn): fn is string => Boolean(fn));
        if (assetFiles.some((fn) => referenced.has(fn))) {
          for (const fn of assetFiles) {
            retained.add(fn);
          }
        }
      }

      const targetSet = new Set<string>();
      const targetBases = new Set<string>();
      if (Array.isArray(opts?.targetUrls) && opts.targetUrls.length > 0) {
        for (const rawUrl of opts.targetUrls) {
          const fn = extractUploadFilename(rawUrl);
          if (!fn) continue;
          const base = stripUploadVariantSuffix(fn);
          targetSet.add(fn);
          targetBases.add(base);
          for (const asset of media) {
            const assetFiles = [
              extractUploadFilename(asset.url),
              extractUploadFilename(asset.thumbUrl),
              extractUploadFilename(asset.largeUrl),
            ].filter((f): f is string => Boolean(f));
            if (assetFiles.includes(fn)) {
              for (const af of assetFiles) {
                targetSet.add(af);
                targetBases.add(stripUploadVariantSuffix(af));
              }
            }
          }
        }
      }

      const diskUploadFiles: Array<{ relKey: string; fullPath: string; mtimeMs: number }> = [];
      const scanDir = (dirPath: string, relPrefix = '') => {
        if (!fs.existsSync(dirPath)) return;
        for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
          if (entry.name.startsWith('.') || isDangerousEntryName(entry.name)) continue;
          const fullPath = assertConfinedPath(UPLOAD_ROOT, path.join(dirPath, entry.name));
          const lstat = fs.lstatSync(fullPath);
          if (lstat.isSymbolicLink()) continue;
          const relKey = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
          if (lstat.isDirectory()) {
            if (!relPrefix && entry.name === 'videos') {
              scanDir(fullPath, 'videos');
            }
          } else if (lstat.isFile()) {
            diskUploadFiles.push({ relKey, fullPath, mtimeMs: lstat.mtimeMs });
          }
        }
      };
      scanDir(UPLOAD_ROOT);

      const orphanFiles: string[] = [];
      const deletedFiles: string[] = [];
      const skippedRecentFiles: string[] = [];
      const scannedFiles = diskUploadFiles.length;

      for (const fileItem of diskUploadFiles) {
        if (retained.has(fileItem.relKey)) continue;
        const base = stripUploadVariantSuffix(fileItem.relKey);
        if (
          (fileItem.relKey.endsWith('-640w.webp') || fileItem.relKey.endsWith('-1280w.webp')) &&
          referencedBases.has(base)
        ) {
          continue;
        }
        if (targetSet.size > 0 && !targetSet.has(fileItem.relKey) && !targetBases.has(base)) {
          continue;
        }

        const ageMs = nowMs - fileItem.mtimeMs;
        if (graceMs > 0 && ageMs < graceMs) {
          skippedRecentFiles.push(fileItem.relKey);
          continue;
        }

        orphanFiles.push(fileItem.relKey);
        if (!dryRun) {
          fs.unlinkSync(fileItem.fullPath);
          deletedFiles.push(fileItem.relKey);
        }
      }

      const deletedFileSet = new Set(deletedFiles);
      const deletedMediaIds: string[] = [];
      if (!dryRun && media.length > 0) {
        const nextMedia: MediaAsset[] = [];
        let changed = false;
        for (const asset of media) {
          const assetFiles = [
            extractUploadFilename(asset.url),
            extractUploadFilename(asset.thumbUrl),
            extractUploadFilename(asset.largeUrl),
          ].filter((fn): fn is string => Boolean(fn));
          const anyRetained = assetFiles.some((fn) => retained.has(fn));
          const anyDeleted = assetFiles.some((fn) => deletedFileSet.has(fn));
          const anyStillExists = assetFiles.some((fn) =>
            fs.existsSync(path.join(UPLOAD_ROOT, fn)),
          );
          if (!anyRetained && (anyDeleted || !anyStillExists)) {
            deletedMediaIds.push(asset.id);
            changed = true;
          } else {
            nextMedia.push(asset);
          }
        }
        if (changed) {
          this.saveMedia(nextMedia);
        }
      }

      return {
        scannedFiles,
        referencedCount: retained.size,
        deletedFiles,
        deletedMediaIds,
        orphanFiles,
        skippedRecentFiles,
      };
    },
  };
}

export function extractUploadFilename(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  let pathname = trimmed;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      pathname = new URL(trimmed).pathname;
    } catch {
      return null;
    }
  }
  pathname = pathname.split('?')[0].split('#')[0];
  if (!pathname.startsWith('/uploads/')) return null;
  const rel = pathname.slice('/uploads/'.length);
  if (!rel || rel.includes('\\') || rel.includes('..') || rel.startsWith('.')) {
    return null;
  }
  if (rel.startsWith('videos/')) {
    const file = rel.slice('videos/'.length);
    if (!file || file.includes('/') || file.startsWith('.')) return null;
    return rel;
  }
  if (rel.includes('/')) {
    return null;
  }
  return rel;
}

function stripUploadVariantSuffix(filename: string): string {
  return filename.replace(/(?:-640w|-1280w)?\.[^.]+$/, '');
}

export const contentStore = createContentStore();

