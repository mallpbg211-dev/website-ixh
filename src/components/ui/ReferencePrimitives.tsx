import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronRight, Home } from 'lucide-react';
import { AppLink } from '../../lib/router';
import { OptimizedHeroImage } from '../BrandMark';
import { BlurText } from './BlurText';

interface EyebrowHeadingProps {
  eyebrow: string;
  icon?: React.ReactNode;
  lead: string;
  highlight?: string;
  tail?: string;
  align?: 'left' | 'center';
  dark?: boolean;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
}

export function EyebrowHeading({
  eyebrow,
  icon,
  lead,
  highlight,
  tail,
  align = 'left',
  dark = false,
  as: Tag = 'h2',
  className = '',
}: EyebrowHeadingProps) {
  const alignClass = align === 'center' ? 'text-center items-center' : 'text-left items-start';
  const accentTextClass = dark ? 'text-[#F5A31A]' : 'text-[#245A92]';
  return (
    <div className={`flex flex-col ${alignClass} ${className}`}>
      <span className={`inline-flex items-center gap-2 text-xs sm:text-[13px] font-bold uppercase tracking-[0.08em] mb-1.5 sm:mb-2.5 ${accentTextClass}`}>
        {icon && <span aria-hidden="true" className="inline-flex">{icon}</span>}
        <span>{eyebrow}</span>
      </span>
      <Tag
        className={`text-2xl sm:text-4xl lg:text-[2.65rem] font-extrabold leading-[1.15] tracking-tight ${
          dark ? 'text-white' : 'text-[#17365D]'
        }`}
      >
        <BlurText text={lead} />
        {highlight && (
          <>
            {' '}
            <BlurText text={highlight} wordClassName={accentTextClass} />
          </>
        )}
        {tail ? (
          <>
            {' '}
            <BlurText text={tail} />
          </>
        ) : null}
      </Tag>
    </div>
  );
}

interface PillButtonProps {
  href?: string;
  onClick?: () => void;
  type?: 'button' | 'submit';
  variant?: 'amber' | 'white' | 'navy' | 'outline';
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  showArrow?: boolean;
}

export function PillButton({
  href,
  onClick,
  type = 'button',
  variant = 'amber',
  children,
  className = '',
  disabled = false,
  showArrow = false,
}: PillButtonProps) {
  const base =
    'group inline-flex items-center justify-center gap-2 sm:gap-2.5 rounded-full min-h-[44px] sm:min-h-[48px] px-5 sm:px-7 text-xs sm:text-[13px] font-bold uppercase tracking-[0.08em] whitespace-nowrap shrink-0 transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245A92] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed';

  const variants: Record<NonNullable<PillButtonProps['variant']>, string> = {
    amber:
      'bg-[#F5A31A] text-[#17365D] hover:bg-[#e5940d] active:bg-[#d6890a] hover:-translate-y-0.5 active:translate-y-px shadow-sm',
    white:
      'bg-white text-[#17365D] hover:bg-[#EAF1F8] active:bg-[#dce7f3] hover:-translate-y-0.5 active:translate-y-px shadow-sm',
    navy:
      'bg-[#17365D] text-white hover:bg-[#0F2542] active:bg-[#09182c] hover:-translate-y-0.5 active:translate-y-px shadow-sm focus-visible:outline-[#F5A31A]',
    outline:
      'bg-transparent border border-[#17365D]/35 text-[#17365D] hover:border-[#17365D] hover:bg-[#EAF1F8]/70 active:bg-[#EAF1F8] active:translate-y-px',
  };

  const inner = (
    <>
      <span className="inline-flex items-center justify-center gap-2.5">{children}</span>
      {showArrow && (
        <ArrowRight
          size={16}
          aria-hidden="true"
          className="transition-transform duration-200 group-hover:translate-x-1"
        />
      )}
    </>
  );

  if (href) {
    return (
      <AppLink href={href} className={`${base} ${variants[variant]} ${className}`}>
        {inner}
      </AppLink>
    );
  }

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`${base} ${variants[variant]} ${className}`}
    >
      {inner}
    </button>
  );
}

interface InnerPageBannerProps {
  title: string;
  subtitle?: string;
  breadcrumbs: Array<{ label: string; href?: string }>;
  backgroundImage?: string;
}

export function InnerPageBanner({
  title,
  subtitle,
  breadcrumbs,
  backgroundImage,
}: InnerPageBannerProps) {
  return (
    <section className="relative overflow-hidden bg-[#17365D] min-h-[128px] sm:min-h-[184px] flex items-center">
      {backgroundImage && (
        <OptimizedHeroImage
          src={backgroundImage}
          alt=""
          ariaHidden
          className="absolute inset-0 w-full h-full object-cover object-center opacity-35"
        />
      )}
      <div className="ixh-banner-overlay absolute inset-0" aria-hidden="true" />
      <div className="relative z-10 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-12 py-5 sm:py-8">
        <nav aria-label="Breadcrumb" className="mb-1.5 sm:mb-2.5">
          <ol className="flex flex-wrap items-center gap-2 text-xs font-medium text-white/90">
            <li>
              <AppLink
                href="/"
                className="inline-flex items-center gap-1.5 hover:text-[#F5A31A] transition-colors rounded focus-visible:outline-[#F5A31A]"
              >
                <Home size={14} aria-hidden="true" />
                <span>Beranda</span>
              </AppLink>
            </li>
            {breadcrumbs.map((crumb, idx) => (
              <li key={idx} className="inline-flex items-center gap-2">
                <ChevronRight size={14} aria-hidden="true" className="text-white/70" />
                {crumb.href ? (
                  <AppLink href={crumb.href} className="hover:text-[#F5A31A] transition-colors rounded focus-visible:outline-[#F5A31A]">
                    {crumb.label}
                  </AppLink>
                ) : (
                  <span className="text-[#F5A31A] font-semibold" aria-current="page">
                    {crumb.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>

        <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1.5 sm:mt-2 text-xs sm:text-[15px] text-white/85 max-w-2xl leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
    </section>
  );
}

export function CountUpNumber({ target }: { target: number }) {
  const [display, setDisplay] = useState(target);
  const ref = useRef<HTMLSpanElement | null>(null);
  const hasAnimated = useRef(false);

  useEffect(() => {
    setDisplay(target);
  }, [target]);

  useEffect(() => {
    const el = ref.current;
    if (!el || hasAnimated.current || target <= 0) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplay(target);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !hasAnimated.current) {
          hasAnimated.current = true;
          const duration = 700;
          const start = performance.now();
          const tick = (now: number) => {
            const elapsed = now - start;
            const progress = Math.min(1, elapsed / duration);
            const eased = 1 - Math.pow(1 - progress, 3);
            setDisplay(Math.round(eased * target));
            if (progress < 1) {
              requestAnimationFrame(tick);
            }
          };
          requestAnimationFrame(tick);
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [target]);

  return (
    <span ref={ref} className="tabular-nums">
      {display}
    </span>
  );
}
