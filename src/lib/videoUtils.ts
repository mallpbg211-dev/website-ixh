import type { GalleryItemRecord, GalleryMediaType, VideoCategory, VideoSourceType } from './types';

export const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

export const VIDEO_CATEGORIES: readonly VideoCategory[] = [
  'random',
  'profil',
  'kegiatan',
  'lainnya',
] as const;

export const VIDEO_CATEGORY_LABELS: Record<VideoCategory, string> = {
  random: 'Random',
  profil: 'Profil',
  kegiatan: 'Kegiatan',
  lainnya: 'Lainnya',
};

const VIDEO_CATEGORY_SET = new Set<string>(VIDEO_CATEGORIES);
const YOUTUBE_ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
]);

export function getGalleryMediaType(item: Pick<GalleryItemRecord, 'mediaType'>): GalleryMediaType {
  return item.mediaType === 'video' ? 'video' : 'photo';
}

export function isValidVideoCategory(raw: unknown): raw is VideoCategory {
  return typeof raw === 'string' && VIDEO_CATEGORY_SET.has(raw.trim().toLowerCase());
}

export function normalizeVideoCategory(raw: unknown): VideoCategory | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase();
  return VIDEO_CATEGORY_SET.has(clean) ? (clean as VideoCategory) : null;
}

/**
 * Mengekstrak dan memvalidasi YouTube ID (11 karakter [A-Za-z0-9_-]).
 * Hanya menerima URL dari youtube.com/watch, youtu.be/<id>, youtube.com/shorts/<id>
 * (plus m.youtube.com/watch|shorts) atau 11-char ID langsung bila diperbolehkan.
 */
export function parseGalleryYouTubeId(
  raw: unknown,
  options: { allowBareId?: boolean } = {},
): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (options.allowBareId && YOUTUBE_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!YOUTUBE_ALLOWED_HOSTS.has(host)) {
    return null;
  }

  let candidate = '';
  const parts = parsed.pathname.split('/').filter(Boolean);
  if (host === 'youtu.be') {
    candidate = parts[0] ?? '';
  } else {
    if (parsed.pathname === '/watch') {
      candidate = parsed.searchParams.get('v') ?? '';
    } else if (parts[0] === 'shorts' && parts[1]) {
      candidate = parts[1];
    }
  }

  return YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
}

export function getYouTubeThumbnailUrl(youtubeId: string): string {
  if (!YOUTUBE_ID_REGEX.test(youtubeId)) return '';
  return `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
}

export function getYouTubeNoCookieEmbedUrl(youtubeId: string, enableJsApi = false): string {
  if (!YOUTUBE_ID_REGEX.test(youtubeId)) return '';
  const params = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
  });
  if (enableJsApi) {
    params.set('enablejsapi', '1');
    if (typeof window !== 'undefined' && window.location?.origin) {
      params.set('origin', window.location.origin);
    }
  }
  return `https://www.youtube-nocookie.com/embed/${youtubeId}?${params.toString()}`;
}

export function isValidLocalVideoUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const val = raw.trim();
  if (!val || val.length > 300) return false;
  if (/[\s\u0000-\u001F\u007F\\]/.test(val)) return false;
  if (val.includes('..') || val.startsWith('//')) return false;
  if (!val.startsWith('/uploads/videos/')) return false;
  const file = val.slice('/uploads/videos/'.length);
  return /^[A-Za-z0-9][A-Za-z0-9._-]{1,180}\.(mp4|webm)$/.test(file);
}

export function isValidLocalPosterUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const val = raw.trim();
  if (!val) return false;
  if (val.length > 300) return false;
  if (/[\s\u0000-\u001F\u007F\\]/.test(val)) return false;
  if (val.includes('..') || val.startsWith('//')) return false;
  if (!val.startsWith('/uploads/')) return false;
  const rel = val.slice('/uploads/'.length);
  if (!rel || rel.includes('/')) return false;
  return /^[A-Za-z0-9][A-Za-z0-9._-]{1,180}\.(jpg|jpeg|png|webp)$/.test(rel);
}

export function getGalleryThumbnailUrl(item: GalleryItemRecord): string {
  const mediaType = getGalleryMediaType(item);
  if (mediaType === 'video') {
    if (item.videoSource === 'youtube' && item.youtubeId) {
      return item.posterUrl || item.imageUrl || getYouTubeThumbnailUrl(item.youtubeId);
    }
    return item.posterUrl || item.thumbUrl || item.imageUrl || '';
  }
  return item.thumbUrl || item.imageUrl;
}

export function isCamcorderOverlayActive(
  item: Pick<GalleryItemRecord, 'mediaType' | 'videoCategory'> | null | undefined,
): boolean {
  if (!item) return false;
  return item.mediaType === 'video' && item.videoCategory === 'random';
}

