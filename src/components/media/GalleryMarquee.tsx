import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn } from 'lucide-react';
import type { GalleryItemRecord } from '../../lib/types';

interface GalleryMarqueeProps {
  items: GalleryItemRecord[];
  onSelect: (originalIndex: number) => void;
  maxItems?: number;
}

interface IndexedGalleryEntry {
  item: GalleryItemRecord;
  originalIndex: number;
}

const COLUMN_DURATIONS_SEC = [22, 30, 25] as const;
const COLUMN_DELAYS_SEC = [-4, -13, -8] as const;
const CARD_ASPECTS = ['aspect-[4/3]', 'aspect-[5/4]', 'aspect-[16/11]', 'aspect-[4/3]'] as const;

export function GalleryMarquee({ items, onSelect, maxItems }: GalleryMarqueeProps) {
  const uniqueEntries = useMemo<IndexedGalleryEntry[]>(() => {
    const slice = typeof maxItems === 'number' && maxItems > 0 ? items.slice(0, maxItems) : items;
    return slice.map((item, idx) => ({ item, originalIndex: idx }));
  }, [items, maxItems]);

  const [colCount, setColCount] = useState<number>(() => {
    if (typeof window === 'undefined') return 3;
    if (window.innerWidth >= 1024) return 3;
    return 2;
  });

  const [prefersReduced, setPrefersReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : !document.hidden,
  );
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const lgMq = window.matchMedia('(min-width: 1024px)');
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');

    const syncCols = () => {
      if (lgMq.matches) setColCount(3);
      else setColCount(2);
    };
    const syncMotion = () => setPrefersReduced(motionMq.matches);

    syncCols();
    syncMotion();

    lgMq.addEventListener('change', syncCols);
    motionMq.addEventListener('change', syncMotion);
    return () => {
      lgMq.removeEventListener('change', syncCols);
      motionMq.removeEventListener('change', syncMotion);
    };
  }, [uniqueEntries.length]);

  useEffect(() => {
    const onVisibility = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        setInView(Boolean(entries[0]?.isIntersecting));
      },
      { rootMargin: '80px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [prefersReduced]);

  const columns = useMemo(() => {
    const cols: IndexedGalleryEntry[][] = Array.from({ length: colCount }, () => []);
    if (uniqueEntries.length === 0) return cols;

    // Bagi foto ke kolom secara bergilir; ulangi siklus bila total foto lebih sedikit dari jumlah kolom
    const minNeeded = Math.max(uniqueEntries.length, colCount);
    for (let i = 0; i < minNeeded; i += 1) {
      const entry = uniqueEntries[i % uniqueEntries.length];
      cols[i % colCount].push(entry);
    }

    // Pastikan setengah pertama (Half A) cukup tinggi untuk menutup viewport sebelum diduplikasi
    return cols.map((colItems) => {
      const minCards = 4;
      const expanded: IndexedGalleryEntry[] = [];
      while (expanded.length < minCards) {
        expanded.push(...colItems);
      }
      return expanded;
    });
  }, [uniqueEntries, colCount]);

  if (uniqueEntries.length === 0) return null;

  if (prefersReduced) {
    return (
      <div
        ref={containerRef}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
        aria-label="Galeri foto kelas IX-H"
      >
        {uniqueEntries.map(({ item, originalIndex }) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(originalIndex)}
            aria-label={`Buka foto ${item.title || item.imageAlt || 'galeri'}`}
            className="group relative overflow-hidden rounded-[22px] border border-white/10 bg-[#132c4d] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F5A31A]"
          >
            <div className="aspect-[4/3] w-full overflow-hidden">
              <img
                src={item.imageUrl}
                alt={item.imageAlt}
                width={1200}
                height={900}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </button>
        ))}
      </div>
    );
  }

  const isPaused = !inView || !tabVisible;

  const renderCard = (entry: IndexedGalleryEntry, cardIdx: number, isClone: boolean) => {
    const aspectClass = CARD_ASPECTS[entry.originalIndex % CARD_ASPECTS.length];
    return (
      <button
        key={`${isClone ? 'b' : 'a'}-${entry.item.id}-${cardIdx}`}
        type="button"
        tabIndex={isClone ? -1 : 0}
        onClick={() => onSelect(entry.originalIndex)}
        aria-label={isClone ? undefined : `Buka foto ${entry.item.title || entry.item.imageAlt || 'galeri'}`}
        className="group relative w-full overflow-hidden rounded-[24px] border border-white/12 bg-[#132c4d] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F5A31A]"
      >
        <div className={`relative w-full ${aspectClass} overflow-hidden`}>
          <img
            src={entry.item.imageUrl}
            alt={isClone ? '' : entry.item.imageAlt}
            width={1200}
            height={900}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 right-3 w-10 h-10 rounded-full bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 shadow-md"
          >
            <ZoomIn size={18} />
          </span>
        </div>
      </button>
    );
  };

  return (
    <div
      ref={containerRef}
      className={`ixh-marquee-viewport relative h-[540px] sm:h-[640px] lg:h-[720px] overflow-hidden ${
        isPaused ? 'is-paused' : ''
      }`}
      aria-label="Galeri foto berjalan ke atas"
    >
      <div
        className={`grid gap-5 h-full ${
          colCount === 2 ? 'grid-cols-2' : 'grid-cols-3'
        }`}
      >
        {columns.map((halfA, colIdx) => {
          const duration = COLUMN_DURATIONS_SEC[colIdx % COLUMN_DURATIONS_SEC.length];
          const delay = COLUMN_DELAYS_SEC[colIdx % COLUMN_DELAYS_SEC.length];
          return (
            <div key={colIdx} className="overflow-hidden h-full">
              <div
                className="ixh-marquee-track flex flex-col"
                style={
                  {
                    '--ixh-marquee-duration': `${duration}s`,
                    '--ixh-marquee-delay': `${delay}s`,
                  } as React.CSSProperties
                }
              >
                <div className="flex flex-col gap-5 pb-5">
                  {halfA.map((entry, idx) => renderCard(entry, idx, false))}
                </div>
                <div className="flex flex-col gap-5 pb-5" aria-hidden="true">
                  {halfA.map((entry, idx) => renderCard(entry, idx, true))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
