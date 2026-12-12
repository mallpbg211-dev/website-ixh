import React, { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { GalleryItemRecord } from '../../lib/types';
import { formatIndonesianDate } from '../../lib/cmsLogic';

interface GalleryLightboxProps {
  items: GalleryItemRecord[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex: (next: number) => void;
}

export function GalleryLightbox({
  items,
  activeIndex,
  onClose,
  onChangeIndex,
}: GalleryLightboxProps) {
  useEffect(() => {
    if (activeIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') onChangeIndex((activeIndex + 1) % items.length);
      if (e.key === 'ArrowLeft') onChangeIndex((activeIndex - 1 + items.length) % items.length);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, items.length, onClose, onChangeIndex]);

  if (activeIndex === null || !items[activeIndex]) return null;
  const item = items[activeIndex];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau foto: ${item.title || item.imageAlt || 'Galeri IX-H'}`}
    >
      <div className="fixed inset-0 bg-[#0F2542]/90 backdrop-blur-sm" onClick={onClose} />

      <div className="relative z-10 w-full max-w-4xl rounded-3xl bg-[#17365D] text-white overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="min-w-0">
            <p className="font-bold text-base truncate">{item.title || 'Dokumentasi IX-H'}</p>
            <p className="text-xs text-white/80">
              {[
                item.category,
                item.dateTaken ? formatIndonesianDate(item.dateTaken) : '',
                item.credit || '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup lightbox"
            className="w-11 h-11 rounded-full bg-white/10 hover:bg-[#F5A31A] hover:text-[#17365D] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="relative bg-[#0F2542] aspect-[16/10] flex items-center justify-center">
          <img
            src={item.imageUrl}
            alt={item.imageAlt}
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
          />

          {items.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => onChangeIndex((activeIndex - 1 + items.length) % items.length)}
                aria-label="Foto sebelumnya"
                className="absolute left-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/90 text-[#17365D] hover:bg-[#F5A31A] inline-flex items-center justify-center transition-colors cursor-pointer shadow-lg"
              >
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onChangeIndex((activeIndex + 1) % items.length)}
                aria-label="Foto berikutnya"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/90 text-[#17365D] hover:bg-[#F5A31A] inline-flex items-center justify-center transition-colors cursor-pointer shadow-lg"
              >
                <ChevronRight size={20} aria-hidden="true" />
              </button>
            </>
          )}
        </div>

        {item.caption && (
          <div className="px-6 py-4 text-sm text-white/90 leading-relaxed">
            {item.caption}
          </div>
        )}
      </div>
    </div>
  );
}
