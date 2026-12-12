import React from 'react';
import { Award } from 'lucide-react';
import { EyebrowHeading } from '../ui/ReferencePrimitives';

interface HabitItem {
  num: string;
  title: string;
  description: string;
  svg: React.ReactNode;
}

export const SEVEN_HABITS: HabitItem[] = [
  {
    num: '01',
    title: 'Bangun Pagi',
    description: 'Bangun lebih awal agar siap dengan tenang, disiplin, dan bersemangat ke sekolah.',
    svg: (
      <svg viewBox="0 0 48 48" className="w-6 h-6" fill="none" aria-hidden="true">
        <path d="M8 34H40" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        <path
          d="M14 34C14 28.477 18.477 24 24 24C29.523 24 34 28.477 34 34"
          fill="#F5A31A"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <path
          d="M24 10V16M12.5 16.5L16.5 20.5M35.5 16.5L31.5 20.5M7 26H11M37 26H41"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    num: '02',
    title: 'Beribadah',
    description: 'Beribadah rutin sesuai keyakinan sebagai landasan iman dan akhlak mulia.',
    svg: (
      <svg viewBox="0 0 48 48" className="w-6 h-6" fill="none" aria-hidden="true">
        <path
          d="M24 8L27.5 17.5L37 21L27.5 24.5L24 34L20.5 24.5L11 21L20.5 17.5L24 8Z"
          fill="#F5A31A"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinejoin="round"
        />
        <path
          d="M10 38C15 35.5 20 36 24 39C28 36 33 35.5 38 38"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    num: '03',
    title: 'Berolahraga',
    description: 'Aktif bergerak dan berolahraga teratur untuk menjaga kebugaran serta daya tahan.',
    svg: (
      <svg viewBox="0 0 48 48" className="w-6 h-6" fill="none" aria-hidden="true">
        <circle cx="31" cy="12" r="4" fill="#F5A31A" stroke="currentColor" strokeWidth="2.2" />
        <path
          d="M14 23L22 19L28 24L36 21M22 19L19 30L12 36M24 27L29 37"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    num: '04',
    title: 'Makan Sehat & Bergizi',
    description: 'Konsumsi gizi seimbang dan cukup air putih agar tubuh sehat dan fokus di kelas.',
    svg: (
      <svg viewBox="0 0 48 48" className="w-6 h-6" fill="none" aria-hidden="true">
        <path
          d="M11 26H37C37 33.18 31.18 39 24 39C16.82 39 11 33.18 11 26Z"
          fill="#F5A31A"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M19 20C19 15 24 12 24 12C24 12 29 15 29 20"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M16 21L18 26M32 21L30 26" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    num: '05',
    title: 'Gemar Belajar',
    description: 'Menumbuhkan rasa ingin tahu, kebiasaan membaca, dan ketekunan belajar setiap hari.',
    svg: (
      <svg viewBox="0 0 48 48" className="w-6 h-6" fill="none" aria-hidden="true">
        <path
          d="M8 14C13.5 11.5 19.5 12 24 15.5C28.5 12 34.5 11.5 40 14V36C34.5 33.5 28.5 34 24 37.5C19.5 34 13.5 33.5 8 36V14Z"
          fill="#F5A31A"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path d="M24 15.5V37.5" stroke="currentColor" strokeWidth="2.4" />
        <path d="M13 20H19M13 26H19M29 20H35M29 26H35" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    num: '06',
    title: 'Bermasyarakat',
    description: 'Bergotong royong, berempati, dan peduli terhadap teman serta lingkungan sekitar.',
    svg: (
      <svg viewBox="0 0 48 48" className="w-6 h-6" fill="none" aria-hidden="true">
        <circle cx="17" cy="17" r="4.5" fill="#F5A31A" stroke="currentColor" strokeWidth="2.3" />
        <circle cx="31" cy="17" r="4.5" fill="#F5A31A" stroke="currentColor" strokeWidth="2.3" />
        <path
          d="M9 36C9 30.8 12.6 27 17 27C21.4 27 25 30.8 25 36M23 36C23 30.8 26.6 27 31 27C35.4 27 39 30.8 39 36"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    num: '07',
    title: 'Tidur Cepat',
    description: 'Istirahat malam teratur dan tidak begadang agar segar saat belajar keesokan hari.',
    svg: (
      <svg viewBox="0 0 48 48" className="w-6 h-6" fill="none" aria-hidden="true">
        <path
          d="M32.5 31.5C25.6 31.5 20 25.9 20 19C20 15.8 21.2 12.9 23.2 10.7C16.2 11.4 10.8 17.3 10.8 24.5C10.8 32.2 17 38.4 24.7 38.4C30.4 38.4 35.3 35 37.5 30.1C35.9 31 34.3 31.5 32.5 31.5Z"
          fill="#F5A31A"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M33 12L34.2 15.2L37.5 16.4L34.2 17.6L33 21L31.8 17.6L28.5 16.4L31.8 15.2L33 12Z"
          fill="currentColor"
        />
      </svg>
    ),
  },
];

export const FIVE_S_ITEMS: HabitItem[] = [
  {
    num: 'S1',
    title: 'Senyum',
    description: 'Menyebarkan keramahan dengan senyum tulus kepada seluruh warga sekolah.',
    svg: (
      <svg viewBox="0 0 48 48" className="w-6 h-6" fill="none" aria-hidden="true">
        <circle cx="24" cy="24" r="15" fill="#F5A31A" stroke="currentColor" strokeWidth="2.5" />
        <circle cx="18.5" cy="20.5" r="1.8" fill="currentColor" />
        <circle cx="29.5" cy="20.5" r="1.8" fill="currentColor" />
        <path
          d="M17.5 27C19.2 30 21.5 31.3 24 31.3C26.5 31.3 28.8 30 30.5 27"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    num: 'S2',
    title: 'Salam',
    description: 'Mengucap dan menjawab salam hormat saat berjumpa guru maupun teman.',
    svg: (
      <svg viewBox="0 0 48 48" className="w-6 h-6" fill="none" aria-hidden="true">
        <path
          d="M16 25V15C16 13.3 17.3 12 19 12C20.7 12 22 13.3 22 15V22M22 22V12C22 10.3 23.3 9 25 9C26.7 9 28 10.3 28 12V22M28 22V14C28 12.3 29.3 11 31 11C32.7 11 34 12.3 34 14V28C34 34.1 29.1 39 23 39C18 39 14.2 36 12.6 31.6L10.5 25.8C9.9 24.2 10.8 22.4 12.4 21.9C13.9 21.4 15.5 22.3 16 23.8V25Z"
          fill="#F5A31A"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    num: 'S3',
    title: 'Sapa',
    description: 'Aktif menyapa dengan tutur kata ramah untuk menumbuhkan kekeluargaan.',
    svg: (
      <svg viewBox="0 0 48 48" className="w-6 h-6" fill="none" aria-hidden="true">
        <path
          d="M10 14C10 11.8 11.8 10 14 10H34C36.2 10 38 11.8 38 14V28C38 30.2 36.2 32 34 32H21L13 38V32H14C11.8 32 10 30.2 10 28V14Z"
          fill="#F5A31A"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path d="M17 19H31M17 24H26" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    num: 'S4',
    title: 'Sopan',
    description: 'Menjaga tata krama berbicara, berpakaian rapi, dan tertib di sekolah.',
    svg: (
      <svg viewBox="0 0 48 48" className="w-6 h-6" fill="none" aria-hidden="true">
        <path
          d="M24 9L37 14V23C37 31.2 31.4 37.6 24 40C16.6 37.6 11 31.2 11 23V14L24 9Z"
          fill="#F5A31A"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M18.5 24.5L22.2 28.2L30 20.5"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    num: 'S5',
    title: 'Santun',
    description: 'Menghormati guru dan orang tua serta menghargai perbedaan pendapat.',
    svg: (
      <svg viewBox="0 0 48 48" className="w-6 h-6" fill="none" aria-hidden="true">
        <path
          d="M24 38C24 38 10 29.6 10 19.5C10 15.1 13.4 11.8 17.6 11.8C20.2 11.8 22.5 13.1 24 15.2C25.5 13.1 27.8 11.8 30.4 11.8C34.6 11.8 38 15.1 38 19.5C38 29.6 24 38 24 38Z"
          fill="#F5A31A"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
];

export function HabitsAnd5SSection() {
  return (
    <section
      id="kebiasaan-anak-indonesia-hebat"
      className="scroll-mt-24 py-12 lg:py-16 bg-[#EAF1F8]"
    >
      <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
          <EyebrowHeading
            eyebrow="KARAKTER & BUDAYA SEKOLAH"
            icon={<Award size={15} />}
            lead="7 Kebiasaan Hebat &"
            highlight="Gerakan 5S"
          />
          <p className="text-sm text-[#334155] max-w-md leading-relaxed">
            Pembiasaan karakter harian dan budaya ramah SMPN 1 Bojongsari yang diterapkan oleh seluruh siswa kelas IX-H.
          </p>
        </div>

        {/* 7 Kebiasaan Anak Indonesia Hebat: 2x4 di mobile, 4x2 (2 susun) di tablet/desktop */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-3.5">
          {SEVEN_HABITS.map((item) => (
            <article
              key={item.num}
              className="rounded-2xl bg-white p-3.5 sm:p-4 ixh-shadow-card border border-[#17365D]/8 flex flex-col gap-2 h-full"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#17365D] text-white inline-flex items-center justify-center shrink-0 [&>svg]:w-5 [&>svg]:h-5">
                  {item.svg}
                </div>
                <div className="min-w-0">
                  <span className="block font-mono text-[10px] font-bold text-[#9A5500] leading-none tabular-nums">
                    {item.num}
                  </span>
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#17365D] leading-tight mt-0.5">
                    {item.title}
                  </h3>
                </div>
              </div>
              <p className="text-[11px] sm:text-xs text-[#334155] leading-snug">{item.description}</p>
            </article>
          ))}

          {/* Kartu ringkasan penyeimbang agar genap 8 kartu (2 susun x 4 kolom) */}
          <div className="rounded-2xl bg-[#17365D] text-white p-3.5 sm:p-4 ixh-shadow-card flex flex-col justify-center h-full">
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#F5A31A]">
              7 KEBIASAAN ANAK INDONESIA HEBAT
            </span>
            <p className="mt-1.5 text-[11px] sm:text-xs text-white/85 leading-snug">
              Membentuk siswa IX-H yang sehat, beriman, disiplin, gemar belajar, dan peduli sesama.
            </p>
          </div>
        </div>

        {/* Gerakan 5S: simetris di mobile (2+2+1 penuh), tablet (3+2 penuh), dan desktop (5 sejajar) */}
        <div id="budaya-5s" className="scroll-mt-28 mt-6 pt-6 border-t border-[#17365D]/12">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
            <p className="font-mono text-xs font-bold uppercase tracking-[0.14em] text-[#17365D]">
              Gerakan 5S Kelas IX-H
            </p>
            <p className="text-xs text-[#334155]">
              Senyum · Salam · Sapa · Sopan · Santun
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-6 lg:grid-cols-5 gap-3 sm:gap-3.5">
            {FIVE_S_ITEMS.map((item, idx) => {
              const spanClass =
                idx < 3
                  ? 'sm:col-span-2 lg:col-span-1'
                  : idx === 3
                    ? 'sm:col-span-3 lg:col-span-1'
                    : 'col-span-2 sm:col-span-3 lg:col-span-1';
              return (
                <article
                  key={item.num}
                  className={`${spanClass} rounded-2xl bg-white p-3.5 border border-[#17365D]/10 flex flex-col gap-2 h-full`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-[#EAF1F8] text-[#17365D] inline-flex items-center justify-center shrink-0 [&>svg]:w-5 [&>svg]:h-5">
                      {item.svg}
                    </div>
                    <div className="min-w-0">
                      <span className="block font-mono text-[10px] font-bold text-[#245A92] leading-none">
                        {item.num}
                      </span>
                      <h3 className="text-sm font-extrabold text-[#17365D] leading-tight mt-0.5">
                        {item.title}
                      </h3>
                    </div>
                  </div>
                  <p className="text-[11px] sm:text-xs text-[#334155] leading-snug">{item.description}</p>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

export function EducatorEmblemSvg({ role }: { role: string }) {
  return (
    <div
      className="w-full h-full aspect-square bg-gradient-to-br from-[#17365D] via-[#1E4474] to-[#0F2542] flex flex-col items-center justify-center p-6 text-white select-none"
      role="img"
      aria-label={`Ilustrasi ${role}`}
    >
      <svg viewBox="0 0 96 96" className="w-24 h-24" fill="none" aria-hidden="true">
        <circle cx="48" cy="48" r="44" fill="#FFFFFF" fillOpacity="0.08" stroke="#F5A31A" strokeWidth="2" />
        <circle cx="48" cy="36" r="14" fill="#F5A31A" />
        <path
          d="M24 74C24 60.745 34.745 50 48 50C61.255 50 72 60.745 72 74"
          fill="#FFFFFF"
          fillOpacity="0.92"
        />
        <path
          d="M36 22L48 16L60 22L48 28L36 22Z"
          fill="#FFFFFF"
          stroke="#17365D"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
      <span className="mt-3 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#F5A31A]">
        {role}
      </span>
    </div>
  );
}
