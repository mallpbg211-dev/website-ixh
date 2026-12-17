import React, { useMemo, useState } from 'react';
import { ArrowRight, CalendarDays, MapPin, Users } from 'lucide-react';
import { formatIndonesianDate, formatShortBadgeDate } from '../../lib/cmsLogic';
import { AppLink } from '../../lib/router';
import type { PublicSitePayload } from '../../lib/types';
import { SafeImage } from '../BrandMark';
import { InnerPageBanner, PillButton } from '../ui/ReferencePrimitives';

export function EventsPage({ data }: { data: PublicSitePayload }) {
  const { settings, events } = data;
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');

  const now = Date.now();
  const upcoming = useMemo(
    () =>
      events.filter(
        (e) => e.eventStatus === 'scheduled' && new Date(e.startDate).getTime() >= now - 86_400_000,
      ),
    [events, now],
  );
  const past = useMemo(
    () =>
      events.filter(
        (e) => e.eventStatus !== 'scheduled' || new Date(e.startDate).getTime() < now - 86_400_000,
      ),
    [events, now],
  );

  const visible = tab === 'upcoming' ? upcoming : past;

  const statusLabel: Record<string, string> = {
    scheduled: 'Terjadwal',
    completed: 'Selesai',
    cancelled: 'Dibatalkan',
    postponed: 'Ditunda',
  };

  return (
    <>
      <InnerPageBanner
        title="Agenda & Acara IX-H"
        subtitle="Jadwal kegiatan yang akan datang serta arsip acara yang telah dilaksanakan oleh kelas IX-H."
        breadcrumbs={[{ label: 'Agenda' }]}
        backgroundImage={settings.pageBanners?.events || settings.heroSlides[0]?.imageUrl}
      />

      <section className="py-8 sm:py-14 lg:py-18 bg-white">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-12">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 mb-6 sm:mb-9">
            <button
              type="button"
              onClick={() => setTab('upcoming')}
              aria-pressed={tab === 'upcoming'}
              className={`px-4 sm:px-6 min-h-[42px] sm:min-h-[44px] rounded-xl text-xs font-semibold tracking-[0.02em] cursor-pointer transition-colors ${
                tab === 'upcoming'
                  ? 'bg-[#F5A31A] text-[#17365D]'
                  : 'bg-[#EAF1F8] text-[#17365D] hover:bg-[#17365D] hover:text-white'
              }`}
            >
              Mendatang ({upcoming.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('past')}
              aria-pressed={tab === 'past'}
              className={`px-4 sm:px-6 min-h-[42px] sm:min-h-[44px] rounded-xl text-xs font-semibold tracking-[0.02em] cursor-pointer transition-colors ${
                tab === 'past'
                  ? 'bg-[#F5A31A] text-[#17365D]'
                  : 'bg-[#EAF1F8] text-[#17365D] hover:bg-[#17365D] hover:text-white'
              }`}
            >
              Selesai / Arsip ({past.length})
            </button>
          </div>

          {visible.length === 0 ? (
            <div className="max-w-2xl mx-auto rounded-[24px] sm:rounded-[28px] bg-[#EAF1F8] p-7 sm:p-10 text-center">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#17365D] text-[#F5A31A] inline-flex items-center justify-center mb-5">
                <CalendarDays size={28} aria-hidden="true" />
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#17365D]">
                {tab === 'upcoming'
                  ? 'Belum Ada Agenda Mendatang'
                  : 'Belum Ada Arsip Agenda Selesai'}
              </h2>
              <p className="mt-2.5 sm:mt-3 text-sm sm:text-base text-[#334155]">
                Jadwal kegiatan kelas akan tampil di halaman ini setelah dipublikasikan oleh admin kelas.
              </p>
              <div className="mt-6 sm:mt-7">
                <PillButton href="/berita" variant="navy">
                  Lihat Berita Kelas
                </PillButton>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-7">
              {visible.map((ev) => {
                const badge = formatShortBadgeDate(ev.startDate);
                return (
                  <article
                    key={ev.id}
                    className="rounded-[28px] bg-white overflow-hidden ixh-shadow-card border border-slate-100 flex flex-col"
                  >
                    <div className="relative aspect-[16/10]">
                      <SafeImage
                        src={ev.featuredImage}
                        alt={ev.featuredImageAlt || ev.title}
                        aspectClassName="aspect-[16/10]"
                      />
                      <div className="absolute top-4 left-4 rounded-2xl bg-[#F5A31A] text-[#17365D] px-3.5 py-2 text-center shadow">
                        <span className="block text-xl font-extrabold leading-none tabular-nums">
                          {badge.day}
                        </span>
                        <span className="block text-xs font-bold tracking-[0.02em] mt-0.5">
                          {badge.month}
                        </span>
                      </div>
                      <span className="absolute top-4 right-4 rounded-full bg-[#17365D] text-white px-3.5 py-1 text-xs font-semibold tracking-[0.02em]">
                        {statusLabel[ev.eventStatus] || ev.eventStatus}
                      </span>
                    </div>

                    <div className="p-6 flex-1 flex flex-col justify-between">
                      <div>
                        <p className="text-xs font-medium tabular-nums text-slate-600">
                          {formatIndonesianDate(ev.startDate)}
                        </p>
                        <h2 className="mt-2 text-xl font-extrabold text-[#17365D]">{ev.title}</h2>
                        <p className="mt-2 text-sm text-[#334155] leading-relaxed">
                          {ev.description}
                        </p>
                      </div>

                      <div className="mt-5 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                        <p className="flex items-center gap-2">
                          <MapPin size={14} className="text-[#245A92] shrink-0" aria-hidden="true" />
                          <span>{ev.venue}</span>
                        </p>
                        <p className="flex items-center gap-2">
                          <Users size={14} className="text-[#245A92] shrink-0" aria-hidden="true" />
                          <span>Penyelenggara: {ev.organizer}</span>
                        </p>
                        {ev.reportUrl && (
                          <AppLink
                            href={ev.reportUrl}
                            className="inline-flex items-center gap-1.5 pt-2 text-sm font-bold text-[#17365D] hover:text-[#245A92]"
                          >
                            <span>Baca laporan kegiatan</span>
                            <ArrowRight size={14} aria-hidden="true" />
                          </AppLink>
                        )}
                      </div>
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
