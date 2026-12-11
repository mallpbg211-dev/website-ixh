import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '../../lib/motion';

interface RevealProps {
  children: React.ReactNode;
  staggerIndex?: number;
  className?: string;
}

export function Reveal({ children, staggerIndex = 0, className = '' }: RevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const prefersReduced = usePrefersReducedMotion();
  const [visible, setVisible] = useState(prefersReduced);
  const [instant, setInstant] = useState(prefersReduced);

  useLayoutEffect(() => {
    if (prefersReduced) {
      setVisible(true);
      setInstant(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96 && rect.bottom > 0) {
      setVisible(true);
      setInstant(true);
    }
  }, [prefersReduced]);

  useEffect(() => {
    if (prefersReduced || visible) return;
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [prefersReduced, visible]);

  const cappedStep = Math.max(0, Math.min(7, staggerIndex));
  const staggerClass = instant || cappedStep === 0 ? '' : `ixh-stagger-${cappedStep}`;

  return (
    <div
      ref={ref}
      className={`${instant ? '' : 'ixh-reveal'} ${visible ? 'is-visible' : ''} ${staggerClass} ${className}`}
    >
      {children}
    </div>
  );
}
