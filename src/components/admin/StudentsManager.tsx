import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  ImagePlus,
  ListPlus,
  Loader2,
  Save,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  assignBulkFilesToStudents,
  filterStudentsForDirectory,
  isSupportedStudentPhotoFile,
  MAX_BULK_RAW_FILE_BYTES,
  optimizeStudentPhotoToDataUrl,
  parsePastedStudentNames,
  partitionBulkStudentFiles,
  reassignQueueItemTarget,
  type RejectedBulkFile,
  type StudentFilterMode,
} from '../../lib/studentBulkUpload';
import type { MediaAsset, StudentRecord } from '../../lib/types';
import { PersonAvatar } from '../ui/PersonAvatar';
import {
  BulkPhotoQueueDialog,
  PasteNamesDialog,
  type BulkQueueItem,
} from './StudentDirectoryModals';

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
  const [filter, setFilter] = useState<StudentFilterMode>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [uploadingIds, setUploadingIds] = useState<Record<string, boolean>>({});
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Dialog Tempel Nama
  const [showPasteNames, setShowPasteNames] = useState(false);
  const [pasteNamesText, setPasteNamesText] = useState('');
  const [autoPublishPasted, setAutoPublishPasted] = useState(true);

  // Dialog Antrean Unggah Foto Massal
  const [bulkQueue, setBulkQueue] = useState<BulkQueueItem[]>([]);
  const [rejectedFiles, setRejectedFiles] = useState<RejectedBulkFile[]>([]);
  const [queueWarning, setQueueWarning] = useState<string | null>(null);
  const [bulkProgress, setBulkProgress] = useState<{ current: number; total: number } | null>(null);
  const bulkInputRef = useRef<HTMLInputElement | null>(null);
  const singleInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const editorCardRef = useRef<HTMLDivElement | null>(null);

  const handleSelectSeat = (idx: number) => {
    setSelectedIndex(idx);
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      window.requestAnimationFrame(() => {
        editorCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  };

  const bulkQueueRef = useRef<BulkQueueItem[]>([]);
  bulkQueueRef.current = bulkQueue;
  useEffect(() => {
    return () => {
      for (const item of bulkQueueRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  // Pastikan indeks terpilih selalu aman
  const safeSelectedIndex = Math.min(Math.max(0, selectedIndex), Math.max(0, studentRows.length - 1));
  const selectedStudent = studentRows[safeSelectedIndex];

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

  const matchingIndexSet = useMemo(() => {
    const matched = filterStudentsForDirectory(studentRows, {
      searchQuery,
      filter,
      range: 'all',
    });
    return new Set(matched.map((item) => item.idx));
  }, [studentRows, searchQuery, filter]);

  const hasActiveFilter = Boolean(searchQuery.trim()) || filter !== 'all';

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

  const selectedHasPhoto = Boolean((selectedStudent?.photoUrl ?? '').trim());
  const isSelectedUploading = selectedStudent ? Boolean(uploadingIds[selectedStudent.id]) : false;

  return (
    <div className="space-y-3.5 pb-20">
      {/* Header & Aksi Utama */}
      <div className="rounded-2xl bg-white p-4 ixh-shadow-card border border-slate-100 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#17365D]">
              Direktori 32 Siswa IX-H
            </h1>
            <div className="flex items-center gap-2">
              <div className="w-20 h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-[#245A92] transition-all duration-300"
                  style={{ width: `${photoPct}%` }}
                />
              </div>
              <span className="text-xs font-semibold text-[#17365D] tabular-nums">
                Foto {stats.withPhoto}/{stats.total} • Publik {stats.published}/{stats.total}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPasteNames(true)}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#17365D] px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors"
            >
              <ListPlus size={14} />
              <span>Tempel Daftar Nama</span>
            </button>

            <button
              type="button"
              onClick={() => bulkInputRef.current?.click()}
              disabled={bulkProgress !== null}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-full bg-[#17365D] hover:bg-[#1E477A] text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors disabled:opacity-60"
            >
              <ImagePlus size={14} />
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
              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold cursor-pointer transition-all ${
                dirty
                  ? 'bg-[#F5A31A] text-[#17365D] ring-2 ring-[#F5A31A]/40'
                  : 'bg-[#F5A31A]/85 hover:bg-[#F5A31A] text-[#17365D]'
              }`}
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>{dirty ? 'Simpan Perubahan' : 'Simpan 32 Data'}</span>
            </button>
          </div>
        </div>

        {/* Pencarian & Filter */}
        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 flex-1">
            <div className="relative w-full sm:w-56">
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
                {
                  id: 'hidden',
                  label: `Draft (${stats.hiddenPhoto + (stats.total - stats.published)})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  filter === tab.id
                    ? 'bg-[#17365D] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {hasActiveFilter && (
            <span className="text-xs font-semibold text-[#245A92] tabular-nums">
              {matchingIndexSet.size} kursi cocok
            </span>
          )}
        </div>
      </div>

      {/* Peringatan berkas ditolak */}
      {rejectedFiles.length > 0 && bulkQueue.length === 0 && (
        <div
          role="alert"
          className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-950 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle size={14} className="text-amber-700 shrink-0" />
            <span>{rejectedFiles.length} berkas terakhir ditolak (format/ukuran tidak sesuai).</span>
          </div>
          <button
            type="button"
            onClick={() => setRejectedFiles([])}
            className="text-amber-800 hover:underline font-bold cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Workspace 2 Kolom: Kiri Peta 32 Kursi (ala Bioskop), Kanan Editor Kursi Terpilih */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.35fr_1fr] gap-4 items-start">
        {/* KIRI: Peta 32 Kursi Siswa */}
        <div className="rounded-2xl bg-white p-4 ixh-shadow-card border border-slate-100 space-y-3">
          <div className="rounded-full bg-[#EAF1F8] py-1 px-3 text-center text-[10px] font-extrabold tracking-wider uppercase text-[#245A92]">
            Peta 32 Kursi Siswa • Klik Kursi untuk Edit atau Seret Foto Langsung
          </div>

          <div
            role="listbox"
            aria-label="Pilih kursi siswa #01 hingga #32"
            className="grid grid-cols-4 sm:grid-cols-8 gap-1.5"
          >
            {studentRows.map((stu, idx) => {
              const isSelected = idx === safeSelectedIndex;
              const isUploading = Boolean(uploadingIds[stu.id]);
              const isDragOver = dragOverId === stu.id;
              const hasPhoto = Boolean((stu.photoUrl ?? '').trim());
              const hasName = Boolean(stu.name.trim());
              const isMatch = matchingIndexSet.has(idx);
              const shortName = stu.name.trim()
                ? stu.name.trim().split(/\s+/)[0]
                : 'Kosong';

              let seatToneClass =
                'border-slate-200 bg-slate-50/80 text-slate-600 hover:bg-slate-100';
              if (hasName && hasPhoto && stu.published) {
                seatToneClass =
                  'border-emerald-300 bg-emerald-50/55 text-[#17365D] hover:bg-emerald-100/60';
              } else if (hasName || hasPhoto) {
                seatToneClass =
                  'border-[#245A92]/30 bg-[#EAF1F8]/65 text-[#17365D] hover:bg-[#EAF1F8]';
              }
              if (isSelected) {
                seatToneClass =
                  'border-[#17365D] bg-[#F5A31A]/18 text-[#17365D] ring-2 ring-[#F5A31A] shadow-xs';
              }
              if (isDragOver) {
                seatToneClass =
                  'border-[#245A92] bg-[#EAF1F8] ring-2 ring-[#245A92]';
              }

              return (
                <button
                  key={stu.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  aria-label={`Kursi #${String(stu.number).padStart(2, '0')} ${stu.name.trim() || 'Belum dinamai'}`}
                  title={`#${String(stu.number).padStart(2, '0')} — ${stu.name.trim() || 'Belum dinamai'}`}
                  onClick={() => handleSelectSeat(idx)}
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
                    setSelectedIndex(idx);
                    const file = e.dataTransfer.files?.[0];
                    if (file) void handleSinglePhotoUpload(idx, file);
                  }}
                  className={`relative rounded-xl border p-1.5 min-h-[66px] flex flex-col items-center justify-between gap-1 cursor-pointer transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#245A92] ${seatToneClass} ${
                    !isMatch ? 'opacity-30' : ''
                  }`}
                >
                  <div className="w-full flex items-center justify-between px-0.5">
                    <span className="font-mono text-[10px] font-bold tabular-nums leading-none">
                      {String(stu.number).padStart(2, '0')}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full ${
                        stu.hidePhoto
                          ? 'bg-amber-500'
                          : hasPhoto && stu.published
                            ? 'bg-emerald-500'
                            : hasName
                              ? 'bg-[#245A92]'
                              : 'bg-slate-300'
                      }`}
                    />
                  </div>

                  {isUploading ? (
                    <div className="w-7 h-7 rounded-full bg-[#17365D]/15 flex items-center justify-center">
                      <Loader2 size={13} className="animate-spin text-[#17365D]" />
                    </div>
                  ) : (
                    <PersonAvatar
                      name={stu.name.trim() || String(stu.number).padStart(2, '0')}
                      photoUrl={stu.hidePhoto ? '' : stu.photoUrl}
                      photoAlt={stu.photoAlt}
                      sizeClassName="w-7 h-7"
                      textClassName="text-[10px]"
                    />
                  )}

                  <span className="w-full truncate text-center text-[10px] font-semibold leading-tight">
                    {shortName}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Legenda Status Kursi */}
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#F5A31A]/40 border border-[#17365D]" />
                Dipilih
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-100 border border-emerald-400" />
                Berfoto &amp; Tampil
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#EAF1F8] border border-[#245A92]/40" />
                Terisi (Belum Foto)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-100 border border-slate-300" />
                Kosong / Draft
              </span>
            </div>
          </div>
        </div>

        {/* KANAN: Panel Editor Kursi Terpilih */}
        {selectedStudent && (
          <div
            ref={editorCardRef}
            className="rounded-2xl bg-white p-4 sm:p-5 ixh-shadow-card border border-slate-100 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono text-xs font-extrabold text-[#17365D] bg-[#F5A31A]/25 border border-[#F5A31A]/60 px-2.5 py-1 rounded-lg tabular-nums shrink-0">
                  Kursi #{String(selectedStudent.number).padStart(2, '0')}
                </span>
                <h2 className="text-sm sm:text-base font-extrabold text-[#17365D] truncate">
                  {selectedStudent.name.trim() || 'Siswa Belum Dinamai'}
                </h2>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={safeSelectedIndex <= 0}
                  onClick={() => setSelectedIndex((prev) => Math.max(0, prev - 1))}
                  aria-label="Kursi siswa sebelumnya"
                  className="min-w-[34px] min-h-[34px] rounded-full bg-slate-100 hover:bg-slate-200 text-[#17365D] inline-flex items-center justify-center cursor-pointer disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  disabled={safeSelectedIndex >= studentRows.length - 1}
                  onClick={() =>
                    setSelectedIndex((prev) => Math.min(studentRows.length - 1, prev + 1))
                  }
                  aria-label="Kursi siswa berikutnya"
                  className="min-w-[34px] min-h-[34px] rounded-full bg-slate-100 hover:bg-slate-200 text-[#17365D] inline-flex items-center justify-center cursor-pointer disabled:opacity-40"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            {/* Foto & Toggle Status */}
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 flex items-center gap-3">
              <button
                type="button"
                disabled={isSelectedUploading}
                onClick={() => singleInputRef.current?.click()}
                title="Klik untuk unggah atau ganti foto siswa ini"
                aria-label={`Unggah foto siswa #${selectedStudent.number}`}
                className="group relative rounded-full shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#245A92]"
              >
                <PersonAvatar
                  name={selectedStudent.name.trim() || String(selectedStudent.number).padStart(2, '0')}
                  photoUrl={selectedStudent.hidePhoto ? '' : selectedStudent.photoUrl}
                  photoAlt={selectedStudent.photoAlt}
                  sizeClassName="w-16 h-16"
                  textClassName="text-base"
                />
                <span
                  className={`absolute inset-0 rounded-full flex items-center justify-center transition-opacity ${
                    isSelectedUploading
                      ? 'bg-[#17365D]/75 text-white opacity-100'
                      : 'bg-[#17365D]/55 text-white opacity-0 group-hover:opacity-100'
                  }`}
                >
                  {isSelectedUploading ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : (
                    <Camera size={16} />
                  )}
                </span>
              </button>

              <input
                ref={singleInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleSinglePhotoUpload(safeSelectedIndex, file);
                  e.target.value = '';
                }}
              />

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isSelectedUploading}
                    onClick={() => singleInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#17365D] hover:bg-[#1E477A] text-white px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {isSelectedUploading ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <Upload size={12} />
                    )}
                    <span>{selectedHasPhoto ? 'Ganti Foto' : 'Unggah Foto'}</span>
                  </button>

                  {selectedHasPhoto && (
                    <button
                      type="button"
                      onClick={() =>
                        updateStudent(safeSelectedIndex, { photoUrl: '', photoAlt: '' })
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 size={12} />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateStudent(safeSelectedIndex, {
                        published: !selectedStudent.published,
                      })
                    }
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold cursor-pointer border ${
                      selectedStudent.published
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {selectedStudent.published && <Check size={10} />}
                    <span>{selectedStudent.published ? 'Tampil di Publik' : 'Draft'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      updateStudent(safeSelectedIndex, {
                        hidePhoto: !selectedStudent.hidePhoto,
                      })
                    }
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer border ${
                      selectedStudent.hidePhoto
                        ? 'bg-amber-100 text-amber-900 border-amber-300'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {selectedStudent.hidePhoto ? <EyeOff size={12} /> : <Eye size={12} />}
                    <span>
                      {selectedStudent.hidePhoto ? 'Foto Disembunyikan' : 'Foto Ditampilkan'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Form Ringkas Data Siswa Terpilih */}
            <div className="space-y-2.5">
              <div>
                <label
                  htmlFor="selected-student-name"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Nama Lengkap
                </label>
                <input
                  id="selected-student-name"
                  ref={nameInputRef}
                  type="text"
                  value={selectedStudent.name}
                  onChange={(e) =>
                    updateStudent(safeSelectedIndex, { name: e.target.value })
                  }
                  placeholder={`Nama lengkap siswa #${String(selectedStudent.number).padStart(2, '0')}`}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-[#17365D] focus:border-[#245A92] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="selected-student-role"
                    className="block text-[11px] font-bold text-slate-600 mb-1"
                  >
                    Peran (opsional)
                  </label>
                  <input
                    id="selected-student-role"
                    type="text"
                    value={selectedStudent.roleLabel ?? ''}
                    onChange={(e) =>
                      updateStudent(safeSelectedIndex, { roleLabel: e.target.value })
                    }
                    placeholder="Ketua Kelas / Seksi..."
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs focus:border-[#245A92] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="selected-student-ig"
                    className="block text-[11px] font-bold text-slate-600 mb-1"
                  >
                    Instagram
                  </label>
                  <input
                    id="selected-student-ig"
                    type="text"
                    value={selectedStudent.instagramHandle ?? ''}
                    onChange={(e) =>
                      updateStudent(safeSelectedIndex, { instagramHandle: e.target.value })
                    }
                    placeholder="@username"
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-mono focus:border-[#245A92] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="selected-student-bio"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  Bio Singkat / Cita-cita
                </label>
                <input
                  id="selected-student-bio"
                  type="text"
                  value={selectedStudent.bio ?? ''}
                  onChange={(e) => updateStudent(safeSelectedIndex, { bio: e.target.value })}
                  placeholder="Contoh: Hobi menggambar, bercita-cita jadi arsitek"
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#245A92] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="selected-student-photo-url"
                  className="block text-[11px] font-bold text-slate-600 mb-1"
                >
                  URL Foto Manual (opsional)
                </label>
                <input
                  id="selected-student-photo-url"
                  type="text"
                  value={selectedStudent.photoUrl ?? ''}
                  onChange={(e) =>
                    updateStudent(safeSelectedIndex, { photoUrl: e.target.value })
                  }
                  placeholder="/uploads/..."
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-mono text-slate-600 focus:border-[#245A92] focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Dialog Modals */}
      <PasteNamesDialog
        open={showPasteNames}
        onOpenChange={setShowPasteNames}
        pasteNamesText={pasteNamesText}
        onChangeText={setPasteNamesText}
        autoPublishPasted={autoPublishPasted}
        onChangeAutoPublish={setAutoPublishPasted}
        onApply={handleApplyPastedNames}
      />

      <BulkPhotoQueueDialog
        open={bulkQueue.length > 0}
        bulkQueue={bulkQueue}
        rejectedFiles={rejectedFiles}
        queueWarning={queueWarning}
        bulkProgress={bulkProgress}
        studentRows={studentRows}
        takenTargetMap={takenTargetMap}
        failedQueueCount={failedQueueCount}
        readyQueueCount={readyQueueCount}
        onDismissRejected={() => setRejectedFiles([])}
        onClearQueue={clearBulkQueue}
        onRemoveItem={(itemId) => {
          const target = bulkQueue.find((row) => row.id === itemId);
          if (target) URL.revokeObjectURL(target.previewUrl);
          setBulkQueue((prev) => prev.filter((row) => row.id !== itemId));
        }}
        onChangeTarget={handleChangeQueueTarget}
        onRunUpload={(retryOnly) => void handleRunBulkUpload(retryOnly)}
      />

      {/* Bilah Simpan Melayang saat ada perubahan */}
      {dirty && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-md sm:w-auto">
          <div className="flex items-center justify-between sm:justify-start gap-3 rounded-full bg-[#17365D] text-white pl-4 pr-2 py-2 shadow-xl border border-white/15">
            <span className="text-xs font-semibold truncate">
              Perubahan siswa belum disimpan
            </span>
            <button
              type="button"
              onClick={handleSaveManual}
              disabled={saving}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#F5A31A] text-[#17365D] px-4 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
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
