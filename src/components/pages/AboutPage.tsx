import React from 'react';
import { BookOpen, CheckCircle2, Compass, Quote, ShieldCheck, Target, Users } from 'lucide-react';
import type { PublicSitePayload } from '../../lib/types';
import { SafeImage } from '../BrandMark';
import { MottoSwap } from '../ui/MottoSwap';
import { CountUpNumber, EyebrowHeading, InnerPageBanner, PillButton } from '../ui/ReferencePrimitives';

export function AboutPage({ data }: { data: PublicSitePayload }) {
  const { settings, stats, gallery } = data;
  const heroPhoto = settings.heroSlides[0]?.imageUrl;

  return (
    <>
      <InnerPageBanner
        title={`Tentang Kelas ${settings.className}`}
        subtitle={`${settings.schoolName} (${settings.schoolShortName}) · Periode ${settings.academicPeriod}`}
        breadcrumbs={[{ label: 'Tentang Kami' }]}
        backgroundImage={heroPhoto}
      />

      {/* Profile Intro Row */}
      <section className="py-16 lg:py-24 bg-white">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6">
            <EyebrowHeading
              eyebrow="PROFIL KELAS"
              icon={<BookOpen size={15} />}
              lead={settings.aboutHeadingLead}
              highlight={settings.aboutHeadingHighlight}
            />
            <p className="mt-5 text-base text-[#334155] leading-relaxed">
              {settings.aboutIntro}
            </p>
            <p className="mt-4 text-base text-[#334155] leading-relaxed">
              Kelas {settings.className} berada di bawah naungan {settings.schoolName} ({settings.schoolShortName}), beralamat di {settings.schoolAddress}, dengan wali kelas {settings.homeroomTeacher}.
            </p>

            <blockquote className="mt-7 rounded-2xl bg-[#EAF1F8] p-6 flex items-start gap-4">
              <Quote size={24} className="text-[#9A5500] shrink-0 mt-1" aria-hidden="true" />
              <div>
                <p className="font-[var(--font-garamond)] italic text-xl text-[#17365D]">
                  <MottoSwap
                    line1={settings.heroTitleLine1}
                    line2={settings.heroTitleLine2}
                    variant="light"
                    enabled={settings.mottoAnimationEnabled !== false}
                    sessionKey="ixh-about-page-motto"
                  />
                </p>
                <footer className="mt-1 text-xs font-semibold text-[#245A92]">
                  {settings.taglineId}
                </footer>
              </div>
            </blockquote>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-[36px] overflow-hidden ixh-shadow-card aspect-[4/3]">
              <SafeImage
                src={gallery[0]?.imageUrl || heroPhoto}
                alt={gallery[0]?.imageAlt || settings.heroSlides[0]?.imageAlt || 'SMPN 1 Bojongsari'}
                aspectClassName="aspect-[4/3]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Vision & Mission Cards */}
      <section className="py-16 lg:py-24 bg-[#EAF1F8]">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <EyebrowHeading
              eyebrow="ARAH & TUJUAN"
              icon={<Compass size={15} />}
              lead="Visi & Misi"
              highlight={`Kelas ${settings.className}`}
              align="center"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-5 rounded-[28px] bg-white p-8 ixh-shadow-card">
              <div className="w-14 h-14 rounded-full bg-[#17365D] text-[#F5A31A] inline-flex items-center justify-center mb-5">
                <Target size={26} aria-hidden="true" />
              </div>
              <h3 className="text-2xl font-extrabold text-[#17365D]">Visi Kelas</h3>
              <p className="mt-4 text-base text-[#334155] leading-relaxed">{settings.vision}</p>
            </div>

            <div className="lg:col-span-7 rounded-[28px] bg-white p-8 ixh-shadow-card">
              <div className="w-14 h-14 rounded-full bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center mb-5">
                <ShieldCheck size={26} aria-hidden="true" />
              </div>
              <h3 className="text-2xl font-extrabold text-[#17365D]">Misi Kelas</h3>
              <ol className="mt-5 space-y-3.5">
                {settings.mission.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-sm sm:text-base text-[#334155] leading-relaxed">
                    <CheckCircle2 size={18} className="text-[#245A92] shrink-0 mt-1" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* Verified Facts & Statistics Band */}
      <section className="py-16 bg-[#17365D] text-white">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12 grid grid-cols-1 sm:grid-cols-3 gap-8 text-center">
          <div>
            <div className="w-14 h-14 mx-auto rounded-[20px_20px_20px_4px] bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center mb-3">
              <Users size={24} aria-hidden="true" />
            </div>
            <p className="text-4xl font-extrabold text-white">
              <CountUpNumber target={stats.students} />
            </p>
            <p className="mt-1 text-sm text-white/80">Jumlah Siswa Resmi</p>
          </div>
          <div>
            <div className="w-14 h-14 mx-auto rounded-[20px_20px_20px_4px] bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center mb-3">
              <BookOpen size={24} aria-hidden="true" />
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-white">{settings.academicPeriod}</p>
            <p className="mt-1 text-sm text-white/80">Periode Akademik</p>
          </div>
          <div>
            <div className="w-14 h-14 mx-auto rounded-[20px_20px_20px_4px] bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center mb-3">
              <ShieldCheck size={24} aria-hidden="true" />
            </div>
            <p className="text-xl sm:text-2xl font-extrabold text-white">{settings.homeroomTeacher}</p>
            <p className="mt-1 text-sm text-white/80">Wali Kelas IX-H</p>
          </div>
        </div>
      </section>

      {/* Closing CTA Banner */}
      <section className="py-16 bg-white">
        <div className="max-w-[1280px] mx-auto px-6 lg:px-12">
          <div className="rounded-[32px] bg-[#F5A31A] p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#17365D]">
                {settings.ctaBannerText}
              </h2>
              <p className="mt-2 text-sm text-[#17365D]/85">
                Kenali juga struktur pengurus dan anggota kelas kami.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <PillButton href="/anggota" variant="white">
                Lihat Anggota
              </PillButton>
              <PillButton href="/buku-tamu" variant="navy">
                Buku Tamu
              </PillButton>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
