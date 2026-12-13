import React, { useState } from 'react';

interface BrandMarkProps {
  variant?: 'light' | 'dark';
  compact?: boolean;
  size?: 'header' | 'footer' | 'compact';
  className?: string;
}

const LOGO_ASSETS = {
  fullLight: {
    png: '/assets/aistudio/logo-ix-h_71f5fb3d.png',
    webp256: '/assets/optimized/logo-ix-h-256.webp',
    webp512: '/assets/optimized/logo-ix-h-512.webp',
  },
  fullDark: {
    png: '/assets/aistudio/logo-ix-h-putih_bb19f797.png',
    webp256: '/assets/optimized/logo-ix-h-putih-256.webp',
    webp512: '/assets/optimized/logo-ix-h-putih-512.webp',
  },
  markLight: {
    png: '/assets/aistudio/logo-ix-h-lambang_96155259.png',
    webp256: '/assets/optimized/logo-ix-h-lambang-256.webp',
    webp512: '/assets/optimized/logo-ix-h-lambang-512.webp',
  },
  markDark: {
    png: '/assets/aistudio/logo-ix-h-lambang-putih_ee75d84b.png',
    webp256: '/assets/optimized/logo-ix-h-lambang-putih-256.webp',
    webp512: '/assets/optimized/logo-ix-h-lambang-putih-512.webp',
  },
} as const;

export const DEFAULT_HERO_CEREMONY_IMAGE =
  '/assets/aistudio/AABkmLe6JqpR6Jzc8elL4IbUs1udG1orE-KMjkbobPULcltkO7su-ntPakjaKff_tDxRJRXjzCJ0ChV5TeyaROkp5yI48eluRxzPUPW9rgI5japKawemUj_yv_zFVp45i7h4KEtx_1KZs0_736c3524.jpg';

export function BrandMark({
  variant = 'light',
  compact = false,
  size,
  className = '',
}: BrandMarkProps) {
  const isCompact = compact || size === 'compact';
  const effectiveSize = size ?? (compact ? 'compact' : 'header');
  const asset = isCompact
    ? variant === 'dark'
      ? LOGO_ASSETS.markDark
      : LOGO_ASSETS.markLight
    : variant === 'dark'
      ? LOGO_ASSETS.fullDark
      : LOGO_ASSETS.fullLight;

  const sizeClass =
    effectiveSize === 'compact'
      ? 'h-9 w-auto object-contain'
      : effectiveSize === 'footer'
        ? 'h-16 w-auto object-contain'
        : 'h-11 sm:h-14 w-auto object-contain';

  return (
    <span className={`inline-flex items-center select-none ${className}`}>
      <picture>
        <source
          type="image/webp"
          srcSet={`${asset.webp512} 512w, ${asset.webp256} 256w`}
          sizes={effectiveSize === 'compact' ? '72px' : effectiveSize === 'footer' ? '220px' : '192px'}
        />
        <img
          src={asset.png}
          alt="Logo resmi kelas IX-H SMPN 1 Bojongsari"
          width={1200}
          height={isCompact ? 865 : 1151}
          decoding="async"
          referrerPolicy="no-referrer"
          className={sizeClass}
        />
      </picture>
    </span>
  );
}

interface OptimizedHeroImageProps {
  src: string;
  alt: string;
  className?: string;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
  ariaHidden?: boolean;
}

export function OptimizedHeroImage({
  src,
  alt,
  className = '',
  loading = 'eager',
  fetchPriority = 'auto',
  ariaHidden,
}: OptimizedHeroImageProps) {
  const isDefaultHero = src === DEFAULT_HERO_CEREMONY_IMAGE;
  if (!isDefaultHero) {
    return (
      <img
        src={src}
        alt={alt}
        width={1280}
        height={960}
        loading={loading}
        decoding="async"
        fetchPriority={fetchPriority}
        aria-hidden={ariaHidden}
        referrerPolicy="no-referrer"
        className={className}
      />
    );
  }

  return (
    <picture className="contents">
      <source
        type="image/avif"
        srcSet="/assets/optimized/hero-ceremony-800.avif 800w, /assets/optimized/hero-ceremony-1280.avif 1280w"
        sizes="100vw"
      />
      <source
        type="image/webp"
        srcSet="/assets/optimized/hero-ceremony-800.webp 800w, /assets/optimized/hero-ceremony-1280.webp 1280w"
        sizes="100vw"
      />
      <img
        src={src}
        alt={alt}
        width={1280}
        height={960}
        loading={loading}
        decoding="async"
        fetchPriority={fetchPriority}
        aria-hidden={ariaHidden}
        referrerPolicy="no-referrer"
        className={className}
      />
    </picture>
  );
}

interface PhotoPlaceholderProps {
  label?: string;
  className?: string;
  aspectClassName?: string;
}

export function PhotoPlaceholder({
  label = 'Foto kelas belum tersedia',
  className = '',
  aspectClassName = 'aspect-[4/3]',
}: PhotoPlaceholderProps) {
  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-[#17365D]/[0.07] border border-[#17365D]/12 text-center p-4 ${aspectClassName} ${className}`}
      role="img"
      aria-label={label}
    >
      <div className="opacity-25 mb-2 pointer-events-none">
        <BrandMark compact />
      </div>
      <span className="text-xs font-medium text-[#17365D]/70 max-w-[18ch] leading-snug">
        {label}
      </span>
    </div>
  );
}

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  aspectClassName?: string;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackLabel = 'Foto kelas belum tersedia',
  aspectClassName = 'aspect-[4/3]',
  loading = 'lazy',
  fetchPriority = 'auto',
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <PhotoPlaceholder
        label={fallbackLabel}
        className={className}
        aspectClassName={aspectClassName}
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      width={1200}
      height={900}
      loading={loading}
      decoding="async"
      fetchPriority={fetchPriority}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}
