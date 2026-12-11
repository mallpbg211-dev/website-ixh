import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { SiteSettings } from '../../lib/types';
import { IdentityCard, type IdentityCardSubject } from './IdentityCard';

interface IdentityCardDialogProps {
  items: IdentityCardSubject[];
  activeIndex: number | null;
  settings: SiteSettings;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
}

export default function IdentityCardDialog({
  items,
  activeIndex,
  settings,
  onClose,
  onChangeIndex,
}: IdentityCardDialogProps) {
  const [flipped, setFlipped] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const isOpen = activeIndex !== null && Boolean(items[activeIndex]);

  useEffect(() => {
    setFlipped(false);
  }, [activeIndex]);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 20);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowRight' && activeIndex !== null && items.length > 1) {
        e.preventDefault();
        onChangeIndex((activeIndex + 1) % items.length);
        return;
      }
      if (e.key === 'ArrowLeft' && activeIndex !== null && items.length > 1) {
        e.preventDefault();
        onChangeIndex((activeIndex - 1 + items.length) % items.length);
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href]:not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus();
    };
  }, [isOpen, activeIndex, items.length, onClose, onChangeIndex]);

  if (!isOpen || activeIndex === null) return null;
  const subject = items[activeIndex];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Kartu identitas: ${subject.name}`}
    >
      <div
        className="fixed inset-0 bg-[#0F2542]/88"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        ref={dialogRef}
        className="relative z-10 w-full max-w-lg flex flex-col items-center gap-4"
      >
        <div className="w-full max-w-[330px] flex items-center justify-between text-white">
          <p className="font-mono text-xs font-bold uppercase tracking-wider text-white/85">
            {items.length > 1 ? `${activeIndex + 1} / ${items.length}` : settings.className}
          </p>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Tutup kartu identitas"
            className="w-11 h-11 rounded-full bg-white/12 hover:bg-[#F5A31A] text-white hover:text-[#17365D] inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="w-full flex items-center justify-center gap-3 sm:gap-5">
          {items.length > 1 && (
            <button
              type="button"
              onClick={() => onChangeIndex((activeIndex - 1 + items.length) % items.length)}
              aria-label="Kartu sebelumnya"
              className="hidden sm:inline-flex w-11 h-11 rounded-full bg-white text-[#17365D] hover:bg-[#F5A31A] items-center justify-center transition-colors cursor-pointer shrink-0 ixh-shadow-card"
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
          )}

          <div className="flex-1 max-w-[330px]">
            <IdentityCard
              subject={subject}
              settings={settings}
              flipped={flipped}
              onToggleFlip={() => setFlipped((f) => !f)}
            />
          </div>

          {items.length > 1 && (
            <button
              type="button"
              onClick={() => onChangeIndex((activeIndex + 1) % items.length)}
              aria-label="Kartu berikutnya"
              className="hidden sm:inline-flex w-11 h-11 rounded-full bg-white text-[#17365D] hover:bg-[#F5A31A] items-center justify-center transition-colors cursor-pointer shrink-0 ixh-shadow-card"
            >
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          )}
        </div>

        {items.length > 1 && (
          <div className="flex sm:hidden items-center justify-center gap-4 w-full max-w-[330px]">
            <button
              type="button"
              onClick={() => onChangeIndex((activeIndex - 1 + items.length) % items.length)}
              className="flex-1 min-h-[44px] rounded-xl bg-white text-[#17365D] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ChevronLeft size={16} aria-hidden="true" />
              <span>Sebelumnya</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeIndex((activeIndex + 1) % items.length)}
              className="flex-1 min-h-[44px] rounded-xl bg-white text-[#17365D] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Berikutnya</span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
