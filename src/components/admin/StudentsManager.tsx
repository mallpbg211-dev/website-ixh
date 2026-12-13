import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  ImagePlus,
  ListPlus,
  Loader2,
  RotateCcw,
  Save,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  assignBulkFilesToStudents,
  isSupportedStudentPhotoFile,
  MAX_BULK_RAW_FILE_BYTES,
  optimizeStudentPhotoToDataUrl,
  parsePastedStudentNames,
  partitionBulkStudentFiles,
  reassignQueueItemTarget,
  type RejectedBulkFile,
} from '../../lib/studentBulkUpload';
import type { MediaAsset, StudentRecord } from '../../lib/types';
import { PersonAvatar } from '../ui/PersonAvatar';

type StudentFilter = 'all' | 'missing-photo' | 'has-photo' | 'hidden';
type QueueItemStatus = 'pending' | 'uploading' | 'done' | 'error';

interface BulkQueueItem {
  id: string;
  file: File;
  previewUrl: string;
  targetIndex: number | null;
  matchReason: 'number' | 'name' | 'empty-slot' | 'unassigned' | 'manual';
  status: QueueItemStatus;
  errorMessage?: string;
}

interface StudentsManagerProps {
  studentRows: StudentRecord[];
  onChangeStudents: (next: StudentRecord[]) => void;
  onSaveStudents: (rowsToSave: StudentRecord[], quietMessage?: string) => Promise<void>;
  onPatchStudent: (
    studentId: string,
    patch: Partial<StudentRecord>,
    quietMessage?: string,
  ) => Promise<void>;
  onUploadMediaFast: (
    file: File,
    altText: string,
    credit: string,
    overrideDataUrl?: string,
    overrideFilename?: string,
  ) => Promise<MediaAsset>;
  onFinishBatchRefresh: () => Promise<void>;
  onError: (msg: string) => void;
}

