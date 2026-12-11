import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MOTTO_TIMING,
  computeCommonWordPrefix,
  splitGraphemes,
  useInView,
  usePageVisibility,
  usePrefersReducedMotion,
} from '../../lib/motion';

const seenIntroMemory = new Set<string>();

function readIntroSeen(sessionKey: string): boolean {
  if (seenIntroMemory.has(sessionKey)) return true;
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(sessionKey) === '1';
  } catch {
    return false;
  }
}

function markIntroSeen(sessionKey: string): void {
  seenIntroMemory.add(sessionKey);
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(sessionKey, '1');
  } catch {
    // abaikan bila sessionStorage dibatasi
  }
}

interface MottoSwapProps {
  line1: string;
  line2: string;
  variant: 'dark' | 'light';
  enabled?: boolean;
  sessionKey: string;
  forceSkipIntro?: boolean;
  onIntroDone?: () => void;
  prefixClassName?: string;
  suffixClassName?: string;
  className?: string;
}

type MottoPhase = 'intro-wait' | 'intro-type' | 'hold' | 'deleting' | 'gap' | 'typing-suffix';

export function MottoSwap({
  line1,
  line2,
  variant,
  enabled = true,
  sessionKey,
  forceSkipIntro = false,
  onIntroDone,
  className = '',
}: MottoSwapProps) {
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(containerRef, { threshold: 0.1 });
  const pageVisible = usePageVisibility();
  const prefersReduced = usePrefersReducedMotion();

  const parsed = useMemo(() => computeCommonWordPrefix(line1, line2), [line1, line2]);

  const prefixChars = useMemo(() => splitGraphemes(parsed.prefix), [parsed.prefix]);
  const suffix1Chars = useMemo(() => splitGraphemes(parsed.suffix1), [parsed.suffix1]);
  const suffix2Chars = useMemo(() => splitGraphemes(parsed.suffix2), [parsed.suffix2]);
  const fullLine1Text = parsed.hasPrefix ? `${parsed.prefix} ${parsed.suffix1}` : parsed.suffix1;
  const fullLine1Chars = useMemo(() => splitGraphemes(fullLine1Text), [fullLine1Text]);

  const animate = enabled && !prefersReduced && !parsed.isEmpty;
  const initialSeen = !animate || forceSkipIntro || readIntroSeen(sessionKey);

  const [phase, setPhase] = useState<MottoPhase>(() => (initialSeen ? 'hold' : 'intro-wait'));
  const [introIndex, setIntroIndex] = useState<number>(() =>
    initialSeen ? fullLine1Chars.length : 0,
  );
  const [activeSuffixIdx, setActiveSuffixIdx] = useState<0 | 1>(0);
  const [suffixLen, setSuffixLen] = useState<number>(() => suffix1Chars.length);
  const [inverted, setInverted] = useState(false);

  const onIntroDoneRef = useRef(onIntroDone);
  onIntroDoneRef.current = onIntroDone;
  const introSignaledRef = useRef(initialSeen);

  useEffect(() => {
    const already = !animate || forceSkipIntro || readIntroSeen(sessionKey);
    if (already) {
      setPhase('hold');
      setIntroIndex(fullLine1Chars.length);
      setActiveSuffixIdx(0);
      setSuffixLen(suffix1Chars.length);
      setInverted(false);
      if (!introSignaledRef.current) {
        introSignaledRef.current = true;
        onIntroDoneRef.current?.();
      } else {
        onIntroDoneRef.current?.();
      }
    } else {
      introSignaledRef.current = false;
      setPhase('intro-wait');
      setIntroIndex(0);
      setActiveSuffixIdx(0);
      setSuffixLen(suffix1Chars.length);
      setInverted(false);
    }
  }, [animate, forceSkipIntro, sessionKey, fullLine1Chars.length, suffix1Chars.length]);

  useEffect(() => {
    if (!animate || !inView || !pageVisible) return;

    const currentTargetChars = activeSuffixIdx === 0 ? suffix1Chars : suffix2Chars;
    let delay: number = MOTTO_TIMING.holdMs;

    if (phase === 'intro-wait') {
      delay = MOTTO_TIMING.introDelayMs;
    } else if (phase === 'intro-type') {
      delay = MOTTO_TIMING.typeMs;
    } else if (phase === 'hold') {
      delay = MOTTO_TIMING.holdMs;
    } else if (phase === 'deleting') {
      delay = MOTTO_TIMING.deleteMs;
    } else if (phase === 'gap') {
      delay = MOTTO_TIMING.swapGapMs;
    } else if (phase === 'typing-suffix') {
      delay = MOTTO_TIMING.typeMs;
    }

    const timer = window.setTimeout(() => {
      if (phase === 'intro-wait') {
        setPhase('intro-type');
        setIntroIndex(1);
        return;
      }

      if (phase === 'intro-type') {
        if (introIndex < fullLine1Chars.length) {
          setIntroIndex((c) => c + 1);
        } else {
          markIntroSeen(sessionKey);
          if (!introSignaledRef.current) {
            introSignaledRef.current = true;
            onIntroDoneRef.current?.();
          }
          setActiveSuffixIdx(0);
          setSuffixLen(suffix1Chars.length);
          setPhase('hold');
        }
        return;
      }

      if (phase === 'hold') {
        setPhase('deleting');
        return;
      }

      if (phase === 'deleting') {
        if (suffixLen > 0) {
          setSuffixLen((n) => Math.max(0, n - 1));
        } else {
          setPhase('gap');
        }
        return;
      }

      if (phase === 'gap') {
        const nextIdx: 0 | 1 = activeSuffixIdx === 0 ? 1 : 0;
        setActiveSuffixIdx(nextIdx);
        setInverted((prev) => !prev);
        setSuffixLen(0);
        setPhase('typing-suffix');
        return;
      }

      if (phase === 'typing-suffix') {
        if (suffixLen < currentTargetChars.length) {
          setSuffixLen((n) => n + 1);
        } else {
          setPhase('hold');
        }
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [
    animate,
    inView,
    pageVisible,
    phase,
    introIndex,
    activeSuffixIdx,
    suffixLen,
    fullLine1Chars.length,
    suffix1Chars,
    suffix2Chars,
    sessionKey,
  ]);

  if (parsed.isEmpty) return null;

  const basePrefixColor = variant === 'dark' ? 'text-white' : 'text-[#17365D]';
  const baseSuffixColor = variant === 'dark' ? 'text-[#F5A31A]' : 'text-[#9A5500]';
  const prefixColorClass = inverted ? baseSuffixColor : basePrefixColor;
  const suffixColorClass = inverted ? basePrefixColor : baseSuffixColor;

  if (!animate) {
    return (
      <span className={`inline-block ${className}`}>
        <span className={basePrefixColor}>{line1}</span>
        {line2 && <span className={`block mt-1 ${baseSuffixColor}`}>{line2}</span>}
      </span>
    );
  }

  let visiblePrefix = '';
  let visibleSuffix = '';
  let showSpaceBetween = false;

  if (phase === 'intro-wait' || phase === 'intro-type') {
    const sliced = fullLine1Chars.slice(0, introIndex);
    if (parsed.hasPrefix) {
      const pCount = prefixChars.length;
      visiblePrefix = sliced.slice(0, pCount).join('');
      if (sliced.length > pCount + 1) {
        showSpaceBetween = true;
        visibleSuffix = sliced.slice(pCount + 1).join('');
      } else if (sliced.length === pCount + 1) {
        showSpaceBetween = true;
      }
    } else {
      visibleSuffix = sliced.join('');
    }
  } else {
    visiblePrefix = parsed.prefix;
    showSpaceBetween = parsed.hasPrefix;
    const activeChars = activeSuffixIdx === 0 ? suffix1Chars : suffix2Chars;
    visibleSuffix = activeChars.slice(0, suffixLen).join('');
  }

  const showCursor = phase !== 'intro-wait';

  return (
    <span ref={containerRef} className={`inline-grid align-top ${className}`}>
      <span className="sr-only">{parsed.fullMotto}</span>

      {/* Cadangan ruang agar bebas layout shift saat mengetik dan berganti sufiks */}
      <span
        aria-hidden="true"
        className="col-start-1 row-start-1 invisible pointer-events-none select-none min-h-[2.25em] sm:min-h-[1.2em]"
      >
        {parsed.longestLine}
        <span className="inline-block w-[3px] ml-1" />
      </span>

      <span aria-hidden="true" className="col-start-1 row-start-1">
        {visiblePrefix && (
          <span className={`transition-colors duration-300 ${prefixColorClass}`}>
            {visiblePrefix}
          </span>
        )}
        {showSpaceBetween && ' '}
        {visibleSuffix && (
          <span className={`transition-colors duration-300 ${suffixColorClass}`}>
            {visibleSuffix}
          </span>
        )}
        {showCursor && (
          <span
            className="inline-block w-[3px] h-[0.88em] bg-[#F5A31A] ml-1 align-[-0.08em] ixh-cursor-blink"
            aria-hidden="true"
          />
        )}
      </span>
    </span>
  );
}
