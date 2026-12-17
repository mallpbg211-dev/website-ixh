import type { StudentRecord } from './types';

export const MAX_BULK_STUDENT_FILES = 32;
export const MAX_BULK_RAW_FILE_BYTES = 15 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_RE = /^image\/(jpeg|jpg|png|webp|gif)$/i;
const ALLOWED_IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif)$/i;

export interface RejectedBulkFile {
  filename: string;
  reason: string;
}

export interface PartitionBulkFilesResult {
  accepted: File[];
  rejected: RejectedBulkFile[];
}

export function isSupportedStudentPhotoFile(file: Pick<File, 'name' | 'type'>): boolean {
  const mime = (file.type ?? '').trim().toLowerCase();
  if (mime === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    return false;
  }
  if (mime) {
    return ALLOWED_IMAGE_MIME_RE.test(mime);
  }
  return ALLOWED_IMAGE_EXT_RE.test(file.name);
}

/**
 * Memvalidasi semua berkas yang dipilih untuk unggah massal siswa tanpa memotong
 * atau membuang berkas berlebih secara diam-diam.
 */
export function partitionBulkStudentFiles(
  filesList: Array<Pick<File, 'name' | 'type' | 'size'>>,
  maxFiles = MAX_BULK_STUDENT_FILES,
  maxRawBytes = MAX_BULK_RAW_FILE_BYTES,
): { accepted: Array<Pick<File, 'name' | 'type' | 'size'>>; rejected: RejectedBulkFile[] } {
  const accepted: Array<Pick<File, 'name' | 'type' | 'size'>> = [];
  const rejected: RejectedBulkFile[] = [];

  for (const file of filesList) {
    if (!isSupportedStudentPhotoFile(file)) {
      rejected.push({
        filename: file.name,
        reason: 'Format tidak didukung (gunakan JPG, PNG, WebP, atau GIF).',
      });
      continue;
    }
    if (file.size <= 0) {
      rejected.push({
        filename: file.name,
        reason: 'Berkas kosong (0 byte).',
      });
      continue;
    }
    if (file.size > maxRawBytes) {
      rejected.push({
        filename: file.name,
        reason: `Ukuran berkas melebihi batas ${(maxRawBytes / (1024 * 1024)).toFixed(0)} MB.`,
      });
      continue;
    }
    if (accepted.length >= maxFiles) {
      rejected.push({
        filename: file.name,
        reason: `Melebihi batas ${maxFiles} foto dalam satu antrean unggah.`,
      });
      continue;
    }
    accepted.push(file);
  }

  return { accepted, rejected };
}