export function StudentsManager({
  studentRows,
  onChangeStudents,
  onSaveStudents,
  onPatchStudent,
  onUploadMediaFast,
  onFinishBatchRefresh,
  onError,
}: StudentsManagerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<StudentFilter>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [uploadingIds, setUploadingIds] = useState<Record<string, boolean>>({});
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Tempel daftar nama massal
  const [showPasteNames, setShowPasteNames] = useState(false);
  const [pasteNamesText, setPasteNamesText] = useState('');
  const [autoPublishPasted, setAutoPublishPasted] = useState(true);

  // Antrean unggah foto massal
  const [bulkQueue, setBulkQueue] = useState<BulkQueueItem[]>([]);
  const [rejectedFiles, setRejectedFiles] = useState<RejectedBulkFile[]>([]);
  const [queueWarning, setQueueWarning] = useState<string | null>(null);
  const [bulkProgress, setBulkProgress] = useState<{ current: number; total: number } | null>(null);
  const bulkInputRef = useRef<HTMLInputElement | null>(null);
  const singleInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Bersihkan object URL saat unmount
  const bulkQueueRef = useRef<BulkQueueItem[]>([]);
  bulkQueueRef.current = bulkQueue;
  useEffect(() => {
    return () => {
      for (const item of bulkQueueRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const clearBulkQueue = () => {
    for (const item of bulkQueue) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setBulkQueue([]);
    setRejectedFiles([]);
    setQueueWarning(null);
  };

  const stats = useMemo(() => {
    let withPhoto = 0;
    let published = 0;
    let hiddenPhoto = 0;
    for (const s of studentRows) {
      if ((s.photoUrl ?? '').trim()) withPhoto++;
      if (s.published && s.name.trim()) published++;
      if (s.hidePhoto) hiddenPhoto++;
    }
    return {
      total: studentRows.length,
      withPhoto,
      missingPhoto: studentRows.length - withPhoto,
      published,
      hiddenPhoto,
    };
  }, [studentRows]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentRows
      .map((stu, idx) => ({ stu, idx }))
      .filter(({ stu }) => {
        const hasPhoto = Boolean((stu.photoUrl ?? '').trim());
        if (filter === 'missing-photo' && hasPhoto) return false;
        if (filter === 'has-photo' && !hasPhoto) return false;
        if (filter === 'hidden' && !(stu.hidePhoto || !stu.published)) return false;
        if (!q) return true;
        const numStr = `#${String(stu.number).padStart(2, '0')} ${stu.number}`;
        return (
          stu.name.toLowerCase().includes(q) ||
          (stu.roleLabel ?? '').toLowerCase().includes(q) ||
          numStr.includes(q)
        );
      });
  }, [studentRows, filter, searchQuery]);

  const updateStudent = (idx: number, patch: Partial<StudentRecord>) => {
    const next = [...studentRows];
    next[idx] = { ...next[idx], ...patch };
    onChangeStudents(next);
    setDirty(true);
  };

  const handleSaveManual = async () => {
    setSaving(true);
    try {
      await onSaveStudents(studentRows, 'Daftar 32 siswa berhasil disimpan.');
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSinglePhotoUpload = async (idx: number, file: File) => {
    const stu = studentRows[idx];
    if (!stu) return;
    if (!isSupportedStudentPhotoFile(file)) {
      onError('Format foto tidak didukung. Gunakan JPG, PNG, WebP, atau GIF.');
      return;
    }
    if (file.size <= 0 || file.size > MAX_BULK_RAW_FILE_BYTES) {
      onError('Ukuran berkas foto harus lebih dari 0 byte dan maksimal 15 MB sebelum dioptimalkan.');
      return;
    }

    setUploadingIds((prev) => ({ ...prev, [stu.id]: true }));
    try {
      const optimized = await optimizeStudentPhotoToDataUrl(file, 720);
      const labelName = stu.name.trim() || `Siswa #${String(stu.number).padStart(2, '0')}`;
      const asset = await onUploadMediaFast(
        file,
        `Foto ${labelName} kelas IX-H`,
        'Dokumentasi Kelas IX-H',
        optimized.dataUrl,
        optimized.filename,
      );
      const chosenUrl = asset.thumbUrl || asset.url;
      const nextAlt = stu.photoAlt?.trim() || `Foto ${labelName} kelas IX-H`;

      // Gunakan PATCH per siswa agar perubahan pada siswa lain tidak tertimpa
      await onPatchStudent(
        stu.id,
        {
          photoUrl: chosenUrl,
          photoAlt: nextAlt,
          hidePhoto: false,
        },
        `Foto ${labelName} diunggah & tersimpan.`,
      );
      await onFinishBatchRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal mengunggah foto siswa.');
    } finally {
      setUploadingIds((prev) => ({ ...prev, [stu.id]: false }));
    }
  };

  const handlePickBulkFiles = (filesList: FileList | File[]) => {
    const rawFiles = Array.from(filesList);
    if (rawFiles.length === 0) return;

    const { accepted, rejected } = partitionBulkStudentFiles(rawFiles);
    clearBulkQueue();
    setRejectedFiles(rejected);

    if (accepted.length === 0) {
      onError(
        rejected.length > 0
          ? `Semua berkas (${rejected.length}) ditolak. Gunakan gambar JPG, PNG, WebP, atau GIF maksimal 15 MB.`
          : 'Tidak ada berkas gambar yang dipilih.',
      );
      return;
    }

    const acceptedFiles = accepted as File[];
    const mapped = assignBulkFilesToStudents(acceptedFiles, studentRows, true);
    const items: BulkQueueItem[] = mapped.map((m, i) => ({
      id: `bulk-${Date.now()}-${i}`,
      file: m.file,
      previewUrl: URL.createObjectURL(m.file),
      targetIndex: m.targetIndex,
      matchReason: m.matchReason,
      status: 'pending',
    }));
    setBulkQueue(items);
  };

  const handleChangeQueueTarget = (itemId: string, nextVal: string) => {
    setQueueWarning(null);
    const nextTarget = nextVal === '' ? null : Number(nextVal);
    const result = reassignQueueItemTarget(bulkQueue, itemId, nextTarget, studentRows);
    if (!result.ok) {
      setQueueWarning(result.error);
      onError(result.error);
      return;
    }
    setBulkQueue(
      result.items.map((item) =>
        item.id === itemId && item.status === 'error'
          ? { ...item, status: 'pending', errorMessage: undefined }
          : item,
      ),
    );
  };

  const handleRunBulkUpload = async (retryFailedOnly = false) => {
    const actionableItems = bulkQueue.filter((item) => {
      if (item.targetIndex === null) return false;
      if (retryFailedOnly) return item.status === 'error';
      return item.status === 'pending' || item.status === 'error';
    });

    if (actionableItems.length === 0) {
      onError('Pilih minimal satu siswa tujuan yang siap diunggah pada antrean.');
      return;
    }

    setQueueWarning(null);
    setBulkProgress({ current: 0, total: actionableItems.length });
    const nextRows = [...studentRows];
    let successCount = 0;
    let failedCount = 0;

    for (let i = 0; i < actionableItems.length; i++) {
      const item = actionableItems[i];
      const targetIdx = item.targetIndex!;
      const stu = nextRows[targetIdx];
      if (!stu) continue;

      setBulkProgress({ current: i + 1, total: actionableItems.length });
      setBulkQueue((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, status: 'uploading', errorMessage: undefined } : row,
        ),
      );

      try {
        const optimized = await optimizeStudentPhotoToDataUrl(item.file, 720);
        const labelName = stu.name.trim() || `Siswa #${String(stu.number).padStart(2, '0')}`;
        const asset = await onUploadMediaFast(
          item.file,
          `Foto ${labelName} kelas IX-H`,
          'Dokumentasi Kelas IX-H',
          optimized.dataUrl,
          optimized.filename,
        );
        nextRows[targetIdx] = {
          ...nextRows[targetIdx],
          photoUrl: asset.thumbUrl || asset.url,
          photoAlt: nextRows[targetIdx].photoAlt?.trim() || `Foto ${labelName} kelas IX-H`,
          hidePhoto: false,
        };
        successCount++;
        setBulkQueue((prev) =>
          prev.map((row) =>
            row.id === item.id ? { ...row, status: 'done', errorMessage: undefined } : row,
          ),
        );
      } catch (err) {
        failedCount++;
        const reason = err instanceof Error ? err.message : 'Gagal mengunggah berkas.';
        setBulkQueue((prev) =>
          prev.map((row) =>
            row.id === item.id ? { ...row, status: 'error', errorMessage: reason } : row,
          ),
        );
      }
    }

    try {
      if (successCount > 0) {
        onChangeStudents(nextRows);
        await onSaveStudents(
          nextRows,
          failedCount === 0
            ? `${successCount} foto siswa berhasil dioptimalkan, diunggah, dan disimpan.`
            : `${successCount} foto berhasil disimpan, namun ${failedCount} foto gagal diunggah (bisa dicoba ulang di antrean).`,
        );
        await onFinishBatchRefresh();
        setDirty(false);
      }
      if (failedCount === 0) {
        clearBulkQueue();
      } else {
        setQueueWarning(
          `${failedCount} foto gagal diunggah. Periksa pesan di kartu antrean lalu klik "Coba Ulang Gagal".`,
        );
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Terjadi gangguan saat menyimpan daftar siswa.');
    } finally {
      setBulkProgress(null);
    }
  };

  const handleApplyPastedNames = () => {
    const names = parsePastedStudentNames(pasteNamesText);
    if (names.length === 0) {
      onError('Tempel minimal satu nama siswa (satu baris per siswa).');
      return;
    }
    const next = studentRows.map((stu, idx) => {
      const pasted = names[idx];
      if (!pasted) return stu;
      return {
        ...stu,
        name: pasted,
        published: autoPublishPasted ? true : stu.published,
      };
    });
    onChangeStudents(next);
    setDirty(true);
    setShowPasteNames(false);
    setPasteNamesText('');
  };

  const takenTargetMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const item of bulkQueue) {
      if (item.targetIndex !== null) {
        map.set(item.targetIndex, item.id);
      }
    }
    return map;
  }, [bulkQueue]);

  const failedQueueCount = bulkQueue.filter((q) => q.status === 'error').length;
  const readyQueueCount = bulkQueue.filter(
    (q) => q.targetIndex !== null && q.status !== 'done',
  ).length;
  const photoPct = Math.round((stats.withPhoto / Math.max(1, stats.total)) * 100);

  return (
    <div className="space-y-5 pb-16">
      {/* Header & Ringkasan Progres */}
      <div className="rounded-3xl bg-white p-5 sm:p-6 ixh-shadow-card border border-slate-100 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <h1 className="text-2xl font-extrabold text-[#17365D]">
              Direktori 32 Siswa IX-H
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Klik foto siswa untuk langsung unggah &amp; simpan otomatis per siswa, atau pilih banyak foto lewat <strong>Unggah Banyak Foto</strong> (maksimal 32 foto per antrean, otomatis dikecilkan agar cepat). Jangan masukkan NIS, tanggal lahir, atau kontak pribadi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowPasteNames((v) => !v)}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#17365D] px-4 py-2.5 text-xs font-bold cursor-pointer transition-colors"
            >
              <ListPlus size={15} />
              <span>Tempel Daftar Nama</span>
            </button>

            <button
              type="button"
              onClick={() => bulkInputRef.current?.click()}
              disabled={bulkProgress !== null}
              className="inline-flex items-center gap-2 rounded-full bg-[#17365D] hover:bg-[#1E477A] text-white px-4 py-2.5 text-xs font-bold cursor-pointer transition-colors disabled:opacity-60"
            >
              <ImagePlus size={15} />
              <span>Unggah Banyak Foto</span>
            </button>
            <input
              ref={bulkInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handlePickBulkFiles(e.target.files);
                }
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={handleSaveManual}
              disabled={saving}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold cursor-pointer transition-all ${
                dirty
                  ? 'bg-[#F5A31A] text-[#17365D] shadow-sm ring-2 ring-[#F5A31A]/40'
                  : 'bg-[#F5A31A]/85 hover:bg-[#F5A31A] text-[#17365D]'
              }`}
            >
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              <span>{dirty ? 'Simpan Perubahan' : 'Simpan 32 Data'}</span>
            </button>
          </div>
        </div>

        {/* Progres Bar & Filter Cepat */}
        <div className="pt-2 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-[240px]">
            <div className="w-32 h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-[#245A92] transition-all duration-300"
                style={{ width: `${photoPct}%` }}
              />
            </div>
            <span className="text-xs font-semibold text-[#17365D] tabular-nums">
              Foto {stats.withPhoto}/{stats.total} • Publik {stats.published}/{stats.total}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial sm:w-52">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari #absen atau nama..."
                className="w-full rounded-full border border-slate-200 bg-slate-50/70 pl-8 pr-3 py-1.5 text-xs focus:bg-white focus:border-[#245A92] focus:outline-none"
              />
            </div>

            {(
              [
                { id: 'all', label: `Semua (${stats.total})` },
                { id: 'missing-photo', label: `Belum Foto (${stats.missingPhoto})` },
                { id: 'has-photo', label: `Berfoto (${stats.withPhoto})` },
                { id: 'hidden', label: `Draft/Tutup (${stats.hiddenPhoto + (stats.total - stats.published)})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  filter === tab.id
                    ? 'bg-[#17365D] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Ringkasan Berkas Ditolak (tidak pernah membuang berkas diam-diam) */}
      {rejectedFiles.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-950 space-y-2"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 font-bold">
              <AlertTriangle size={15} className="text-amber-700 shrink-0" />
              <span>
                {bulkQueue.length} berkas diterima, {rejectedFiles.length} berkas ditolak:
              </span>
            </div>
            <button
              type="button"
              onClick={() => setRejectedFiles([])}
              className="text-amber-800 hover:underline font-semibold cursor-pointer"
            >
              Tutup
            </button>
          </div>
          <ul className="list-disc pl-5 space-y-0.5 max-h-28 overflow-y-auto">
            {rejectedFiles.map((rf, i) => (
              <li key={`${rf.filename}-${i}`}>
                <span className="font-mono font-semibold">{rf.filename}</span> — {rf.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Panel Tempel 32 Nama Sekaligus */}
      {showPasteNames && (
        <div className="rounded-3xl bg-[#EAF1F8] border border-[#245A92]/20 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#17365D]">
                Tempel Daftar Nama Siswa (Maksimal 32 Baris)
              </h2>
              <p className="text-xs text-slate-600">
                Salin langsung kolom nama dari Excel/Google Sheets/WhatsApp. Penomoran di awal baris (seperti &ldquo;1. &rdquo;) otomatis dibersihkan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowPasteNames(false)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-white cursor-pointer"
              aria-label="Tutup panel tempel nama"
            >
              <X size={16} />
            </button>
          </div>
          <textarea
            rows={6}
            value={pasteNamesText}
            onChange={(e) => setPasteNamesText(e.target.value)}
            placeholder={'1. Ahmad Fauzan\n2. Aisyah Putri\n3. Bagas Pratama\n...'}
            className="w-full rounded-2xl border border-slate-200 bg-white p-3 text-xs font-medium text-[#17365D] focus:outline-none focus:border-[#245A92]"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#17365D]">
              <input
                type="checkbox"
                checked={autoPublishPasted}
                onChange={(e) => setAutoPublishPasted(e.target.checked)}
              />
              <span>Sekaligus tandai &ldquo;Publikasikan&rdquo; untuk nama yang diisi</span>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowPasteNames(false)}
                className="rounded-full px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-white cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleApplyPastedNames}
                className="rounded-full bg-[#17365D] text-white px-5 py-2 text-xs font-bold cursor-pointer"
              >
                Terapkan ({parsePastedStudentNames(pasteNamesText).length} nama)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Panel Antrean Unggah Foto Massal */}
      {bulkQueue.length > 0 && (
        <div className="rounded-3xl bg-white border-2 border-[#245A92]/25 p-5 ixh-shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[#17365D]">
                Antrean Unggah Foto Massal ({bulkQueue.length} foto)
              </h2>
              <p className="text-xs text-slate-600">
                Setiap siswa hanya dapat menerima satu foto dalam antrean yang sama. Beri nama berkas seperti <code className="bg-slate-100 px-1 rounded">01.jpg</code> atau <code className="bg-slate-100 px-1 rounded">05-Nama.jpg</code> agar cocok otomatis.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={clearBulkQueue}
                disabled={bulkProgress !== null}
                className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                Tutup Antrean
              </button>
              {failedQueueCount > 0 && bulkProgress === null && (
                <button
                  type="button"
                  onClick={() => void handleRunBulkUpload(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  <RotateCcw size={13} />
                  <span>Coba Ulang Gagal ({failedQueueCount})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleRunBulkUpload(false)}
                disabled={bulkProgress !== null || readyQueueCount === 0}
                className="inline-flex items-center gap-2 rounded-full bg-[#F5A31A] text-[#17365D] px-5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {bulkProgress ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>
                      Mengunggah {bulkProgress.current}/{bulkProgress.total}...
                    </span>
                  </>
                ) : (
                  <>
                    <Upload size={14} />
                    <span>Unggah &amp; Simpan ({readyQueueCount} foto)</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {queueWarning && (
            <div
              role="alert"
              className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs font-semibold text-amber-900"
            >
              {queueWarning}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-80 overflow-y-auto pr-1">
            {bulkQueue.map((item) => (
              <div
                key={item.id}
                className={`flex items-start gap-2.5 rounded-2xl border p-2.5 ${
                  item.status === 'done'
                    ? 'border-emerald-200 bg-emerald-50/50'
                    : item.status === 'error'
                      ? 'border-rose-300 bg-rose-50/60'
                      : item.status === 'uploading'
                        ? 'border-[#245A92]/40 bg-[#EAF1F8]/60'
                        : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <img
                  src={item.previewUrl}
                  alt={item.file.name}
                  className="w-11 h-11 rounded-xl object-cover shrink-0 border border-slate-200"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-[11px] font-mono text-slate-600 truncate" title={item.file.name}>
                      {item.file.name}
                    </p>
                    <span
                      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        item.status === 'done'
                          ? 'bg-emerald-100 text-emerald-800'
                          : item.status === 'error'
                            ? 'bg-rose-100 text-rose-800'
                            : item.status === 'uploading'
                              ? 'bg-blue-100 text-[#245A92]'
                              : item.matchReason === 'number' || item.matchReason === 'name'
                                ? 'bg-emerald-100 text-emerald-800'
                                : item.matchReason === 'empty-slot'
                                  ? 'bg-blue-100 text-[#245A92]'
                                  : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {item.status === 'done'
                        ? 'Tersimpan'
                        : item.status === 'error'
                          ? 'Gagal'
                          : item.status === 'uploading'
                            ? 'Mengunggah...'
                            : item.matchReason === 'number'
                              ? 'No'
                              : item.matchReason === 'name'
                                ? 'Nama'
                                : item.matchReason === 'empty-slot'
                                  ? 'Slot'
                                  : item.matchReason === 'manual'
                                    ? 'Manual'
                                    : 'Pilih'}
                    </span>
                  </div>
                  <select
                    disabled={bulkProgress !== null || item.status === 'done'}
                    value={item.targetIndex === null ? '' : String(item.targetIndex)}
                    onChange={(e) => handleChangeQueueTarget(item.id, e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-[#17365D] disabled:opacity-70"
                  >
                    <option value="">-- Lewati berkas ini --</option>
                    {studentRows.map((s, sIdx) => {
                      const ownerId = takenTargetMap.get(sIdx);
                      const usedByOther = ownerId !== undefined && ownerId !== item.id;
                      return (
                        <option key={s.id} value={sIdx} disabled={usedByOther}>
                          #{String(s.number).padStart(2, '0')} — {s.name.trim() || '(Belum dinamai)'}
                          {usedByOther ? ' (Sudah dipakai)' : ''}
                        </option>
                      );
                    })}
                  </select>
                  {item.errorMessage && (
                    <p className="text-[11px] font-semibold text-rose-700 leading-tight">
                      {item.errorMessage}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(item.previewUrl);
                    setBulkQueue((prev) => prev.filter((row) => row.id !== item.id));
                  }}
                  disabled={bulkProgress !== null}
                  className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer disabled:opacity-40"
                  aria-label="Hapus dari antrean"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Grid Kartu Siswa Ringkas */}
      {filteredStudents.length === 0 ? (
        <div className="rounded-3xl bg-white p-10 text-center text-sm text-slate-500 ixh-shadow-card">
          Tidak ada siswa yang cocok dengan filter atau pencarian saat ini.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filteredStudents.map(({ stu, idx }) => {
            const isExpanded = Boolean(expandedIds[stu.id]);
            const isUploading = Boolean(uploadingIds[stu.id]);
            const hasPhoto = Boolean((stu.photoUrl ?? '').trim());
            const isDragOver = dragOverId === stu.id;

            return (
              <div
                key={stu.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverId(stu.id);
                }}
                onDragLeave={() => {
                  if (dragOverId === stu.id) setDragOverId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverId(null);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleSinglePhotoUpload(idx, file);
                }}
                className={`rounded-2xl bg-white p-3.5 border transition-all ${
                  isDragOver
                    ? 'border-[#245A92] ring-2 ring-[#245A92]/25 bg-[#EAF1F8]/40'
                    : 'border-slate-200/80 shadow-xs hover:border-slate-300'
                }`}
              >
                <div className="flex items-start gap-3">
                  {/* Avatar Klik-Langsung untuk Unggah */}
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      disabled={isUploading}
                      onClick={() => singleInputRefs.current[stu.id]?.click()}
                      title="Klik atau seret foto ke sini untuk unggah langsung"
                      className="group relative block rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#245A92]"
                    >
                      <PersonAvatar
                        name={stu.name.trim() || String(stu.number).padStart(2, '0')}
                        photoUrl={stu.hidePhoto ? '' : stu.photoUrl}
                        photoAlt={stu.photoAlt}
                        sizeClassName="w-14 h-14"
                        textClassName="text-sm"
                      />
                      <span
                        className={`absolute inset-0 rounded-full flex items-center justify-center transition-opacity ${
                          isUploading
                            ? 'bg-[#17365D]/75 text-white opacity-100'
                            : hasPhoto
                              ? 'bg-[#17365D]/60 text-white opacity-0 group-hover:opacity-100'
                              : 'bg-[#17365D]/20 text-white opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        {isUploading ? (
                          <Loader2 size={18} className="animate-spin" />
                        ) : (
                          <Camera size={16} />
                        )}
                      </span>
                      {!hasPhoto && !isUploading && (
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#F5A31A] text-[#17365D] flex items-center justify-center border-2 border-white shadow-xs"
                        >
                          <Upload size={10} strokeWidth={2.6} />
                        </span>
                      )}
                    </button>

                    {hasPhoto && !isUploading && (
                      <button
                        type="button"
                        onClick={() => updateStudent(idx, { photoUrl: '', photoAlt: '' })}
                        title="Hapus foto siswa ini"
                        aria-label={`Hapus foto siswa #${stu.number}`}
                        className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-white border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 flex items-center justify-center shadow-xs cursor-pointer"
                      >
                        <X size={11} />
                      </button>
                    )}

                    <input
                      ref={(el) => {
                        singleInputRefs.current[stu.id] = el;
                      }}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleSinglePhotoUpload(idx, file);
                        e.target.value = '';
                      }}
                    />
                  </div>

                  {/* Baris Utama: Nomor, Saklar Ringkas, Input Nama */}
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono text-xs font-bold text-[#245A92] bg-[#EAF1F8] px-2 py-0.5 rounded-md tabular-nums">
                        #{String(stu.number).padStart(2, '0')}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateStudent(idx, { published: !stu.published })}
                          title={stu.published ? 'Ditampilkan di publik' : 'Disembunyikan (Draft)'}
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold cursor-pointer transition-colors ${
                            stu.published
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border border-slate-200'
                          }`}
                        >
                          {stu.published && <Check size={10} />}
                          <span>{stu.published ? 'Tampil' : 'Draft'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => updateStudent(idx, { hidePhoto: !stu.hidePhoto })}
                          title={
                            stu.hidePhoto
                              ? 'Foto sedang disembunyikan (klik untuk tampilkan lagi)'
                              : 'Sembunyikan foto bila ada keberatan'
                          }
                          aria-label={`Toggle sembunyikan foto #${stu.number}`}
                          className={`rounded-full p-1 cursor-pointer transition-colors ${
                            stu.hidePhoto
                              ? 'bg-amber-100 text-amber-800'
                              : 'text-slate-400 hover:bg-slate-100 hover:text-[#17365D]'
                          }`}
                        >
                          {stu.hidePhoto ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedIds((prev) => ({ ...prev, [stu.id]: !prev[stu.id] }))
                          }
                          title="Isi peran, Instagram, bio, atau URL manual"
                          aria-label={`Detail siswa #${stu.number}`}
                          className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold cursor-pointer transition-colors ${
                            isExpanded
                              ? 'bg-[#17365D] text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          <span>Detail</span>
                          {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={stu.name}
                      onChange={(e) => updateStudent(idx, { name: e.target.value })}
                      placeholder={`Nama lengkap siswa #${String(stu.number).padStart(2, '0')}`}
                      className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-sm font-semibold text-[#17365D] focus:border-[#245A92] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Kolom Tambahan Opsional (Tersembunyi agar tidak penuh) */}
                {isExpanded && (
                  <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={stu.roleLabel ?? ''}
                        onChange={(e) => updateStudent(idx, { roleLabel: e.target.value })}
                        placeholder="Peran (opsional)"
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={stu.instagramHandle ?? ''}
                        onChange={(e) => updateStudent(idx, { instagramHandle: e.target.value })}
                        placeholder="@instagram"
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                    <input
                      type="text"
                      value={stu.bio ?? ''}
                      onChange={(e) => updateStudent(idx, { bio: e.target.value })}
                      placeholder="Bio singkat atau cita-cita (opsional)"
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600"
                    />
                    <input
                      type="text"
                      value={stu.photoUrl ?? ''}
                      onChange={(e) => updateStudent(idx, { photoUrl: e.target.value })}
                      placeholder="URL foto manual (opsional, mis. /uploads/...)"
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono text-slate-600"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Bilah Simpan Melayang saat ada perubahan nama/detail */}
      {dirty && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40">
          <div className="flex items-center gap-3 rounded-full bg-[#17365D] text-white pl-4 pr-2 py-2 shadow-xl border border-white/15">
            <span className="text-xs font-semibold">Ada perubahan data siswa belum disimpan</span>
            <button
              type="button"
              onClick={handleSaveManual}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#F5A31A] text-[#17365D] px-4 py-1.5 text-xs font-bold cursor-pointer"
            >
              {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              <span>Simpan</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
