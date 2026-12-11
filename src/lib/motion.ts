import { useEffect, useState, type RefObject } from 'react';
import type { EventRecord } from './types';

export const MOTTO_TIMING = {
  introDelayMs: 300,
  typeMs: 50,
  deleteMs: 30,
  holdMs: 2200,
  swapGapMs: 300,
  colorTransitionMs: 300,
} as const;

export interface CommonWordPrefixResult {
  prefix: string;
  suffix1: string;
  suffix2: string;
  hasPrefix: boolean;
  isEmpty: boolean;
  longestLine: string;
  fullMotto: string;
}

export function splitGraphemes(text: string): string[] {
  if (!text) return [];
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter('id', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

export function computeCommonWordPrefix(line1Raw: string, line2Raw: string): CommonWordPrefixResult {
  const line1 = (line1Raw ?? '').trim().replace(/\s+/g, ' ');
  const line2 = (line2Raw ?? '').trim().replace(/\s+/g, ' ');

  if (!line1 && !line2) {
    return {
      prefix: '',
      suffix1: '',
      suffix2: '',
      hasPrefix: false,
      isEmpty: true,
      longestLine: '',
      fullMotto: '',
    };
  }

  if (!line1 || !line2) {
    const only = line1 || line2;
    return {
      prefix: '',
      suffix1: line1 || only,
      suffix2: line2 || only,
      hasPrefix: false,
      isEmpty: false,
      longestLine: only,
      fullMotto: only,
    };
  }

  const words1 = line1.split(' ');
  const words2 = line2.split(' ');
  const minWords = Math.min(words1.length, words2.length);
  let commonCount = 0;

  while (commonCount < minWords && words1[commonCount] === words2[commonCount]) {
    commonCount += 1;
  }

  // Bila seluruh kata persis sama dan memiliki lebih dari 1 kata, biarkan sufiks kosong atau kata terakhir berganti
  if (commonCount === words1.length && commonCount === words2.length && commonCount > 1) {
    commonCount = words1.length - 1;
  }

  const prefix = commonCount > 0 ? words1.slice(0, commonCount).join(' ') : '';
  const suffix1 = words1.slice(commonCount).join(' ');
  const suffix2 = words2.slice(commonCount).join(' ');
  const longestLine = splitGraphemes(line1).length >= splitGraphemes(line2).length ? line1 : line2;

  return {
    prefix,
    suffix1: suffix1 || line1,
    suffix2: suffix2 || line2,
    hasPrefix: prefix.length > 0 && suffix1.length > 0 && suffix2.length > 0,
    isEmpty: false,
    longestLine,
    fullMotto: `${line1} ${line2}`.trim(),
  };
}

function getJakartaDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

function dateKeyToUtcMidnightMs(key: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  return Date.UTC(year, month, day);
}

export function computeDaysTogether(
  classStartDate?: string,
  now: Date = new Date(),
): number | null {
  const raw = (classStartDate ?? '').trim();
  if (!raw) return null;

  let startKey: string | null = null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    startKey = raw;
  } else {
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return null;
    startKey = getJakartaDateKey(parsed);
  }

  const startMs = dateKeyToUtcMidnightMs(startKey);
  const todayMs = dateKeyToUtcMidnightMs(getJakartaDateKey(now));
  if (startMs === null || todayMs === null) return null;

  const diffDays = Math.round((todayMs - startMs) / 86_400_000);
  if (diffDays < 0) return null;
  return diffDays + 1;
}

export interface NearestEventCountdown {
  id: string;
  title: string;
  label: string;
  startDate: string;
  daysLeft: number;
}

export function computeNearestEventCountdown(
  events: EventRecord[],
  now: Date = new Date(),
): NearestEventCountdown | null {
  const todayKey = getJakartaDateKey(now);
  const todayMs = dateKeyToUtcMidnightMs(todayKey);
  if (todayMs === null) return null;

  let best: NearestEventCountdown | null = null;

  for (const ev of events) {
    if (ev.publishStatus !== 'published' || ev.eventStatus !== 'scheduled') continue;
    const parsed = new Date(ev.startDate);
    if (Number.isNaN(parsed.getTime())) continue;

    const eventKey = /^\d{4}-\d{2}-\d{2}$/.test(ev.startDate.trim())
      ? ev.startDate.trim()
      : getJakartaDateKey(parsed);
    const eventMs = dateKeyToUtcMidnightMs(eventKey);
    if (eventMs === null) continue;

    const daysLeft = Math.round((eventMs - todayMs) / 86_400_000);
    if (daysLeft < 0) continue;

    const label =
      daysLeft === 0 ? 'Hari ini' : daysLeft === 1 ? 'Besok' : `${daysLeft} hari lagi`;

    if (!best || daysLeft < best.daysLeft) {
      best = {
        id: ev.id,
        title: ev.title,
        label,
        startDate: ev.startDate,
        daysLeft,
      };
    }
  }

  return best;
}

export function computeMonumentScrollProgress(
  rectTop: number,
  rectHeight: number,
  viewportHeight: number,
): number {
  if (viewportHeight <= 0 || rectHeight <= 0) return 0;
  const sectionCenter = rectTop + rectHeight * 0.5;
  const viewportCenter = viewportHeight * 0.5;
  const maxSpan = Math.max(240, viewportHeight * 0.65);
  const distance = Math.abs(sectionCenter - viewportCenter);
  const progress = 1 - Math.min(1, distance / maxSpan);
  return Math.max(0, Math.min(1, Number(progress.toFixed(3))));
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return reduced;
}

export function usePageVisibility(): boolean {
  const [visible, setVisible] = useState(() => {
    if (typeof document === 'undefined') return true;
    return !document.hidden;
  });

  useEffect(() => {
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  return visible;
}

export function useInView(
  ref: RefObject<Element | null>,
  options: { rootMargin?: string; threshold?: number; once?: boolean } = {},
): boolean {
  const { rootMargin = '0px', threshold = 0.05, once = false } = options;
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.some((e) => e.isIntersecting);
        if (hit) {
          setInView(true);
          if (once) observer.disconnect();
        } else if (!once) {
          setInView(false);
        }
      },
      { rootMargin, threshold },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, rootMargin, threshold, once]);

  return inView;
}
