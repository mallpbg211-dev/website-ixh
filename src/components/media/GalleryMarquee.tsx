import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn } from 'lucide-react';
import type { GalleryItemRecord } from '../../lib/types';
import { buildMarqueeColumns, getGalleryDisplayMode } from '../../lib/galleryLogic';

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
    const seen = new Set<string>();
    const out: IndexedGalleryEntry[] = [];
    slice.forEach((item, idx) => {
      const key = item.id || item.imageUrl;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ item, originalIndex: idx });
    });
    return out;
  }, [items, maxItems]);

  const mode = getGalleryDisplayMode(uniqueEntries.length);

  const [colCount, setColCount] = useState<number>(() => {
    if (typeof window === 'undefined') return 3;
    return window.innerWidth >= 1024 ? 3 : 2;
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
    const syncCols = () => setColCount(lgMq.matches ? 3 : 2);
    const syncMotion = () => setPrefersReduced(motionMq.matches);
    syncCols();
    syncMotion();
    lgMq.addEventListener('change', syncCols);
    motionMq.addEventListener('change', syncMotion);
    return () => {
      lgMq.removeEventListener('change', syncCols);
      motionMq.removeEventListener('change', syncMotion);
    };
  }, []);

  useEffect(() => {
    const onVisibility = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined' || mode !== 'marquee') return;
    const observer = new IntersectionObserver(
      (entries) => setInView(Boolean(entries[0]?.isIntersecting)),
      { rootMargin: '80px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [prefersReduced, mode]);

  const columns = useMemo(() => {
    if (mode !== 'marquee') return [];
    const distributed = buildMarqueeColumns(uniqueEntries, colCount);
    return distributed.map((colItems) => {
      const expanded: IndexedGalleryEntry[] = [...colItems];
      while (expanded.length < 4 && colItems.length > 0) {
        expanded.push(...colItems);
      }
      return expanded;
    });
  }, [uniqueEntries, colCount, mode]);

  if (mode === 'empty') return null;

  if (mode === 'single') {
    const { item, originalIndex } = uniqueEntries[0];
    return (
      <div className="max-w-3xl mx-auto">
        <button
          type="button"
          onClick={() => onSelect(originalIndex)}
          aria-label={`Buka foto ${item.title || item.imageAlt || 'galeri'}`}
          className="group w-full overflow-hidden rounded-[24px] border border-white/14 bg-[#132c4d] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F5A31A]"
        >
          <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#0F2542]">
            <img
              src={item.largeUrl || item.imageUrl}
              alt={item.imageAlt}
              width={1200}
              height={750}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-4 right-4 w-11 h-11 rounded-full bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center"
            >
              <ZoomIn size={18} />
            </span>
          </div>
          {(item.title || item.caption) && (
            <div className="p-5 sm:p-6">
              {item.category && (
                <span className="inline-block text-xs font-semibold text-[#F5A31A] tracking-[0.02em]">
                  {item.category}
                </span>
              )}
              {item.title && (
                <h3 className="mt-1 text-lg sm:text-xl font-bold text-white leading-snug">
                  {item.title}
                </h3>
              )}
              {item.caption && (
                <p className="mt-1.5 text-sm text-white/80 leading-relaxed">{item.caption}</p>
              )}
              {item.credit && (
                <p className="mt-2 text-xs text-white/65">Kredit: {item.credit}</p>
              )}
            </div>
          )}
        </button>
      </div>
    );
  }

  if (mode === 'grid' || prefersReduced) {
    const gridCols =
      uniqueEntries.length === 2
        ? 'grid-cols-1 sm:grid-cols-2 max-w-4xl mx-auto'
        : uniqueEntries.length === 4
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 max-w-4xl mx-auto'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

    return (
      <div
        ref={containerRef}
        className={`grid ${gridCols} gap-4 sm:gap-5`}
        aria-label="Galeri foto kelas IX-H"
      >
        {uniqueEntries.map(({ item, originalIndex }) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(originalIndex)}
            aria-label={`Buka foto ${item.title || item.imageAlt || 'galeri'}`}
            className="group relative overflow-hidden rounded-[22px] border border-white/12 bg-[#132c4d] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F5A31A] flex flex-col"
          >
            <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0F2542]">
              <img
                src={item.thumbUrl || item.imageUrl}
                alt={item.imageAlt}
                width={640}
                height={480}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3 right-3 w-10 h-10 rounded-full bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200"
              >
                <ZoomIn size={18} />
              </span>
            </div>
            {(item.title || item.caption) && (
              <div className="p-4">
                {item.title && (
                  <p className="text-sm font-bold text-white leading-snug line-clamp-1">
                    {item.title}
                  </p>
                )}
                {item.caption && (
                  <p className="mt-1 text-sm text-white/75 line-clamp-2 leading-snug">
                    {item.caption}
                  </p>
                )}
              </div>
            )}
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
        aria-label={
          isClone ? undefined : `Buka foto ${entry.item.title || entry.item.imageAlt || 'galeri'}`
        }
        className="group relative w-full overflow-hidden rounded-[20px] sm:rounded-[24px] border border-white/12 bg-[#132c4d] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F5A31A]"
      >
        <div className={`relative w-full ${aspectClass} overflow-hidden`}>
          <img
            src={entry.item.thumbUrl || entry.item.imageUrl}
            alt={isClone ? '' : entry.item.imageAlt}
            width={640}
            height={480}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3 right-3 w-10 h-10 rounded-full bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200"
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
      className={`ixh-marquee-viewport relative h-[430px] sm:h-[620px] lg:h-[700px] overflow-hidden -mx-1 px-1 sm:mx-0 sm:px-0 ${
        isPaused ? 'is-paused' : ''
      }`}
      aria-label="Galeri foto berjalan ke atas"
    >
      <div className={`grid gap-2.5 sm:gap-5 h-full ${colCount === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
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
                <div className="flex flex-col gap-2.5 sm:gap-5 pb-2.5 sm:pb-5">
                  {halfA.map((entry, idx) => renderCard(entry, idx, false))}
                </div>
                <div className="flex flex-col gap-2.5 sm:gap-5 pb-2.5 sm:pb-5" aria-hidden="true">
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
