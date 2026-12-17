import React, { useId } from 'react';
import {
  formatCamcorderDate,
  formatVideoTimecode,
  mapPlayerStateToRecLabel,
  type VideoPlayerPlaybackState,
} from '../../lib/cmsLogic';

interface CamcorderOverlayProps {
  playbackState: VideoPlayerPlaybackState;
  recordedDate?: string;
  currentTimeSec?: number;
  showTimecode?: boolean;
}

export function CamcorderOverlay({
  playbackState,
  recordedDate,
  currentTimeSec = 0,
  showTimecode = true,
}: CamcorderOverlayProps) {
  const filterId = useId().replace(/:/g, '');
  const recInfo = mapPlayerStateToRecLabel(playbackState);
  const formattedDate = formatCamcorderDate(recordedDate);
  const timecode = formatVideoTimecode(currentTimeSec);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden select-none"
    >
      {/* Vignette tipis di tepi bingkai */}
      <div className="ixh-camcorder-vignette absolute inset-0" />

      {/* Grain film sangat halus via SVG filter ringan (tanpa loop kanvas JS) */}
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.055] mix-blend-overlay"
        xmlns="http://www.w3.org/2000/svg"
      >
        <filter id={filterId}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.82"
            numOctaves="2"
            stitchTiles="stitch"
          />
        </filter>
        <rect width="100%" height="100%" filter={`url(#${filterId})`} />
      </svg>

      {/* Empat sudut viewfinder */}
      <span className="absolute top-2.5 left-2.5 h-5 w-5 border-t-2 border-l-2 border-white/75" />
      <span className="absolute top-2.5 right-2.5 h-5 w-5 border-t-2 border-r-2 border-white/75" />
      <span className="absolute bottom-2.5 left-2.5 h-5 w-5 border-b-2 border-l-2 border-white/75" />
      <span className="absolute bottom-2.5 right-2.5 h-5 w-5 border-b-2 border-r-2 border-white/75" />

      {/* Indikator REC / PAUSE / BUF / STOP di pojok kiri atas */}
      <div className="absolute top-4 left-4 inline-flex items-center gap-2 rounded bg-black/55 px-2.5 py-1 font-mono text-xs font-bold tracking-[0.12em] text-white">
        <span
          className={`h-2.5 w-2.5 rounded-full ${
            recInfo.isBuffering
              ? 'bg-amber-400'
              : playbackState === 'ended'
                ? 'bg-slate-400'
                : 'bg-red-500'
          } ${recInfo.shouldBlink ? 'ixh-rec-dot' : ''}`}
        />
        <span>{recInfo.text}</span>
      </div>

      {/* Stempe tanggal & timecode diposisikan di atas bar kontrol pemutar */}
      <div className="absolute inset-x-4 bottom-12 sm:bottom-14 flex items-center justify-between gap-3 font-mono text-[11px] sm:text-xs font-semibold tracking-[0.08em] text-white/95">
        {formattedDate ? (
          <span className="rounded bg-black/55 px-2 py-0.5 tabular-nums">{formattedDate}</span>
        ) : (
          <span />
        )}
        {showTimecode && (
          <span className="rounded bg-black/55 px-2 py-0.5 tabular-nums">{timecode}</span>
        )}
      </div>
    </div>
  );
}
