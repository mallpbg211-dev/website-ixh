import React from 'react';
import { Instagram, RotateCw, ShieldCheck, Target } from 'lucide-react';
import { getInstagramProfileUrl } from '../../lib/cmsLogic';
import type { ClassOfficerRecord, SiteSettings, StudentRecord } from '../../lib/types';
import { EducatorEmblemSvg } from '../home/HabitsAnd5SSection';

export interface IdentityCardSubject {
  id: string;
  name: string;
  role: string;
  isHomeroom: boolean;
  numberLabel: string;
  photoUrl?: string;
  photoAlt?: string;
  hidePhoto: boolean;
  bio: string;
  instagramHandle?: string;
}

export function studentToIdentitySubject(
  student: StudentRecord,
  structure: ClassOfficerRecord[],
  settings: SiteSettings,
): IdentityCardSubject {
  const linkedOfficer = structure.find((o) => o.studentId === student.id);
  const role = linkedOfficer?.role || student.roleLabel?.trim() || 'Siswa Kelas';
  const bio =
    student.bio?.trim() ||
    linkedOfficer?.note?.trim() ||
    `Anggota resmi kelas ${settings.className} ${settings.schoolName} periode ${settings.academicPeriod}.`;

  return {
    id: student.id,
    name: student.name,
    role,
    isHomeroom: false,
    numberLabel: `No. ${String(student.number).padStart(2, '0')} / ${settings.studentCount}`,
    photoUrl: student.hidePhoto ? '' : student.photoUrl || linkedOfficer?.photoUrl || '',
    photoAlt: student.hidePhoto ? '' : student.photoAlt || `${student.name} - ${role}`,
    hidePhoto: Boolean(student.hidePhoto),
    bio,
    instagramHandle: student.instagramHandle || '',
  };
}

export function officerToIdentitySubject(
  officer: ClassOfficerRecord,
  students: StudentRecord[],
  settings: SiteSettings,
): IdentityCardSubject {
  const linked = officer.studentId ? students.find((s) => s.id === officer.studentId) : undefined;
  const hidePhoto = linked ? Boolean(linked.hidePhoto) : false;
  const photoUrl = hidePhoto ? '' : officer.photoUrl || linked?.photoUrl || '';
  const photoAlt = hidePhoto ? '' : officer.photoAlt || linked?.photoAlt || `${officer.name} - ${officer.role}`;

  let numberLabel = 'Pengurus Kelas';
  if (officer.isHomeroom) {
    numberLabel = 'Wali Kelas';
  } else if (linked) {
    numberLabel = `No. ${String(linked.number).padStart(2, '0')} / ${settings.studentCount}`;
  }

  const bio =
    linked?.bio?.trim() ||
    officer.note?.trim() ||
    (officer.isHomeroom
      ? `Pembimbing dan wali kelas ${settings.className} ${settings.schoolName} periode ${settings.academicPeriod}.`
      : `Pengurus resmi kelas ${settings.className} ${settings.schoolName} periode ${settings.academicPeriod}.`);

  return {
    id: officer.id,
    name: officer.name,
    role: officer.role,
    isHomeroom: officer.isHomeroom,
    numberLabel,
    photoUrl,
    photoAlt,
    hidePhoto,
    bio,
    instagramHandle: linked?.instagramHandle || '',
  };
}

interface IdentityCardProps {
  subject: IdentityCardSubject;
  settings: SiteSettings;
  flipped: boolean;
  onToggleFlip: () => void;
}