export type VideoPlayerPlaybackState = 'idle' | 'playing' | 'paused' | 'buffering' | 'ended';

export interface VideoRecLabelInfo {
  text: string;
  shouldBlink: boolean;
  isBuffering: boolean;
}

export function mapPlayerStateToRecLabel(state: VideoPlayerPlaybackState): VideoRecLabelInfo {
  switch (state) {
    case 'playing':
      return { text: 'REC', shouldBlink: true, isBuffering: false };
    case 'paused':
      return { text: 'PAUSE', shouldBlink: false, isBuffering: false };
    case 'buffering':
      return { text: 'BUF', shouldBlink: false, isBuffering: true };
    case 'ended':
      return { text: 'STOP', shouldBlink: false, isBuffering: false };
    case 'idle':
    default:
      return { text: 'REC', shouldBlink: false, isBuffering: false };
  }
}

export function formatVideoTimecode(rawSeconds: number): string {
  if (!Number.isFinite(rawSeconds) || rawSeconds < 0) {
    return '00:00:00';
  }
  const total = Math.floor(rawSeconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return [hours, minutes, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export function formatCamcorderDate(rawDate: string | undefined): string {
  const trimmed = (rawDate ?? '').trim();
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-');
    return `${d}.${m}.${y}`;
  }
  const dt = new Date(trimmed);
  if (Number.isNaN(dt.getTime())) return trimmed;
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const y = String(dt.getFullYear());
  return `${d}.${m}.${y}`;
}

export type GalleryTypeFilter = 'all' | 'photo' | 'video';

export function filterGalleryItems(
  items: GalleryItemRecord[],
  typeFilter: GalleryTypeFilter,
  photoCategoryFilter: string,
): GalleryItemRecord[] {
  return items.filter((item) => {
    const mediaType = getGalleryMediaType(item);
    if (typeFilter === 'photo' && mediaType !== 'photo') return false;
    if (typeFilter === 'video' && mediaType !== 'video') return false;
    if (photoCategoryFilter !== 'Semua') {
      if (mediaType === 'photo') {
        if (item.category !== photoCategoryFilter) return false;
      } else {
        // Untuk filter video category label jika disatukan, atau skip saat filter kategori foto
        const catLabel = item.videoCategory ? VIDEO_CATEGORY_LABELS[item.videoCategory] : '';
        if (item.category !== photoCategoryFilter && catLabel !== photoCategoryFilter) {
          return false;
        }
      }
    }
    return true;
  });
}

export interface GalleryValidationResult {
  valid: true;
  normalized: {
    mediaType: GalleryMediaType;
    videoSource?: VideoSourceType;
    videoCategory?: VideoCategory;
    recordedDate?: string;
    youtubeId?: string;
    videoUrl?: string;
    posterUrl?: string;
    videoMime?: string;
    videoSize?: number;
    consentConfirmed?: boolean;
    imageUrl: string;
    imageAlt: string;
  };
}

export function validateGalleryItemInput(
  incoming: Partial<GalleryItemRecord> & { youtubeUrl?: string },
  options: { allowDemo?: boolean } = {},
): GalleryValidationResult | { valid: false; error: string } {
  const mediaType: GalleryMediaType = incoming.mediaType === 'video' ? 'video' : 'photo';

  if (mediaType === 'photo') {
    const imageUrl = String(incoming.imageUrl ?? '').trim();
    if (!imageUrl) {
      return { valid: false, error: 'URL foto galeri wajib diisi.' };
    }
    if (imageUrl.includes('..') || imageUrl.startsWith('//') || /[\s\u0000-\u001F]/.test(imageUrl)) {
      return { valid: false, error: 'URL foto galeri tidak valid.' };
    }
    const isInternal =
      imageUrl.startsWith('/uploads/') ||
      imageUrl.startsWith('/assets/') ||
      (Boolean(options.allowDemo) && imageUrl.startsWith('/demo/'));
    let isHttp = false;
    if (!isInternal) {
      try {
        const u = new URL(imageUrl);
        isHttp = u.protocol === 'http:' || u.protocol === 'https:';
      } catch {
        isHttp = false;
      }
    }
    if (!isInternal && !isHttp) {
      return {
        valid: false,
        error: 'URL foto galeri harus diawali http://, https://, /uploads/, atau /assets/.',
      };
    }
    const cleanTitle = String(incoming.title ?? '').trim();
    const cleanAlt = String(incoming.imageAlt ?? '').trim() || cleanTitle || 'Dokumentasi kelas IX-H';
    return {
      valid: true,
      normalized: {
        mediaType: 'photo',
        imageUrl,
        imageAlt: cleanAlt,
      },
    };
  }

  // Video validation
  const videoSource = incoming.videoSource;
  if (videoSource !== 'youtube' && videoSource !== 'upload') {
    return { valid: false, error: 'Sumber video wajib dipilih (YouTube atau unggah langsung).' };
  }

  const hasYouTubeField = Boolean(String(incoming.youtubeId ?? '').trim() || String(incoming.youtubeUrl ?? '').trim());
  const hasUploadField = Boolean(String(incoming.videoUrl ?? '').trim());
  if (hasYouTubeField && hasUploadField) {
    return {
      valid: false,
      error: 'Item video tidak boleh memuat tautan YouTube dan berkas unggahan sekaligus.',
    };
  }

  const videoCategory = normalizeVideoCategory(incoming.videoCategory);
  if (!videoCategory) {
    return {
      valid: false,
      error: 'Kategori video harus salah satu dari: random, profil, kegiatan, atau lainnya.',
    };
  }

  const recordedDateRaw = String(incoming.recordedDate ?? '').trim();
  if (recordedDateRaw) {
    const dt = new Date(recordedDateRaw);
    if (Number.isNaN(dt.getTime())) {
      return { valid: false, error: 'Tanggal rekam video tidak valid.' };
    }
  }

  const consentConfirmed = Boolean(incoming.consentConfirmed);
  const published = Boolean(incoming.published);
  if (published && !consentConfirmed) {
    return {
      valid: false,
      error: 'Persetujuan penayangan dari orang yang tampil wajib dicentang sebelum video diterbitkan.',
    };
  }

  const cleanTitle = String(incoming.title ?? '').trim();
  if (!cleanTitle) {
    return { valid: false, error: 'Judul video wajib diisi.' };
  }

  if (videoSource === 'youtube') {
    const rawSource = String(incoming.youtubeUrl ?? incoming.youtubeId ?? '').trim();
    const ytId = parseGalleryYouTubeId(rawSource, {
      allowBareId: Boolean(incoming.youtubeId && !incoming.youtubeUrl),
    });
    if (!ytId) {
      return {
        valid: false,
        error: 'Tautan YouTube tidak valid. Gunakan URL youtube.com/watch, youtu.be, atau youtube.com/shorts.',
      };
    }
    const posterRaw = String(incoming.posterUrl ?? '').trim();
    if (posterRaw && !isValidLocalPosterUrl(posterRaw)) {
      return { valid: false, error: 'Poster video harus berasal dari folder unggahan /uploads/.' };
    }
    const thumb = getYouTubeThumbnailUrl(ytId);
    const cleanAlt = String(incoming.imageAlt ?? '').trim() || `Video YouTube: ${cleanTitle}`;
    return {
      valid: true,
      normalized: {
        mediaType: 'video',
        videoSource: 'youtube',
        videoCategory,
        recordedDate: recordedDateRaw || undefined,
        youtubeId: ytId,
        posterUrl: posterRaw || undefined,
        consentConfirmed,
        imageUrl: posterRaw || thumb,
        imageAlt: cleanAlt,
      },
    };
  }

  // Direct file upload video
  const videoUrl = String(incoming.videoUrl ?? '').trim();
  if (!isValidLocalVideoUrl(videoUrl)) {
    return {
      valid: false,
      error: 'Path berkas video tidak valid. Video wajib diunggah ke server (/uploads/videos/...).',
    };
  }

  const posterUrl = String(incoming.posterUrl ?? '').trim();
  if (posterUrl && !isValidLocalPosterUrl(posterUrl)) {
    return {
      valid: false,
      error: 'Path poster video harus berupa gambar unggahan di /uploads/.',
    };
  }

  const videoMime = String(incoming.videoMime ?? '').trim().toLowerCase();
  if (videoMime && videoMime !== 'video/mp4' && videoMime !== 'video/webm') {
    return { valid: false, error: 'Format MIME video hanya mendukung video/mp4 atau video/webm.' };
  }

  const videoSize =
    typeof incoming.videoSize === 'number' && Number.isFinite(incoming.videoSize) && incoming.videoSize >= 0
      ? Math.round(incoming.videoSize)
      : undefined;

  const cleanAlt = String(incoming.imageAlt ?? '').trim() || `Video kelas IX-H: ${cleanTitle}`;
  return {
    valid: true,
    normalized: {
      mediaType: 'video',
      videoSource: 'upload',
      videoCategory,
      recordedDate: recordedDateRaw || undefined,
      videoUrl,
      posterUrl: posterUrl || undefined,
      videoMime: videoMime || (videoUrl.endsWith('.webm') ? 'video/webm' : 'video/mp4'),
      videoSize,
      consentConfirmed,
      imageUrl: posterUrl || '',
      imageAlt: cleanAlt,
    },
  };
}
