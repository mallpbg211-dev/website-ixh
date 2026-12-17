import React, { useEffect, useState } from 'react';
import { Check, Link2, Share2 } from 'lucide-react';

interface ShareControlProps {
  title: string;
  url: string;
  variant?: 'bar' | 'compact';
  tone?: 'light' | 'dark';
  showSocialRow?: boolean;
  className?: string;
}

export function ShareControl({
  title,
  url,
  variant = 'compact',
  tone = 'light',
  showSocialRow = false,
  className = '',
}: ShareControlProps) {
  const [copied, setCopied] = useState(false);
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2200);
    return () => window.clearTimeout(t);
  }, [copied]);

  const encodedUrl = encodeURIComponent(url);
  const encodedText = encodeURIComponent(`${title} — ${url}`);
  const encodedTitle = encodeURIComponent(title);

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(url);
      } else {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
    } catch {
      // Abaikan bila clipboard tidak tersedia
    }
  };

  const handleNativeShare = async () => {
    if (!canNativeShare) return;
    try {
      await navigator.share({ title, url });
    } catch {
      // Pengguna membatalkan dialog bagikan perangkat
    }
  };

  const isDark = tone === 'dark';
  const copyBtnClass = isDark
    ? 'border border-white/20 bg-white/10 hover:bg-white/20 text-white focus-visible:outline-[#F5A31A]'
    : 'border border-slate-200 bg-white hover:bg-[#EAF1F8] text-[#17365D] focus-visible:outline-[#245A92]';
  const primaryWaClass = isDark
    ? 'bg-[#F5A31A] hover:bg-[#e5940d] text-[#17365D] focus-visible:outline-[#F5A31A]'
    : 'bg-[#17365D] hover:bg-[#245A92] text-white focus-visible:outline-[#245A92]';
  const secondarySocialClass = isDark
    ? 'bg-white/10 hover:bg-white/20 text-white focus-visible:outline-[#F5A31A]'
    : 'bg-[#EAF1F8] hover:bg-[#17365D] text-[#17365D] hover:text-white focus-visible:outline-[#245A92]';

  const extraLinks = showSocialRow
    ? [
        {
          name: 'Facebook',
          href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
        },
        {
          name: 'X',
          href: `https://x.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`,
        },
        {
          name: 'Telegram',
          href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`,
        },
      ]
    : [];

  return (
    <div
      className={`flex flex-wrap items-center gap-2 print:hidden ${
        variant === 'bar' ? 'py-3 border-y border-slate-200/80' : ''
      } ${className}`}
      aria-label={`Bagikan: ${title}`}
    >
      {variant === 'bar' && (
        <span className={`text-xs font-semibold mr-1 ${isDark ? 'text-white/80' : 'text-slate-600'}`}>
          Bagikan:
        </span>
      )}

      <a
        href={`https://wa.me/?text=${encodedText}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Bagikan ${title} lewat WhatsApp`}
        className={`inline-flex items-center justify-center min-h-[38px] px-3.5 rounded-full text-xs font-semibold transition-colors ${primaryWaClass}`}
      >
        WhatsApp
      </a>

      {extraLinks.map((item) => (
        <a
          key={item.name}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center justify-center min-h-[38px] px-3.5 rounded-full text-xs font-semibold transition-colors ${secondarySocialClass}`}
        >
          {item.name}
        </a>
      ))}

      <button
        type="button"
        onClick={() => void handleCopy()}
        aria-live="polite"
        className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${copyBtnClass}`}
      >
        {copied ? <Check size={14} aria-hidden="true" /> : <Link2 size={14} aria-hidden="true" />}
        <span>{copied ? 'Tautan disalin' : 'Salin tautan'}</span>
      </button>

      {canNativeShare && (
        <button
          type="button"
          onClick={() => void handleNativeShare()}
          className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${copyBtnClass}`}
        >
          <Share2 size={14} aria-hidden="true" />
          <span>Bagikan</span>
        </button>
      )}
    </div>
  );
}
