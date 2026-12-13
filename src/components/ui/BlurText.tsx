import React, { useMemo } from 'react';
import { m } from 'motion/react';
import { usePrefersReducedMotion } from '../../lib/motion';

interface BlurTextProps {
  text: string;
  className?: string;
  wordClassName?: string;
  delayStep?: number;
  highlightTailWords?: number;
  highlightClassName?: string;
}

/**
 * Adapted from React Bits BlurText using motion/react.
 * Respects prefers-reduced-motion and avoids invisible-stuck content on short viewports.
 */
export function BlurText({
  text,
  className = '',
  wordClassName = '',
  delayStep = 0.045,
  highlightTailWords = 0,
  highlightClassName = '',
}: BlurTextProps) {
  const prefersReduced = usePrefersReducedMotion();
  const words = useMemo(() => text.trim().split(/\s+/).filter(Boolean), [text]);
  const highlightStart =
    highlightTailWords > 0 ? Math.max(0, words.length - highlightTailWords) : words.length;

  if (prefersReduced || words.length === 0) {
    return (
      <span className={className}>
        {words.map((word, idx) => (
          <React.Fragment key={`${word}-${idx}`}>
            <span className={idx >= highlightStart ? highlightClassName : wordClassName}>
              {word}
            </span>
            {idx < words.length - 1 ? ' ' : ''}
          </React.Fragment>
        ))}
      </span>
    );
  }

  return (
    <span className={className}>
      {words.map((word, idx) => {
        const cls = idx >= highlightStart ? highlightClassName : wordClassName;
        return (
          <React.Fragment key={`${word}-${idx}`}>
            <m.span
              className={`inline-block will-change-[transform,opacity,filter] ${cls}`}
              initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
              whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                duration: 0.42,
                delay: Math.min(idx, 10) * delayStep,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              {word}
            </m.span>
            {idx < words.length - 1 ? ' ' : ''}
          </React.Fragment>
        );
      })}
    </span>
  );
}
