import React, { useLayoutEffect, useRef, useState } from 'react';
import { m } from 'motion/react';
import { usePrefersReducedMotion } from '../../lib/motion';

interface RevealProps {
  children: React.ReactNode;
  staggerIndex?: number;
  className?: string;
}

export function Reveal({ children, staggerIndex = 0, className = '' }: RevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const prefersReduced = usePrefersReducedMotion();
  const [aboveFold, setAboveFold] = useState(prefersReduced);

  useLayoutEffect(() => {
    if (prefersReduced) {
      setAboveFold(true);
      return;
    }
    const el = ref.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96 && rect.bottom > 0) {
      setAboveFold(true);
    }
  }, [prefersReduced]);

  const cappedStep = Math.max(0, Math.min(7, staggerIndex));

  if (prefersReduced || aboveFold) {
    return (
      <div ref={ref} className={className}>
        {children}
      </div>
    );
  }

  return (
    <m.div
      ref={ref}
      className={className}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{
        duration: 0.45,
        delay: cappedStep * 0.055,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      {children}
    </m.div>
  );
}
