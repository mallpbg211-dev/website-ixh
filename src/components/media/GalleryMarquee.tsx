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

const COLUMN_DURATIONS_SEC = [38, 52, 44, 48] as const;
const COLUMN_DELAYS_SEC = [-5, -19, -11, -27] as const;
const CARD_ASPECTS = ['aspect-[4/3]', 'aspect-[4/5]', 'aspect-square', 'aspect-[16/11]'] as const;

export function GalleryMarquee({ items, onSelect, maxItems }: GalleryMarqueeProps) {
  const uniqueEntries = useMemo<IndexedGalleryEntry[]>(() => {
    const slice = typeof maxItems === 'number' && maxItems > 0 ? items.slice(0, maxItems) : items;
    return slice.map((item, idx) => ({ item, originalIndex: idx }));
  }, [items, maxItems]);

  const [colCount, setColCount] = useState<number>(() => {
    if (typeof window === 'undefined') return 4;
    if (window.innerWidth >= 1024) return 4;
    if (window.innerWidth >= 768) return 3;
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
    const mdMq = window.matchMedia('(min-width: 768px)');
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');

    const syncCols = () => {
      if (lgMq.matches) setColCount(uniqueEntries.length <= 3 ? 3 : 4);
      else if (mdMq.matches) setColCount(3);
      else setColCount(2);
    };
    const syncMotion = () => setPrefersReduced(motionMq.matches);

    syncCols();
    syncMotion();

    lgMq.addEventListener('change', syncCols);
    mdMq.addEventListener('change', syncCols);
    motionMq.addEventListener('change', syncMotion);
    return () => {
      lgMq.removeEventListener('change', syncCols);
      mdMq.removeEventListener('change', syncCols);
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
        className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4"
        aria-label="Galeri foto kelas IX-H"
      >
        {uniqueEntries.map(({ item, originalIndex }) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(originalIndex)}
            aria-label={`Buka foto ${item.title}`}
            className="group relative overflow-hidden rounded-[22px] border border-white/10 bg-[#132c4d] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F5A31A]"
          >
            <div className="aspect-[4/3] w-full overflow-hidden">
              <img
                src={item.imageUrl}
                alt={item.imageAlt}
                width={900}
                height={675}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="px-4 py-3">
              <p className="text-sm font-bold text-white truncate">{item.title}</p>
              <p className="text-[11px] font-mono text-white/70 truncate">{item.category}</p>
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
        aria-label={isClone ? undefined : `Buka foto ${entry.item.title}`}
        className="group relative w-full overflow-hidden rounded-[22px] border border-white/12 bg-[#132c4d] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F5A31A]"
      >
        <div className={`relative w-full ${aspectClass} overflow-hidden`}>
          <img
            src={entry.item.imageUrl}
            alt={isClone ? '' : entry.item.imageAlt}
            width={900}
            height={675}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0F2542]/90 via-[#0F2542]/45 to-transparent p-3.5 pt-8">
            <p className="text-xs sm:text-sm font-bold text-white truncate">{entry.item.title}</p>
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#F5A31A] truncate mt-0.5">
              {entry.item.category}
            </p>
          </div>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 right-3 w-9 h-9 rounded-full bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200"
          >
            <ZoomIn size={16} />
          </span>
        </div>
      </button>
    );
  };

  return (
    <div
      ref={containerRef}
      className={`ixh-marquee-viewport relative h-[520px] sm:h-[580px] lg:h-[640px] overflow-hidden ${
        isPaused ? 'is-paused' : ''
      }`}
      aria-label="Galeri foto berjalan ke atas"
    >
      <div
        className={`grid gap-4 h-full ${
          colCount === 2 ? 'grid-cols-2' : colCount === 3 ? 'grid-cols-3' : 'grid-cols-4'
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
                <div className="flex flex-col gap-4 pb-4">
                  {halfA.map((entry, idx) => renderCard(entry, idx, false))}
                </div>
                <div className="flex flex-col gap-4 pb-4" aria-hidden="true">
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
