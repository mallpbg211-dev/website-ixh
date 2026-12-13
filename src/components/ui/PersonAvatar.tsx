import React, { useEffect, useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { getAvatarInitials } from '../../lib/articleDoc';

interface PersonAvatarProps {
  name: string;
  photoUrl?: string;
  photoAlt?: string;
  isHomeroom?: boolean;
  sizeClassName?: string;
  textClassName?: string;
  iconSize?: number;
  className?: string;
}

export function PersonAvatar({
  name,
  photoUrl,
  photoAlt,
  isHomeroom = false,
  sizeClassName = 'w-16 h-16',
  textClassName = 'text-lg',
  iconSize = 26,
  className = '',
}: PersonAvatarProps) {
  const [failed, setFailed] = useState(false);
  const cleanUrl = (photoUrl ?? '').trim();

  useEffect(() => {
    setFailed(false);
  }, [cleanUrl]);

  if (cleanUrl && !failed) {
    return (
      <img
        src={cleanUrl}
        alt={photoAlt || name || 'Foto profil kelas IX-H'}
        width={192}
        height={192}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClassName} rounded-full object-cover border-2 border-[#17365D]/15 bg-[#EAF1F8] shrink-0 ${className}`}
      />
    );
  }

  const initials = getAvatarInitials(name);

  return (
    <div
      role="img"
      aria-label={photoAlt || (isHomeroom ? `Ikon wali kelas ${name}` : `Inisial ${name}`)}
      className={`${sizeClassName} rounded-full flex items-center justify-center shrink-0 select-none ${
        isHomeroom
          ? 'bg-[#17365D] text-[#F5A31A] border-2 border-[#F5A31A]/70'
          : 'bg-[#17365D] text-white border-2 border-[#17365D]/15'
      } ${className}`}
    >
      {isHomeroom ? (
        <GraduationCap size={iconSize} strokeWidth={1.85} aria-hidden="true" />
      ) : (
        <span className={`font-extrabold tracking-wide leading-none ${textClassName}`}>
          {initials}
        </span>
      )}
    </div>
  );
}
