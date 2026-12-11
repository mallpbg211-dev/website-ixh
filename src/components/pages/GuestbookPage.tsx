import React from 'react';
import { MessageSquareQuote, ShieldCheck } from 'lucide-react';
import { formatIndonesianDate } from '../../lib/cmsLogic';
import type { PublicSitePayload } from '../../lib/types';
import { GuestbookFormCard } from '../forms/GuestbookFormCard';
import { EyebrowHeading, InnerPageBanner } from '../ui/ReferencePrimitives';

export function GuestbookPage({
  data,
  onRefresh,
}: {
  data: PublicSitePayload;
  onRefresh: () => void;
}) {
  const { settings, guestbook } = data;
  const heroPhoto = settings.heroSlides[0]?.imageUrl;

  return (
    <>
      <InnerPageBanner
        title="Buku Tamu IX-H"
        subtitle="Kirimkan sapaan, doa, atau kesan untuk keluarga besar kelas IX-H SMPN 1 Bojongsari."
        breadcrumbs={[{ label: 'Buku Tamu' }]}
        backgroundImage={heroPhoto}
      />

      <section className="py-16 lg:py-20 bg-[#EAF1F8]">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-6">
            <GuestbookFormCard onSubmitted={onRefresh} />
          </div>

          <div className="lg:col-span-6 space-y-6">
            {heroPhoto && (
              <div className="rounded-[28px] overflow-hidden ixh-shadow-card aspect-[16/10]">
                <img
                  src={heroPhoto}
                  alt={settings.heroSlides[0]?.imageAlt || 'SMPN 1 Bojongsari'}
                  width={1280}
                  height={800}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className="rounded-[28px] bg-white p-7 ixh-shadow-card">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-full bg-[#17365D] text-[#F5A31A] inline-flex items-center justify-center shrink-0">
                  <ShieldCheck size={22} aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-[#17365D]">
                    Kebijakan Moderasi Buku Tamu
                  </h2>
                  <p className="mt-2 text-sm text-[#334155] leading-relaxed">
                    Semua kiriman baru masuk ke antrean moderasi dan diperiksa terlebih dahulu oleh admin kelas IX-H untuk menjaga bahasa yang santun dan bebas spam sebelum ditampilkan kepada publik.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 lg:py-20 bg-white">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
          <div className="mb-10">
            <EyebrowHeading
              eyebrow="PESAN TERMODERASI"
              icon={<MessageSquareQuote size={15} />}
              lead="Pesan & Kesan"
              highlight="Pengunjung"
            />
          </div>

          {guestbook.length === 0 ? (
            <div className="rounded-[28px] bg-[#EAF1F8] p-10 text-center max-w-2xl mx-auto">
              <p className="font-bold text-[#17365D]">
                Belum ada pesan yang disetujui untuk ditampilkan.
              </p>
              <p className="mt-2 text-sm text-[#334155]">
                Jadilah yang pertama menulis pesan positif untuk kelas IX-H melalui formulir di atas.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {guestbook.map((msg) => {
                const initials = msg.senderName
                  .split(' ')
                  .slice(0, 2)
                  .map((w) => w[0]?.toUpperCase() || '')
                  .join('');
                return (
                  <article
                    key={msg.id}
                    className="rounded-[28px] bg-[#EAF1F8]/70 p-6 border border-[#17365D]/10 flex flex-col justify-between"
                  >
                    <p className="text-sm sm:text-base text-[#334155] leading-relaxed">
                      &ldquo;{msg.message}&rdquo;
                    </p>
                    <div className="mt-6 pt-4 border-t border-[#17365D]/10 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-[#17365D] text-[#F5A31A] text-xs font-bold inline-flex items-center justify-center shrink-0">
                          {initials || 'IX'}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[#17365D] truncate">
                            {msg.senderName}
                          </p>
                          <p className="text-xs text-slate-600 truncate">
                            {msg.senderRole || 'Pengunjung'}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] text-slate-600 shrink-0">
                        {formatIndonesianDate(msg.createdAt)}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