function normalizeWords(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

/**
 * Memecah daftar nama yang ditempel dari Excel/Sheets/WhatsApp menjadi maksimal 32 nama bersih.
 * Menghapus penomoran awal seperti "1. ", "01) ", "#1 - ", dll.
 */
export function parsePastedStudentNames(rawText: string): string[] {
  return rawText
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(/^(?:#\s*)?0*\d{1,2}\s*[.):\-–—]\s*/u, '')
        .replace(/^\d{1,2}\s+(?=[A-Za-zÀ-ÿ])/u, '')
        .trim(),
    )
    .filter((name) => name.length > 0)
    .slice(0, 32);
}

/**
 * Mencocokkan nama berkas foto ke indeks siswa (0..31) secara cerdas:
 * 1) Nomor absen eksplisit di awal nama berkas atau setelah kata kunci absen/siswa/no (1..32).
 * 2) Kemiripan token nama siswa dengan nama berkas.
 */
export function matchFilenameToStudentIndex(
  filename: string,
  students: Pick<StudentRecord, 'number' | 'name'>[],
): number | null {
  const stem = filename.replace(/\.[^.]+$/, '').trim();
  if (!stem) return null;

  // 1) Nomor absen di awal nama file (mis. "01.jpg", "5_ahmad.png", "12 - Siti.webp")
  const leadingMatch = /^0*([1-9]|[12][0-9]|3[0-2])(?:[^0-9]|$)/.exec(stem);
  if (leadingMatch) {
    const num = Number(leadingMatch[1]);
    const idx = students.findIndex((s) => s.number === num);
    if (idx !== -1) return idx;
  }

  // 2) Pola eksplisit absen/siswa/no diikuti angka 1..32 (hindari tahun 2025/2026)
  const keywordMatch = /(?:absen|siswa|no|nomor)[\s._#-]*0*([1-9]|[12][0-9]|3[0-2])(?:[^0-9]|$)/i.exec(
    stem,
  );
  if (keywordMatch) {
    const num = Number(keywordMatch[1]);
    const idx = students.findIndex((s) => s.number === num);
    if (idx !== -1) return idx;
  }

  // 3) Cek kemiripan nama siswa
  const fileWords = normalizeWords(stem);
  if (fileWords.length === 0) return null;
  const fileJoined = fileWords.join(' ');

  let bestIdx: number | null = null;
  let bestScore = 0;

  for (let idx = 0; idx < students.length; idx++) {
    const rawName = students[idx].name.trim();
    if (!rawName) continue;
    const nameWords = normalizeWords(rawName);
    if (nameWords.length === 0) continue;

    const fullJoined = nameWords.join(' ');
    if (fileJoined === fullJoined) {
      return idx;
    }

    const matchedWords = nameWords.filter((w) => w.length >= 3 && fileWords.includes(w));
    if (matchedWords.length === 0) continue;

    const qualifies =
      matchedWords.length >= 2 ||
      (nameWords.length === 1 && matchedWords[0].length >= 4) ||
      (matchedWords.length === 1 && matchedWords[0].length >= 5 && fileWords.length <= 2);

    if (qualifies && matchedWords.length > bestScore) {
      bestScore = matchedWords.length;
      bestIdx = idx;
    }
  }

  return bestIdx;
}

export interface BulkPhotoAssignment {
  file: File;
  targetIndex: number | null;
  matchReason: 'number' | 'name' | 'empty-slot' | 'unassigned' | 'manual';
}

/**
 * Memetakan banyak berkas sekaligus ke slot siswa 1..32 tanpa pernah mengarahkan
 * lebih dari satu berkas ke siswa yang sama.
 */
export function assignBulkFilesToStudents(
  files: File[],
  students: Pick<StudentRecord, 'number' | 'name' | 'photoUrl'>[],
  autoFillEmptySlots = true,
): BulkPhotoAssignment[] {
  const taken = new Set<number>();
  const results: BulkPhotoAssignment[] = files.map((file) => ({
    file,
    targetIndex: null,
    matchReason: 'unassigned',
  }));

  // Tahap 1: cocokkan nomor / nama secara presisi (unik per siswa)
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const stem = file.name.replace(/\.[^.]+$/, '').trim();
    const isNumberMatch =
      /^0*([1-9]|[12][0-9]|3[0-2])(?:[^0-9]|$)/.test(stem) ||
      /(?:absen|siswa|no|nomor)[\s._#-]*0*([1-9]|[12][0-9]|3[0-2])(?:[^0-9]|$)/i.test(stem);

    const matchedIdx = matchFilenameToStudentIndex(file.name, students);
    if (matchedIdx !== null && !taken.has(matchedIdx)) {
      taken.add(matchedIdx);
      results[i] = {
        file,
        targetIndex: matchedIdx,
        matchReason: isNumberMatch ? 'number' : 'name',
      };
    }
  }

  // Tahap 2: isi otomatis ke siswa yang belum punya foto sesuai urutan absen
  if (autoFillEmptySlots) {
    const emptyIndices = students
      .map((s, idx) => ({ s, idx }))
      .filter(({ s, idx }) => !(s.photoUrl ?? '').trim() && !taken.has(idx))
      .map(({ idx }) => idx);

    let cursor = 0;
    for (let i = 0; i < results.length; i++) {
      if (results[i].targetIndex === null && cursor < emptyIndices.length) {
        const idx = emptyIndices[cursor++];
        taken.add(idx);
        results[i] = {
          file: results[i].file,
          targetIndex: idx,
          matchReason: 'empty-slot',
        };
      }
    }
  }

  return results;
}

export function reassignQueueItemTarget<
  T extends {
    id: string;
    file: Pick<File, 'name'>;
    targetIndex: number | null;
    matchReason: 'number' | 'name' | 'empty-slot' | 'unassigned' | 'manual';
  },
>(
  items: T[],
  itemId: string,
  nextTarget: number | null,
  students: Pick<StudentRecord, 'number' | 'name'>[],
): { ok: true; items: T[] } | { ok: false; error: string } {
  if (nextTarget !== null) {
    const conflict = items.find((row) => row.id !== itemId && row.targetIndex === nextTarget);
    if (conflict) {
      const stu = students[nextTarget];
      const stuLabel = stu
        ? `#${String(stu.number).padStart(2, '0')} ${stu.name.trim() || '(Belum dinamai)'}`
        : `Siswa #${nextTarget + 1}`;
      return {
        ok: false,
        error: `Target ${stuLabel} sudah dipakai oleh berkas "${conflict.file.name}" dalam antrean ini. Lepas atau ganti target berkas tersebut lebih dahulu.`,
      };
    }
  }

  return {
    ok: true,
    items: items.map((row) =>
      row.id === itemId
        ? {
            ...row,
            targetIndex: nextTarget,
            matchReason: nextTarget === null ? 'unassigned' : 'manual',
          }
        : row,
    ),
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Mengecilkan dimensi & ukuran foto profil siswa di browser (maks 720px, WebP/JPEG)
 * agar unggahan 32 siswa berjalan sangat cepat tanpa memberatkan jaringan maupun penyimpanan.
 */
export async function optimizeStudentPhotoToDataUrl(
  file: File,
  maxDimension = 720,
): Promise<{ dataUrl: string; filename: string }> {
  const safeOriginal = await readFileAsDataUrl(file);
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return { dataUrl: safeOriginal, filename: file.name };
  }
  if (file.size <= 160 * 1024 && (file.type === 'image/webp' || file.type === 'image/jpeg')) {
    return { dataUrl: safeOriginal, filename: file.name };
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat gambar untuk optimasi.'));
      el.src = safeOriginal;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      return { dataUrl: safeOriginal, filename: file.name };
    }

    const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { dataUrl: safeOriginal, filename: file.name };
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const webpUrl = canvas.toDataURL('image/webp', 0.84);
    const useWebp = webpUrl.startsWith('data:image/webp');
    const outUrl = useWebp ? webpUrl : canvas.toDataURL('image/jpeg', 0.85);
    const stem = file.name.replace(/\.[^.]+$/, '') || 'siswa-ixh';
    const nextFilename = `${stem}.${useWebp ? 'webp' : 'jpg'}`;

    if (outUrl.length < safeOriginal.length || scale < 1) {
      return { dataUrl: outUrl, filename: nextFilename };
    }
    return { dataUrl: safeOriginal, filename: file.name };
  } catch {
    return { dataUrl: safeOriginal, filename: file.name };
  }
}

export type StudentFilterMode = 'all' | 'missing-photo' | 'has-photo' | 'hidden';
export type StudentRangeMode = '1-16' | '17-32' | 'all';

export function filterStudentsForDirectory(
  students: StudentRecord[],
  options: {
    searchQuery: string;
    filter: StudentFilterMode;
    range: StudentRangeMode;
  },
): Array<{ stu: StudentRecord; idx: number }> {
  const q = options.searchQuery.trim().toLowerCase();
  const isUnfiltered = !q && options.filter === 'all';

  return students
    .map((stu, idx) => ({ stu, idx }))
    .filter(({ stu }) => {
      const hasPhoto = Boolean((stu.photoUrl ?? '').trim());
      if (options.filter === 'missing-photo' && hasPhoto) return false;
      if (options.filter === 'has-photo' && !hasPhoto) return false;
      if (options.filter === 'hidden' && !(stu.hidePhoto || !stu.published)) return false;

      if (q) {
        const numStr = `#${String(stu.number).padStart(2, '0')} ${stu.number}`;
        const matches =
          stu.name.toLowerCase().includes(q) ||
          (stu.roleLabel ?? '').toLowerCase().includes(q) ||
          (stu.instagramHandle ?? '').toLowerCase().includes(q) ||
          numStr.includes(q);
        if (!matches) return false;
      }

      if (isUnfiltered) {
        if (options.range === '1-16') return stu.number >= 1 && stu.number <= 16;
        if (options.range === '17-32') return stu.number >= 17 && stu.number <= 32;
      }
      return true;
    });
}

