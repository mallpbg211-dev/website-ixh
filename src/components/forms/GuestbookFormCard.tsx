import React, { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { usePrefersReducedMotion } from '../../lib/motion';
import { PillButton } from '../ui/ReferencePrimitives';

const CONFETTI_SLOTS = [
  'ixh-cf-0 bg-[#17365D]',
  'ixh-cf-1 bg-[#3978B9]',
  'ixh-cf-2 bg-[#F5A31A]',
  'ixh-cf-3 bg-white',
  'ixh-cf-4 bg-[#17365D]',
  'ixh-cf-5 bg-[#3978B9]',
  'ixh-cf-6 bg-[#F5A31A]',
  'ixh-cf-7 bg-[#17365D]',
  'ixh-cf-0 bg-[#3978B9]',
  'ixh-cf-2 bg-white',
  'ixh-cf-4 bg-[#F5A31A]',
  'ixh-cf-6 bg-[#3978B9]',
];

interface GuestbookFormCardProps {
  compact?: boolean;
  onSubmitted?: () => void;
}

export function GuestbookFormCard({ compact = false, onSubmitted }: GuestbookFormCardProps) {
  const [senderName, setSenderName] = useState('');
  const [senderRole, setSenderRole] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);
  const prefersReduced = usePrefersReducedMotion();

  useEffect(() => {
    if (!showConfetti) return;
    const timer = window.setTimeout(() => setShowConfetti(false), 1250);
    return () => window.clearTimeout(timer);
  }, [showConfetti]);

  const nameInvalid = Boolean(error && senderName.trim().length < 2);
  const messageInvalid = Boolean(error && message.trim().length < 10);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (senderName.trim().length < 2) {
      setError('Nama pengirim minimal 2 karakter.');
      return;
    }
    if (message.trim().length < 10) {
      setError('Pesan minimal 10 karakter agar lebih bermakna.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/guestbook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: senderName.trim(),
          senderRole: senderRole.trim(),
          message: message.trim(),
          website,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Gagal mengirim pesan.');
      }
      setSuccessMessage(json.message || 'Pesanmu akan tampil setelah disetujui admin.');
      if (!prefersReduced) {
        setShowConfetti(true);
      }
      setSenderName('');
      setSenderRole('');
      setMessage('');
      onSubmitted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat mengirim pesan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative overflow-hidden rounded-[24px] sm:rounded-[28px] bg-[#0F2542] p-5 sm:p-8 text-white ixh-shadow-card">
      {showConfetti && !prefersReduced && (
        <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
          {CONFETTI_SLOTS.map((cls, i) => (
            <span key={i} className={`ixh-confetti-piece ${cls}`} />
          ))}
        </div>
      )}
      <h3 className="text-xl sm:text-2xl font-extrabold text-white leading-tight">
        Tulis Pesan di Buku Tamu
      </h3>
      <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-white/85 leading-relaxed">
        Tinggalkan kesan, doa, atau sapaan untuk kelas IX-H. Pesan akan ditinjau admin terlebih dahulu sebelum tampil ke publik.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 sm:mt-6 space-y-3.5 sm:space-y-4" noValidate>
        <div className="hidden" aria-hidden="true">
          <label htmlFor="gb-website-hp">Website</label>
          <input
            id="gb-website-hp"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>

        <div className={compact ? 'space-y-4' : 'grid grid-cols-1 sm:grid-cols-2 gap-4'}>
          <div>
            <label htmlFor="gb-name" className="block text-[13px] font-semibold text-white/95 tracking-[0.02em] mb-1.5">
              Nama lengkap *
            </label>
            <input
              id="gb-name"
              type="text"
              required
              aria-invalid={nameInvalid}
              aria-describedby={nameInvalid ? 'gb-form-error' : undefined}
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="Contoh: Alumni IX-H / Orang Tua"
              className="w-full min-h-[44px] rounded-2xl bg-white px-4 py-3 text-sm text-[#0F2542] placeholder:text-slate-500 border border-white/25 focus-visible:outline-2 focus-visible:outline-[#F5A31A]"
            />
          </div>

          <div>
            <label htmlFor="gb-role" className="block text-[13px] font-semibold text-white/95 tracking-[0.02em] mb-1.5">
              Peran atau asal (opsional)
            </label>
            <input
              id="gb-role"
              type="text"
              value={senderRole}
              onChange={(e) => setSenderRole(e.target.value)}
              placeholder="Contoh: Siswa, Guru, Alumni"
              className="w-full min-h-[44px] rounded-2xl bg-white px-4 py-3 text-sm text-[#0F2542] placeholder:text-slate-500 border border-white/25 focus-visible:outline-2 focus-visible:outline-[#F5A31A]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="gb-message" className="block text-[13px] font-semibold text-white/95 tracking-[0.02em] mb-1.5">
            Pesan atau kesan *
          </label>
          <textarea
            id="gb-message"
            required
            rows={compact ? 3 : 4}
            aria-invalid={messageInvalid}
            aria-describedby={messageInvalid ? 'gb-form-error' : undefined}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Tulis pesan positif atau kenangan bersama IX-H..."
            className="w-full rounded-2xl bg-white px-4 py-3 text-sm text-[#0F2542] placeholder:text-slate-500 border border-white/25 focus-visible:outline-2 focus-visible:outline-[#F5A31A] resize-y"
          />
        </div>

        {error && (
          <div
            id="gb-form-error"
            role="alert"
            className="rounded-2xl bg-red-950/90 border border-red-300/50 text-red-100 px-4 py-3 text-sm font-medium"
          >
            {error}
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="rounded-2xl bg-[#EAF1F8] text-[#17365D] px-4 py-3 text-sm font-semibold flex items-center gap-2.5"
          >
            <svg
              viewBox="0 0 24 24"
              className="w-5 h-5 shrink-0 text-[#245A92]"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
              <path d="M8 12.5l2.5 2.5 5.5-5.5" className="ixh-check-stroke" />
            </svg>
            <span>{successMessage}</span>
          </div>
        )}

        <div className="pt-1">
          <PillButton
            type="submit"
            variant="amber"
            disabled={submitting}
            showArrow={false}
            className="w-full sm:w-auto"
          >
            <Send size={15} aria-hidden="true" />
            <span>{submitting ? 'Mengirim...' : 'Kirim Pesan'}</span>
          </PillButton>
        </div>
      </form>
    </div>
  );
}
