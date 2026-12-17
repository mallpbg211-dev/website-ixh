import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertTriangle,
  Loader2,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { parsePastedStudentNames, type RejectedBulkFile } from '../../lib/studentBulkUpload';
import type { StudentRecord } from '../../lib/types';

export type QueueItemStatus = 'pending' | 'uploading' | 'done' | 'error';

export interface BulkQueueItem {
  id: string;
  file: File;
  previewUrl: string;
  targetIndex: number | null;
  matchReason: 'number' | 'name' | 'empty-slot' | 'unassigned' | 'manual';
  status: QueueItemStatus;
  errorMessage?: string;
}

interface PasteNamesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pasteNamesText: string;
  onChangeText: (val: string) => void;
  autoPublishPasted: boolean;
  onChangeAutoPublish: (val: boolean) => void;
  onApply: () => void;
}

export function PasteNamesDialog({
  open,
  onOpenChange,
  pasteNamesText,
  onChangeText,
  autoPublishPasted,
  onChangeAutoPublish,
  onApply,
}: PasteNamesDialogProps) {
  const parsedCount = parsePastedStudentNames(pasteNamesText).length;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#0F2542]/55 backdrop-blur-[1px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-white p-5 sm:p-6 text-[#17365D] shadow-2xl border border-slate-200 focus:outline-none">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-base font-extrabold text-[#17365D]">
                Tempel Daftar Nama Siswa
              </Dialog.Title>
              <Dialog.Description className="text-xs text-slate-600 mt-1">
                Salin kolom nama dari Excel, Google Sheets, atau WhatsApp (maks. 32 baris). Nomor urut di awal baris dibersihkan otomatis.
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Tutup panel tempel nama"
              className="min-w-[36px] min-h-[36px] rounded-full bg-slate-100 hover:bg-slate-200 text-[#17365D] inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <X size={16} />
            </Dialog.Close>
          </div>

          <div className="mt-4 space-y-3">
            <textarea
              rows={7}
              value={pasteNamesText}
              onChange={(e) => onChangeText(e.target.value)}
              placeholder={'1. Ahmad Fauzan\n2. Aisyah Putri\n3. Bagas Pratama\n...'}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 p-3 text-xs font-medium text-[#17365D] focus:bg-white focus:outline-none focus:border-[#245A92]"
            />

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#17365D] cursor-pointer">
              <input
                type="checkbox"
                checked={autoPublishPasted}
                onChange={(e) => onChangeAutoPublish(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Sekaligus tandai &ldquo;Tampil&rdquo; di website publik</span>
            </label>
          </div>

          <div className="mt-5 flex items-center justify-end gap-2">
            <Dialog.Close className="min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">
              Batal
            </Dialog.Close>
            <button
              type="button"
              onClick={onApply}
              className="min-h-[40px] rounded-full bg-[#17365D] hover:bg-[#1E477A] text-white px-5 py-2 text-xs font-bold cursor-pointer"
            >
              Terapkan ({parsedCount} nama)
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface BulkPhotoQueueDialogProps {
  open: boolean;
  bulkQueue: BulkQueueItem[];
  rejectedFiles: RejectedBulkFile[];
  queueWarning: string | null;
  bulkProgress: { current: number; total: number } | null;
  studentRows: StudentRecord[];
  takenTargetMap: Map<number, string>;
  failedQueueCount: number;
  readyQueueCount: number;
  onDismissRejected: () => void;
  onClearQueue: () => void;
  onRemoveItem: (itemId: string) => void;
  onChangeTarget: (itemId: string, nextVal: string) => void;
  onRunUpload: (retryFailedOnly: boolean) => void;
}

export function BulkPhotoQueueDialog({
  open,
  bulkQueue,
  rejectedFiles,
  queueWarning,
  bulkProgress,
  studentRows,
  takenTargetMap,
  failedQueueCount,
  readyQueueCount,
  onDismissRejected,
  onClearQueue,
  onRemoveItem,
  onChangeTarget,
  onRunUpload,
}: BulkPhotoQueueDialogProps) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && bulkProgress === null) {
          onClearQueue();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#0F2542]/55 backdrop-blur-[1px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-1.5rem)] max-w-3xl max-h-[88dvh] -translate-x-1/2 -translate-y-1/2 rounded-3xl bg-white p-5 sm:p-6 text-[#17365D] shadow-2xl border border-slate-200 flex flex-col focus:outline-none">
          <div className="flex flex-wrap items-start justify-between gap-3 shrink-0">
            <div>
              <Dialog.Title className="text-base font-extrabold text-[#17365D]">
                Antrean Unggah Foto Massal ({bulkQueue.length} foto)
              </Dialog.Title>
              <Dialog.Description className="text-xs text-slate-600 mt-1">
                Cocok otomatis dari nomor absen/nama berkas (mis. <code className="bg-slate-100 px-1 rounded">01.jpg</code>). Pastikan setiap siswa hanya menerima 1 foto.
              </Dialog.Description>
            </div>
            <button
              type="button"
              onClick={onClearQueue}
              disabled={bulkProgress !== null}
              aria-label="Tutup antrean unggah foto"
              className="min-w-[36px] min-h-[36px] rounded-full bg-slate-100 hover:bg-slate-200 text-[#17365D] inline-flex items-center justify-center cursor-pointer disabled:opacity-40"
            >
              <X size={16} />
            </button>
          </div>

          {rejectedFiles.length > 0 && (
            <div
              role="alert"
              className="mt-3 rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 space-y-1.5 shrink-0"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 font-bold">
                  <AlertTriangle size={14} className="text-amber-700 shrink-0" />
                  <span>{rejectedFiles.length} berkas ditolak:</span>
                </div>
                <button
                  type="button"
                  onClick={onDismissRejected}
                  className="text-amber-800 hover:underline font-semibold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
              <ul className="list-disc pl-5 space-y-0.5 max-h-20 overflow-y-auto">
                {rejectedFiles.map((rf, i) => (
                  <li key={`${rf.filename}-${i}`}>
                    <span className="font-mono font-semibold">{rf.filename}</span> — {rf.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {queueWarning && (
            <div
              role="alert"
              className="mt-3 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-xs font-semibold text-amber-900 shrink-0"
            >
              {queueWarning}
            </div>
          )}

          <div className="mt-4 flex-1 min-h-0 overflow-y-auto pr-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                      onChange={(e) => onChangeTarget(item.id, e.target.value)}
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
                    onClick={() => onRemoveItem(item.id)}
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

          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClearQueue}
              disabled={bulkProgress !== null}
              className="min-h-[40px] rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              Tutup Antrean
            </button>
            {failedQueueCount > 0 && bulkProgress === null && (
              <button
                type="button"
                onClick={() => onRunUpload(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 text-xs font-bold cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Coba Ulang Gagal ({failedQueueCount})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onRunUpload(false)}
              disabled={bulkProgress !== null || readyQueueCount === 0}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-full bg-[#F5A31A] hover:bg-[#e59612] text-[#17365D] px-5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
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
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
