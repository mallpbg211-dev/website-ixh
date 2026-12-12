import fs from 'node:fs';
import path from 'node:path';
import type {
  ArticleRecord,
  ClassOfficerRecord,
  EventRecord,
  GalleryItemRecord,
  GuestbookMessage,
  MediaAsset,
  SiteSettings,
  StudentRecord,
} from '../src/lib/types';

const CONTENT_ROOT = path.resolve(process.cwd(), 'content');
const UPLOAD_ROOT = path.resolve(process.cwd(), 'public', 'uploads');

const HERO_CEREMONY_IMAGE =
  '/assets/aistudio/AABkmLe6JqpR6Jzc8elL4IbUs1udG1orE-KMjkbobPULcltkO7su-ntPakjaKff_tDxRJRXjzCJ0ChV5TeyaROkp5yI48eluRxzPUPW9rgI5japKawemUj_yv_zFVp45i7h4KEtx_1KZs0_736c3524.jpg';

const BACKUP_ROOT = path.join(CONTENT_ROOT, '.backup');
const MAX_DAILY_BACKUPS = 14;

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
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

function getTodayDateKey(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function copyContentSnapshot(srcDir: string, destDir: string): void {
  if (!fs.existsSync(srcDir)) return;
  ensureDir(destDir);
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.name === '.backup') continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyContentSnapshot(srcPath, destPath);
    } else if (entry.isFile() && entry.name.endsWith('.json')) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function ensureDailyBackup(): void {
  try {
    ensureDir(BACKUP_ROOT);
    const todayDir = path.join(BACKUP_ROOT, getTodayDateKey());
    if (!fs.existsSync(todayDir)) {
      copyContentSnapshot(CONTENT_ROOT, todayDir);
    }
    const existing = fs
      .readdirSync(BACKUP_ROOT, { withFileTypes: true })
      .filter((e) => e.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(e.name))
      .map((e) => e.name)
      .sort();

    if (existing.length > MAX_DAILY_BACKUPS) {
      const toRemove = existing.slice(0, existing.length - MAX_DAILY_BACKUPS);
      for (const folder of toRemove) {
        fs.rmSync(path.join(BACKUP_ROOT, folder), { recursive: true, force: true });
      }
    }
  } catch (err) {
    console.warn('Gagal membuat backup harian konten:', err);
  }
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

function writeJson(filePath: string, data: unknown): void {
  atomicWriteString(filePath, JSON.stringify(data, null, 2));
  ensureDailyBackup();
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
    instagramHandle: '@theclass.of_ixh',
    instagramUrl: 'https://www.instagram.com/theclass.of_ixh',
    tiktokHandle: '@theclass.of_ixh',
    tiktokUrl: 'https://www.tiktok.com/@theclass.of_ixh',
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

export function getDefaultArticles(): ArticleRecord[] {
  const origin = process.env.SITE_ORIGIN || 'https://ixh-hub.my.id';
  const slug = 'diskusi-kelompok-dan-penyusunan-target-belajar-ix-h';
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
      status: 'published',
      publishedAt: '2026-12-10T08:00:00.000Z',
      updatedAt: '2026-12-10T08:00:00.000Z',
      featured: true,
      featuredImage: '/assets/gallery/diskusi-kelompok-ixh.jpg',
      featuredImageAlt:
        'Siswa kelas IX-H SMPN 1 Bojongsari berdiskusi kelompok bersama di ruang kelas dengan buku catatan terbuka',
      featuredImageCaption:
        'Suasana diskusi kelompok siswa kelas IX-H saat menyusun gagasan utama dan kesepakatan belajar kelas.',
      featuredImageCredit: 'Dokumentasi Kelas IX-H',
      blocks: [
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
      ],
      seo: {
        seoTitle: 'Diskusi Kelompok dan Penyusunan Target Belajar Kelas IX-H | IX-H SPENSARI',
        metaDescription:
          'Laporan kegiatan diskusi kelompok 32 siswa kelas IX-H SMPN 1 Bojongsari dalam menyepakati target belajar semester ini dan budaya kelas.',
        canonicalUrl: `${origin.replace(/\/+$/, '')}/berita/${slug}`,
        ogTitle: 'Diskusi Kelompok dan Penyusunan Target Belajar Kelas IX-H',
        ogDescription:
          'Siswa kelas IX-H SMPN 1 Bojongsari berdiskusi kelompok menyepakati target belajar dan budaya kelas bersama.',
        ogImage: '/assets/gallery/diskusi-kelompok-ixh.jpg',
        noIndex: false,
      },
      revisions: [
        {
          timestamp: '2026-12-10T08:00:00.000Z',
          summary: 'Contoh artikel berita perdana diterbitkan',
          editor: 'Tim Redaksi IX-H',
        },
      ],
    },
  ];
}

export function getDefaultGallery(): GalleryItemRecord[] {
  return [
    {
      id: 'gal-diskusi-ixh-01',
      title: 'Diskusi Kelompok Kelas IX-H',
      category: 'Kegiatan Belajar',
      caption:
        'Suasana diskusi kelompok siswa kelas IX-H saat bertukar gagasan dan menyusun kesimpulan materi pelajaran di ruang kelas.',
      dateTaken: '2026-12-10',
      credit: 'Dokumentasi Kelas IX-H',
      imageUrl: '/assets/gallery/diskusi-kelompok-ixh.jpg',
      imageAlt:
        'Siswa kelas IX-H SMPN 1 Bojongsari berseragam putih biru berdiskusi kelompok di meja kelas',
      featured: true,
      published: true,
      createdAt: '2026-12-10T08:30:00.000Z',
    },
  ];
}

export const contentStore = {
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
  },

  getUploadRoot(): string {
    ensureDir(UPLOAD_ROOT);
    return UPLOAD_ROOT;
  },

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

  getStudents(): StudentRecord[] {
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
  },

  saveStudents(students: StudentRecord[]): StudentRecord[] {
    writeJson(path.join(CONTENT_ROOT, 'students', 'students.json'), students);
    return students;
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
};
