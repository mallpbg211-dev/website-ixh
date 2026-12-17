import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Video, X } from 'lucide-react';
import {
  formatIndonesianDate,
  getCanonicalPublicUrl,
  getGalleryMediaType,
  getGalleryThumbnailUrl,
  getYouTubeNoCookieEmbedUrl,
  isCamcorderOverlayActive,
  VIDEO_CATEGORY_LABELS,
  type VideoPlayerPlaybackState,
} from '../../lib/cmsLogic';
import type { GalleryItemRecord } from '../../lib/types';
import { loadYouTubeIframeApi, type YouTubePlayerInstance } from '../../lib/youtubeApi';
import { ShareControl } from '../ui/ShareControl';
import { CamcorderOverlay } from './CamcorderOverlay';

interface GalleryLightboxProps {
  items: GalleryItemRecord[];
  activeIndex: number | null;
  siteOrigin?: string;
  onClose: () => void;
  onChangeIndex: (next: number) => void;
}

export function GalleryLightbox({
  items,
  activeIndex,
  siteOrigin,
  onClose,
  onChangeIndex,
}: GalleryLightboxProps) {
  const item = activeIndex !== null ? items[activeIndex] ?? null : null;
  const isVideo = item ? getGalleryMediaType(item) === 'video' : false;
  const isRandomCamcorder = isCamcorderOverlayActive(item);

  const [playbackState, setPlaybackState] = useState<VideoPlayerPlaybackState>('idle');
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [ytApiReady, setYtApiReady] = useState(false);
  const [ytFallback, setYtFallback] = useState(false);

  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YouTubePlayerInstance | null>(null);

  useEffect(() => {
    setPlaybackState('idle');
    setCurrentTimeSec(0);
    setYtApiReady(false);
    setYtFallback(false);
  }, [item?.id, activeIndex]);

  useEffect(() => {
    if (activeIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.target instanceof HTMLVideoElement || e.target instanceof HTMLInputElement) {
        return;
      }
      if (items.length > 1) {
        if (e.key === 'ArrowRight') onChangeIndex((activeIndex + 1) % items.length);
        if (e.key === 'ArrowLeft') onChangeIndex((activeIndex - 1 + items.length) % items.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, items.length, onClose, onChangeIndex]);

  // Lazy-load YouTube IFrame API ONLY when a "random" YouTube video is opened
  useEffect(() => {
    if (
      !item ||
      !isVideo ||
      item.videoSource !== 'youtube' ||
      !item.youtubeId ||
      !isRandomCamcorder
    ) {
      return;
    }

    let cancelled = false;
    const hostEl = ytContainerRef.current;
    if (!hostEl) return;

    hostEl.innerHTML = '';
    const mountDiv = document.createElement('div');
    mountDiv.className = 'w-full h-full';
    hostEl.appendChild(mountDiv);

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled) return;
        const player = new YT.Player(mountDiv, {
          host: 'https://www.youtube-nocookie.com',
          videoId: item.youtubeId!,
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (!cancelled) setYtApiReady(true);
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              const code = ev.data;
              if (code === 1) setPlaybackState('playing');
              else if (code === 2) setPlaybackState('paused');
              else if (code === 3) setPlaybackState('buffering');
              else if (code === 0) setPlaybackState('ended');
              else setPlaybackState('idle');

              const t = ev.target?.getCurrentTime?.();
              if (typeof t === 'number' && Number.isFinite(t)) {
                setCurrentTimeSec(t);
              }
            },
            onError: () => {
              if (!cancelled) setYtFallback(true);
            },
          },
        });
        ytPlayerRef.current = player;
      })
      .catch(() => {
        if (!cancelled) {
          setYtFallback(true);
          setYtApiReady(false);
        }
      });

    return () => {
      cancelled = true;
      try {
        ytPlayerRef.current?.destroy?.();
      } catch {
        // ignore destroy errors
      }
      ytPlayerRef.current = null;
      if (hostEl) hostEl.innerHTML = '';
    };
  }, [item?.id, item?.youtubeId, item?.videoSource, isVideo, isRandomCamcorder]);

  // Poll YouTube timecode only while playing
  useEffect(() => {
    if (!isRandomCamcorder || item?.videoSource !== 'youtube' || playbackState !== 'playing') {
      return;
    }
    const id = window.setInterval(() => {
      try {
        const t = ytPlayerRef.current?.getCurrentTime?.();
        if (typeof t === 'number' && Number.isFinite(t)) {
          setCurrentTimeSec(t);
        }
      } catch {
        // ignore polling error
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [isRandomCamcorder, item?.videoSource, playbackState]);

  if (activeIndex === null || !item) return null;

  const fallbackOrigin =
    siteOrigin ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://ixh-hub.my.id');
  const shareUrl = getCanonicalPublicUrl(
    fallbackOrigin,
    `/galeri?item=${encodeURIComponent(item.id)}`,
  );
  const videoCategoryLabel = item.videoCategory
    ? VIDEO_CATEGORY_LABELS[item.videoCategory]
    : undefined;
  const displayDate = item.recordedDate || item.dateTaken;
  const poster = getGalleryThumbnailUrl(item);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau ${isVideo ? 'video' : 'foto'}: ${item.title || item.imageAlt || 'Galeri IX-H'}`}
    >
      <div className="fixed inset-0 bg-[#0F2542]/90 backdrop-blur-sm" onClick={onClose} />

      <div className="relative z-10 w-full max-w-4xl rounded-3xl bg-[#17365D] text-white overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-bold text-base truncate">{item.title || 'Dokumentasi IX-H'}</p>
              {isVideo && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F5A31A] text-[#17365D] px-2.5 py-0.5 text-[10px] font-extrabold uppercase">
                  <Video size={11} aria-hidden="true" />
                  <span>{videoCategoryLabel || 'Video'}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-white/80 mt-0.5">
              {[
                !isVideo ? item.category : '',
                displayDate ? formatIndonesianDate(displayDate) : '',
                item.credit || '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup lightbox"
            className="w-11 h-11 rounded-full bg-white/10 hover:bg-[#F5A31A] hover:text-[#17365D] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="relative bg-[#0F2542] aspect-[16/10] flex items-center justify-center overflow-hidden">
          {!isVideo ? (
            <img
              src={item.largeUrl || item.imageUrl}
              alt={item.imageAlt}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          ) : item.videoSource === 'upload' && item.videoUrl ? (
            <video
              key={item.id}
              src={item.videoUrl}
              poster={poster || undefined}
              controls
              playsInline
              preload="none"
              onPlay={() => setPlaybackState('playing')}
              onPlaying={() => setPlaybackState('playing')}
              onPause={(e) => {
                if (!e.currentTarget.ended) setPlaybackState('paused');
              }}
              onWaiting={() => setPlaybackState('buffering')}
              onEnded={() => setPlaybackState('ended')}
              onTimeUpdate={(e) => setCurrentTimeSec(e.currentTarget.currentTime)}
              className="w-full h-full object-contain bg-black"
            />
          ) : item.videoSource === 'youtube' && item.youtubeId ? (
            isRandomCamcorder && !ytFallback ? (
              <div ref={ytContainerRef} className="w-full h-full bg-black" />
            ) : (
              <iframe
                key={item.id}
                src={getYouTubeNoCookieEmbedUrl(item.youtubeId, false)}
                title={item.title || 'Video dokumentasi kelas IX-H'}
                allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
                className="w-full h-full border-0 bg-black"
              />
            )
          ) : (
            <p className="text-sm text-white/75 px-6 text-center">
              Sumber video tidak tersedia untuk item ini.
            </p>
          )}

          {isRandomCamcorder && (
            <CamcorderOverlay
              playbackState={playbackState}
              recordedDate={displayDate}
              currentTimeSec={currentTimeSec}
              showTimecode={
                item.videoSource === 'upload' || (ytApiReady && !ytFallback)
              }
            />
          )}

          {items.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => onChangeIndex((activeIndex - 1 + items.length) % items.length)}
                aria-label="Item sebelumnya"
                className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 text-[#17365D] hover:bg-[#F5A31A] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onChangeIndex((activeIndex + 1) % items.length)}
                aria-label="Item berikutnya"
                className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 text-[#17365D] hover:bg-[#F5A31A] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight size={20} aria-hidden="true" />
              </button>
            </>
          )}
        </div>

        <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-white/10">
          <div className="text-sm text-white/90 leading-relaxed min-w-0">
            {item.caption || (!isVideo ? item.imageAlt : item.title)}
          </div>
          <ShareControl
            title={item.title || 'Dokumentasi IX-H'}
            url={shareUrl}
            variant="compact"
            tone="dark"
            className="shrink-0"
          />
        </div>
      </div>
    </div>
  );
}