export function IdentityCard({ subject, settings, flipped, onToggleFlip }: IdentityCardProps) {
  const showPhoto = Boolean(subject.photoUrl && !subject.hidePhoto);
  const igUrl = getInstagramProfileUrl(subject.instagramHandle);

  return (
    <div className="ixh-card-scene w-full max-w-[330px] aspect-[5/8] mx-auto select-none">
      <div className={`ixh-card-inner ${flipped ? 'is-flipped' : ''}`}>
        {/* SISI DEPAN */}
        <div
          aria-hidden={flipped}
          className="ixh-card-face rounded-[26px] bg-white border border-[#17365D]/15 overflow-hidden flex flex-col justify-between ixh-shadow-card"
        >
          <div>
            {/* Pita navy atas + lubang lanyard + lambang putih */}
            <div className="bg-[#17365D] px-5 pt-3 pb-4 text-white">
              <div className="flex justify-center mb-2.5">
                <span
                  aria-hidden="true"
                  className="w-12 h-2 rounded-full bg-[#0F2542] border border-white/25"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <img
                  src="/assets/aistudio/logo-ix-h-lambang-putih_ee75d84b.png"
                  alt={`Lambang ${settings.className}`}
                  width={32}
                  height={32}
                  className="h-7 w-auto object-contain shrink-0"
                />
                <div className="text-right min-w-0">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#F5A31A] truncate">
                    KARTU IDENTITAS
                  </p>
                  <p className="text-[11px] font-bold text-white/90 truncate">
                    {settings.className} · {settings.schoolShortName}
                  </p>
                </div>
              </div>
            </div>

            {/* Foto atau fallback lambang */}
            <div className="px-6 pt-5 flex flex-col items-center text-center">
              <div className="w-32 h-32 rounded-full overflow-hidden border-[3px] border-[#F5A31A] bg-[#EAF1F8] shrink-0">
                {showPhoto ? (
                  <img
                    src={subject.photoUrl}
                    alt={subject.photoAlt || `${subject.name} - ${subject.role}`}
                    width={256}
                    height={256}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <EducatorEmblemSvg role={subject.role} />
                )}
              </div>

              <h2 className="mt-4 font-sans text-xl font-extrabold text-[#17365D] leading-snug line-clamp-2">
                {subject.name}
              </h2>

              <span className="mt-2.5 inline-block rounded-full bg-[#F5A31A] text-[#17365D] px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider">
                {subject.role}
              </span>

              <p className="mt-2.5 font-mono text-xs font-semibold text-[#245A92] tabular-nums">
                {subject.numberLabel}
              </p>

              {subject.instagramHandle && igUrl && (
                <a
                  href={igUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  tabIndex={flipped ? -1 : 0}
                  className="mt-2 inline-flex items-center gap-1.5 min-h-[32px] px-2.5 rounded-full bg-[#EAF1F8] text-xs font-semibold text-[#17365D] hover:bg-[#17365D] hover:text-white transition-colors"
                >
                  <Instagram size={13} aria-hidden="true" />
                  <span>{subject.instagramHandle}</span>
                </a>
              )}
            </div>
          </div>

          {/* Footer + tombol balik */}
          <div className="px-5 pb-4 pt-2 border-t border-slate-100 space-y-2.5">
            <p className="text-center font-mono text-[10px] font-semibold text-[#245A92] tracking-wide truncate">
              {settings.className} · {settings.schoolName} · {settings.academicPeriod}
            </p>
            <button
              type="button"
              onClick={onToggleFlip}
              tabIndex={flipped ? -1 : 0}
              className="w-full min-h-[44px] rounded-xl bg-[#EAF1F8] hover:bg-[#17365D] text-[#17365D] hover:text-white text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCw size={14} aria-hidden="true" />
              <span>Balik kartu</span>
            </button>
          </div>
        </div>

        {/* SISI BELAKANG */}
        <div
          aria-hidden={!flipped}
          className="ixh-card-face ixh-card-back rounded-[26px] bg-[#0F2542] text-white border border-white/15 overflow-hidden flex flex-col ixh-shadow-card"
        >
          <div className="p-5 sm:p-6 flex flex-col h-full min-h-0">
            <div className="flex items-center justify-between pb-3 border-b border-white/12 shrink-0">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-[#F5A31A]">
                  {subject.numberLabel}
                </p>
                <p className="text-sm font-extrabold text-white mt-0.5 truncate max-w-[200px]">
                  {subject.name}
                </p>
              </div>
              <img
                src="/assets/aistudio/logo-ix-h-lambang-putih_ee75d84b.png"
                alt=""
                aria-hidden="true"
                width={28}
                height={28}
                className="h-6 w-auto object-contain opacity-90 shrink-0"
              />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto pr-1 py-4 space-y-4">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-white/70">
                  Catatan &amp; Profil Singkat
                </p>
                <p className="mt-1.5 text-sm text-white/90 leading-relaxed">
                  {subject.bio}
                </p>
              </div>

              {subject.instagramHandle && igUrl && (
                <div>
                  <a
                    href={igUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    tabIndex={flipped ? 0 : -1}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-[#F5A31A] text-white hover:text-[#17365D] text-xs font-bold transition-colors"
                  >
                    <Instagram size={14} aria-hidden="true" />
                    <span>{subject.instagramHandle}</span>
                  </a>
                </div>
              )}

              {(settings.vision || settings.mission.length > 0) && (
                <div className="pt-3.5 border-t border-white/12 space-y-3">
                  {settings.vision && (
                    <div>
                      <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#F5A31A]">
                        <Target size={12} aria-hidden="true" />
                        <span>Visi Kelas {settings.className}</span>
                      </p>
                      <p className="mt-1.5 text-xs text-white/90 leading-relaxed">
                        {settings.vision}
                      </p>
                    </div>
                  )}

                  {settings.mission.length > 0 && (
                    <div>
                      <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#F5A31A]">
                        <ShieldCheck size={12} aria-hidden="true" />
                        <span>Misi Kelas {settings.className}</span>
                      </p>
                      <ol className="mt-1.5 space-y-1.5">
                        {settings.mission.map((item, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 text-xs text-white/85 leading-relaxed"
                          >
                            <span className="font-mono text-[10px] font-bold text-[#F5A31A] tabular-nums mt-0.5 shrink-0">
                              {String(idx + 1).padStart(2, '0')}.
                            </span>
                            <span>{item}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-3 pt-3.5 border-t border-white/12 shrink-0">
              <blockquote className="text-center">
                <p className="font-[var(--font-garamond)] italic text-lg text-[#F5A31A] leading-snug">
                  &ldquo;{settings.tagline}&rdquo;
                </p>
                <p className="mt-0.5 text-[11px] text-white/75">{settings.taglineId}</p>
              </blockquote>

              <button
                type="button"
                onClick={onToggleFlip}
                tabIndex={flipped ? 0 : -1}
                className="w-full min-h-[44px] rounded-xl bg-white/12 hover:bg-[#F5A31A] text-white hover:text-[#17365D] text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCw size={14} aria-hidden="true" />
                <span>Balik kartu</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
