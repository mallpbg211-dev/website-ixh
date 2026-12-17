import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Edit3,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Loader2,
  Trash2,
  Upload,
  Video,
  X,
  Youtube,
} from 'lucide-react';
import { formatFileSize } from '../../lib/articleDoc';
import {
  getGalleryMediaType,
  getGalleryThumbnailUrl,
  getYouTubeThumbnailUrl,
  parseGalleryYouTubeId,
  VIDEO_CATEGORIES,
  VIDEO_CATEGORY_LABELS,
} from '../../lib/cmsLogic';
import type {
  GalleryItemRecord,
  GalleryMediaType,
  MediaAsset,
  VideoCategory,
  VideoSourceType,
} from '../../lib/types';

interface AdminGalleryManagerProps {
  gallery: GalleryItemRecord[];
  media: MediaAsset[];
  videoMaxMb: number;
  csrfToken: string;
  cleaningOrphans: boolean;
  onCleanupOrphans: () => Promise<void>;
  onUploadMediaFast: (
    file: File,
    altText: string,
    credit: string,
    overrideDataUrl?: string,
    overrideFilename?: string,
  ) => Promise<MediaAsset>;
  onUploadMediaFile: (file: File, altText: string, credit: string) => Promise<MediaAsset>;
  onSaveGalleryItem: (payload: Partial<GalleryItemRecord> & { youtubeUrl?: string }) => Promise<void>;
  onRequestDelete: (item: GalleryItemRecord) => void;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}

async function tryExtractVideoPosterDataUrl(file: File): Promise<string | null> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return null;
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.src = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const timeoutId = window.setTimeout(() => reject(new Error('timeout')), 5000);
      const cleanup = () => {
        window.clearTimeout(timeoutId);
        video.removeEventListener('loadeddata', onLoaded);
        video.removeEventListener('error', onError);
      };
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error('video-error'));
      };
      video.addEventListener('loadeddata', onLoaded);
      video.addEventListener('error', onError);
    });

    if (!video.videoWidth || !video.videoHeight) {
      return null;
    }

    const seekTarget = Number.isFinite(video.duration) && video.duration > 0.6 ? 0.5 : 0;
    if (seekTarget > 0) {
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, 1500);
        const onSeeked = () => {
          window.clearTimeout(timer);
          video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        video.addEventListener('seeked', onSeeked);
        try {
          video.currentTime = seekTarget;
        } catch {
          window.clearTimeout(timer);
          resolve();
        }
      });
    }

    const maxWidth = 960;
    const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    return dataUrl.startsWith('data:image/jpeg;base64,') ? dataUrl : null;
  } catch {
    return null;
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

export function AdminGalleryManager({
  gallery,
  media,
  videoMaxMb,
  csrfToken,
  cleaningOrphans,
  onCleanupOrphans,
  onUploadMediaFast,
  onUploadMediaFile,
  onSaveGalleryItem,
  onRequestDelete,
  onNotifySuccess,
  onNotifyError,
}: AdminGalleryManagerProps) {
  const [editingId, setEditingId] = useState<string>('');
  const [mediaType, setMediaType] = useState<GalleryMediaType>('photo');

  // Common fields
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [caption, setCaption] = useState('');
  const [altText, setAltText] = useState('');
  const [published, setPublished] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Photo-specific fields
  const [photoUrl, setPhotoUrl] = useState('');

  // Video-specific fields
  const [videoSource, setVideoSource] = useState<VideoSourceType>('youtube');
  const [videoCategory, setVideoCategory] = useState<VideoCategory>('random');
  const [recordedDate, setRecordedDate] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState('');
  const [uploadedVideoMime, setUploadedVideoMime] = useState('');
  const [uploadedVideoSize, setUploadedVideoSize] = useState<number | undefined>(undefined);
  const [posterUrl, setPosterUrl] = useState('');
  const [consentConfirmed, setConsentConfirmed] = useState(false);

  const [videoUploading, setVideoUploading] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState(0);
  const [posterUploading, setPosterUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [listFilter, setListFilter] = useState<'all' | 'photo' | 'video'>('all');

  const activeXhrRef = useRef<XMLHttpRequest | null>(null);

  useEffect(() => {
    return () => {
      activeXhrRef.current?.abort();
      activeXhrRef.current = null;
    };
  }, []);

  const parsedYouTubeId = useMemo(
    () => parseGalleryYouTubeId(youtubeUrl, { allowBareId: true }),
    [youtubeUrl],
  );
  const youtubePreviewThumb = useMemo(
    () => (parsedYouTubeId ? getYouTubeThumbnailUrl(parsedYouTubeId) : ''),
    [parsedYouTubeId],
  );

  const resetForm = () => {
    activeXhrRef.current?.abort();
    activeXhrRef.current = null;
    setEditingId('');
    setTitle('');
    setCategory('');
    setCaption('');
    setAltText('');
    setPublished(true);
    setPhotoUrl('');
    setVideoSource('youtube');
    setVideoCategory('random');
    setRecordedDate('');
    setYoutubeUrl('');
    setUploadedVideoUrl('');
    setUploadedVideoMime('');
    setUploadedVideoSize(undefined);
    setPosterUrl('');
    setConsentConfirmed(false);
    setVideoUploading(false);
    setVideoUploadProgress(0);
    setFormError(null);
  };

  const handleLoadItemForEdit = (item: GalleryItemRecord) => {
    setFormError(null);
    setEditingId(item.id);
    const kind = getGalleryMediaType(item);
    setMediaType(kind);
    setTitle(item.title || '');
    setCategory(item.category || '');
    setCaption(item.caption || '');
    setAltText(item.imageAlt || '');
    setPublished(Boolean(item.published));

    if (kind === 'photo') {
      setPhotoUrl(item.imageUrl || '');
    } else {
      setVideoSource(item.videoSource === 'upload' ? 'upload' : 'youtube');
      setVideoCategory(item.videoCategory || 'lainnya');
      setRecordedDate(item.recordedDate || '');
      setYoutubeUrl(item.youtubeId ? `https://www.youtube.com/watch?v=${item.youtubeId}` : '');
      setUploadedVideoUrl(item.videoUrl || '');
      setUploadedVideoMime(item.videoMime || '');
      setUploadedVideoSize(item.videoSize);
      setPosterUrl(item.posterUrl || '');
      setConsentConfirmed(Boolean(item.consentConfirmed));
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelVideoUpload = () => {
    if (activeXhrRef.current) {
      activeXhrRef.current.abort();
      activeXhrRef.current = null;
    }
    setVideoUploading(false);
    setVideoUploadProgress(0);
  };

  const handleSelectVideoFile = async (file: File) => {
    setFormError(null);
    const maxBytes = videoMaxMb * 1024 * 1024;
    const ext = file.name.toLowerCase();
    const isValidExt = ext.endsWith('.mp4') || ext.endsWith('.webm');
    const isValidMime = !file.type || file.type === 'video/mp4' || file.type === 'video/webm';
    if (!isValidExt && !isValidMime) {
      const msg = 'Format video hanya mendukung berkas .mp4 atau .webm.';
      setFormError(msg);
      onNotifyError(msg);
      return;
    }
    if (file.size > maxBytes) {
      const msg = `Ukuran berkas melebihi batas maksimal ${videoMaxMb} MB. Kompres video (H.264 ≤720p) atau gunakan tautan YouTube.`;
      setFormError(msg);
      onNotifyError(msg);
      return;
    }

    // Ekstrak frame poster otomatis di browser bila memungkinkan (non-blocking)
    const posterPromise = tryExtractVideoPosterDataUrl(file);

    setVideoUploading(true);
    setVideoUploadProgress(0);

    const xhr = new XMLHttpRequest();
    activeXhrRef.current = xhr;

    try {
      const asset = await new Promise<MediaAsset>((resolve, reject) => {
        xhr.open('POST', '/api/admin/videos');
        xhr.withCredentials = true;
        if (csrfToken) {
          xhr.setRequestHeader('X-CSRF-Token', csrfToken);
        }
        xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            setVideoUploadProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
          }
        };
        xhr.onload = () => {
          let json: { asset?: MediaAsset; error?: string } = {};
          try {
            json = JSON.parse(xhr.responseText || '{}') as { asset?: MediaAsset; error?: string };
          } catch {
            // ignore
          }
          if (xhr.status >= 200 && xhr.status < 300 && json.asset) {
            setVideoUploadProgress(100);
            resolve(json.asset);
          } else {
            reject(new Error(json.error || `Unggah video gagal (HTTP ${xhr.status}).`));
          }
        };
        xhr.onerror = () => reject(new Error('Koneksi terputus saat mengunggah video.'));
        xhr.onabort = () => reject(new Error('ABORTED'));
        xhr.send(file);
      });

      setUploadedVideoUrl(asset.url);
      setUploadedVideoMime(asset.mimeType);
      setUploadedVideoSize(asset.sizeBytes);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim());
      }

      const extractedDataUrl = await posterPromise;
      if (extractedDataUrl) {
        try {
          setPosterUploading(true);
          const posterBase = file.name.replace(/\.[^.]+$/, '') || 'poster-video';
          const posterAsset = await onUploadMediaFast(
            file,
            altText.trim() || `Poster video ${posterBase}`,
            'Dokumentasi IX-H',
            extractedDataUrl,
            `${posterBase}-poster.jpg`,
          );
          setPosterUrl(posterAsset.url);
        } catch {
          // Poster otomatis opsional; admin masih bisa unggah manual atau simpan tanpa poster
        } finally {
          setPosterUploading(false);
        }
      }

      onNotifySuccess(`Video "${asset.filename}" (${formatFileSize(asset.sizeBytes)}) berhasil diunggah.`);
    } catch (err) {
      if (err instanceof Error && err.message === 'ABORTED') {
        onNotifyError('Unggahan video dibatalkan.');
      } else {
        const msg = err instanceof Error ? err.message : 'Gagal mengunggah video.';
        setFormError(msg);
        onNotifyError(msg);
      }
    } finally {
      activeXhrRef.current = null;
      setVideoUploading(false);
    }
  };

  const handleUploadPosterImage = async (file: File) => {
    setPosterUploading(true);
    setFormError(null);
    try {
      const asset = await onUploadMediaFile(
        file,
        altText.trim() || title.trim() || 'Poster video kelas IX-H',
        'Dokumentasi IX-H',
      );
      setPosterUrl(asset.url);
      onNotifySuccess(`Poster "${asset.filename}" berhasil diunggah.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah poster.';
      setFormError(msg);
      onNotifyError(msg);
    } finally {
      setPosterUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (mediaType === 'photo') {
      if (!photoUrl.trim()) {
        const msg = 'URL foto wajib diisi atau pilih berkas gambar terlebih dahulu.';
        setFormError(msg);
        onNotifyError(msg);
        return;
      }
      setSubmitting(true);
      try {
        await onSaveGalleryItem({
          ...(editingId ? { id: editingId } : {}),
          mediaType: 'photo',
          title: title.trim(),
          category: category.trim(),
          caption: caption.trim(),
          imageUrl: photoUrl.trim(),
          imageAlt: altText.trim() || title.trim() || 'Dokumentasi kelas IX-H',
          published,
          featured: true,
        });
        resetForm();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal menyimpan foto galeri.';
        setFormError(msg);
        onNotifyError(msg);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Video submit validation
    if (!title.trim()) {
      const msg = 'Judul video wajib diisi.';
      setFormError(msg);
      onNotifyError(msg);
      return;
    }
    if (published && !consentConfirmed) {
      const msg = 'Centang persetujuan penayangan dari orang yang tampil sebelum menerbitkan video.';
      setFormError(msg);
      onNotifyError(msg);
      return;
    }
    if (videoSource === 'youtube') {
      if (!parsedYouTubeId) {
        const msg =
          'Tautan YouTube tidak valid. Gunakan format youtube.com/watch?v=..., youtu.be/..., atau youtube.com/shorts/...';
        setFormError(msg);
        onNotifyError(msg);
        return;
      }
    } else if (!uploadedVideoUrl.trim()) {
      const msg = 'Unggah berkas video (.mp4 / .webm) terlebih dahulu sebelum menyimpan.';
      setFormError(msg);
      onNotifyError(msg);
      return;
    }

    setSubmitting(true);
    try {
      await onSaveGalleryItem({
        ...(editingId ? { id: editingId } : {}),
        mediaType: 'video',
        videoSource,
        videoCategory,
        recordedDate: recordedDate || undefined,
        title: title.trim(),
        category: category.trim(),
        caption: caption.trim(),
        ...(videoSource === 'youtube'
          ? { youtubeId: parsedYouTubeId || undefined, youtubeUrl: youtubeUrl.trim() }
          : {
              videoUrl: uploadedVideoUrl.trim(),
              videoMime: uploadedVideoMime || undefined,
              videoSize: uploadedVideoSize,
            }),
        ...(posterUrl.trim() ? { posterUrl: posterUrl.trim() } : {}),
        imageAlt: altText.trim() || `Video: ${title.trim()}`,
        consentConfirmed,
        published,
        featured: true,
      });
      resetForm();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan video galeri.';
      setFormError(msg);
      onNotifyError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickTogglePublish = async (item: GalleryItemRecord) => {
    const isVideo = getGalleryMediaType(item) === 'video';
    const nextPublished = !item.published;
    if (isVideo && nextPublished && !item.consentConfirmed) {
      handleLoadItemForEdit(item);
      setPublished(true);
      const msg = 'Centang persetujuan penayangan terlebih dahulu sebelum menerbitkan video ini.';
      setFormError(msg);
      onNotifyError(msg);
      return;
    }
    try {
      await onSaveGalleryItem({
        ...item,
        published: nextPublished,
      });
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Gagal mengubah status tayang.');
    }
  };

  const filteredGallery = useMemo(() => {
    return gallery.filter((g) => {
      if (listFilter === 'all') return true;
      return getGalleryMediaType(g) === listFilter;
    });
  }, [gallery, listFilter]);

  const photoCount = gallery.filter((g) => getGalleryMediaType(g) === 'photo').length;
  const videoCount = gallery.filter((g) => getGalleryMediaType(g) === 'video').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#17365D]">
            Galeri Foto, Video &amp; Pustaka Media
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Kelola dokumentasi foto serta video YouTube atau unggahan MP4/WebM kelas IX-H.
          </p>
        </div>
        <button
          type="button"
          disabled={cleaningOrphans}
          onClick={() => void onCleanupOrphans()}
          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white hover:bg-[#EAF1F8] disabled:opacity-50 px-4 py-2 text-xs font-bold text-[#17365D] transition-colors cursor-pointer"
        >
          <Trash2 size={14} aria-hidden="true" />
          <span>{cleaningOrphans ? 'Membersihkan...' : 'Bersihkan Media Orphan'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Form Tambah / Sunting Foto & Video */}
        <form onSubmit={handleSubmit} className="rounded-3xl bg-white p-6 ixh-shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-extrabold text-[#17365D]">
              {editingId
                ? mediaType === 'video'
                  ? 'Sunting Video Galeri'
                  : 'Sunting Foto Galeri'
                : mediaType === 'video'
                  ? 'Tambah Video ke Galeri Publik'
                  : 'Tambah Foto ke Galeri Publik'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-bold text-slate-600 hover:text-[#17365D] underline cursor-pointer"
              >
                Batal Sunting
              </button>
            )}
          </div>

          {/* Selector Jenis Item: Foto / Video */}
          <div
            role="radiogroup"
            aria-label="Jenis item galeri"
            className="grid grid-cols-2 gap-2 rounded-2xl bg-[#EAF1F8] p-1.5"
          >
            <button
              type="button"
              role="radio"
              aria-checked={mediaType === 'photo'}
              onClick={() => {
                setMediaType('photo');
                setFormError(null);
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                mediaType === 'photo'
                  ? 'bg-[#17365D] text-white shadow-sm'
                  : 'text-[#17365D] hover:bg-white/70'
              }`}
            >
              <ImageIcon size={14} aria-hidden="true" />
              <span>Foto</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={mediaType === 'video'}
              onClick={() => {
                setMediaType('video');
                setFormError(null);
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                mediaType === 'video'
                  ? 'bg-[#17365D] text-white shadow-sm'
                  : 'text-[#17365D] hover:bg-white/70'
              }`}
            >
              <Video size={14} aria-hidden="true" />
              <span>Video</span>
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700"
            >
              {formError}
            </div>
          )}

          {mediaType === 'photo' ? (
            <>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Judul foto (opsional)"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Kategori (opsional, mis. Kegiatan Kelas)"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
              <input
                type="text"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="URL Foto (atau pilih dari Media terunggah) *"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs"
              />
              <input
                type="text"
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
                placeholder="Alt text deskriptif (opsional)"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Keterangan singkat (opsional)"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </>
          ) : (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="gal-video-title"
                  className="block text-xs font-bold uppercase tracking-wider text-[#17365D] mb-1"
                >
                  Judul Video *
                </label>
                <input
                  id="gal-video-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Mis. Cuplikan P5 Kebersamaan IX-H"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="gal-video-category"
                    className="block text-xs font-bold uppercase tracking-wider text-[#17365D] mb-1"
                  >
                    Kategori Video *
                  </label>
                  <select
                    id="gal-video-category"
                    value={videoCategory}
                    onChange={(e) => setVideoCategory(e.target.value as VideoCategory)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
                  >
                    {VIDEO_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {VIDEO_CATEGORY_LABELS[cat]}
                        {cat === 'random' ? ' (Overlay REC Camcorder)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="gal-video-date"
                    className="block text-xs font-bold uppercase tracking-wider text-[#17365D] mb-1"
                  >
                    Tanggal Rekam
                  </label>
                  <input
                    id="gal-video-date"
                    type="date"
                    value={recordedDate}
                    onChange={(e) => setRecordedDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              {/* Sumber Video Selector */}
              <div>
                <span className="block text-xs font-bold uppercase tracking-wider text-[#17365D] mb-1.5">
                  Sumber Video *
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setVideoSource('youtube');
                      setFormError(null);
                    }}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                      videoSource === 'youtube'
                        ? 'border-[#17365D] bg-[#EAF1F8] text-[#17365D]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Youtube size={15} className="text-red-600" aria-hidden="true" />
                    <span>Tautan YouTube</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVideoSource('upload');
                      setFormError(null);
                    }}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                      videoSource === 'upload'
                        ? 'border-[#17365D] bg-[#EAF1F8] text-[#17365D]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Film size={15} className="text-[#245A92]" aria-hidden="true" />
                    <span>Unggah File (MP4/WebM)</span>
                  </button>
                </div>
              </div>

              {videoSource === 'youtube' ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div>
                    <label
                      htmlFor="gal-youtube-url"
                      className="block text-xs font-bold text-[#17365D] mb-1"
                    >
                      URL Video YouTube *
                    </label>
                    <input
                      id="gal-youtube-url"
                      type="url"
                      value={youtubeUrl}
                      onChange={(e) => setYoutubeUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=... atau https://youtu.be/..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-mono"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      Mendukung <code>youtube.com/watch</code>, <code>youtu.be/</code>, dan{' '}
                      <code>youtube.com/shorts/</code>. Diputar lewat mode privasi{' '}
                      <code>youtube-nocookie.com</code>.
                    </p>
                  </div>

                  {youtubeUrl.trim() && !parsedYouTubeId && (
                    <p className="text-xs font-semibold text-red-600">
                      ID YouTube tidak dikenali. Periksa kembali tautan yang dimasukkan.
                    </p>
                  )}

                  {parsedYouTubeId && (
                    <div className="flex items-center gap-3 rounded-xl bg-white p-2.5 border border-slate-200">
                      <img
                        src={posterUrl || youtubePreviewThumb}
                        alt="Pratinjau thumbnail YouTube"
                        className="w-24 h-14 object-cover rounded-lg shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#17365D]">
                          YouTube ID: <code>{parsedYouTubeId}</code>
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {posterUrl ? 'Menggunakan poster kustom' : 'Thumbnail otomatis YouTube'}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#17365D]">
                      Unggah Berkas Video (Maks. {videoMaxMb} MB · MP4 / WebM)
                    </p>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Untuk video berdurasi panjang, disarankan mengunggah ke YouTube agar hemat kuota &amp; cepat dimuat. Untuk klip singkat, kompres ke format H.264 &le;720p sebelum mengunggah.
                  </p>

                  <div className="flex flex-wrap items-center gap-3">
                    <label
                      className={`inline-flex items-center gap-2 rounded-full bg-[#17365D] text-white px-4 py-2 text-xs font-bold uppercase cursor-pointer ${
                        videoUploading ? 'opacity-50 pointer-events-none' : 'hover:bg-[#245A92]'
                      }`}
                    >
                      <Upload size={14} aria-hidden="true" />
                      <span>{uploadedVideoUrl ? 'Ganti Berkas Video' : 'Pilih Berkas Video'}</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,.mp4,.webm"
                        disabled={videoUploading}
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (f) void handleSelectVideoFile(f);
                        }}
                      />
                    </label>

                    {videoUploading && (
                      <button
                        type="button"
                        onClick={handleCancelVideoUpload}
                        className="inline-flex items-center gap-1.5 rounded-full bg-red-50 text-red-700 px-4 py-2 text-xs font-bold cursor-pointer hover:bg-red-100"
                      >
                        <X size={13} aria-hidden="true" />
                        <span>Batal</span>
                      </button>
                    )}
                  </div>

                  {videoUploading && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-[#17365D]">
                        <span className="inline-flex items-center gap-1.5">
                          <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                          Mengunggah video...
                        </span>
                        <span className="tabular-nums">{videoUploadProgress}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full bg-[#F5A31A] transition-all duration-150"
                          style={{ width: `${videoUploadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {uploadedVideoUrl && (
                    <div className="rounded-xl bg-white p-3 border border-emerald-200 space-y-2">
                      <p className="text-xs font-bold text-emerald-800 truncate">
                        Video siap: {uploadedVideoUrl}
                        {uploadedVideoSize ? ` (${formatFileSize(uploadedVideoSize)})` : ''}
                      </p>
                      <div className="flex flex-wrap items-center gap-3">
                        {posterUrl && (
                          <img
                            src={posterUrl}
                            alt="Poster video"
                            className="w-20 h-12 rounded-lg object-cover border border-slate-200"
                          />
                        )}
                        <label className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-[#17365D] hover:bg-[#EAF1F8] cursor-pointer">
                          <Camera size={12} aria-hidden="true" />
                          <span>
                            {posterUploading
                              ? 'Memproses poster...'
                              : posterUrl
                                ? 'Ganti Poster Manual'
                                : 'Unggah Poster Manual'}
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            disabled={posterUploading}
                            className="sr-only"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (f) void handleUploadPosterImage(f);
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Keterangan singkat video (opsional)"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
              <input
                type="text"
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
                placeholder="Teks alternatif / deskripsi video (opsional)"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />

              {/* Status Tayang + Persetujuan Wajib */}
              <div className="rounded-2xl bg-[#EAF1F8]/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#17365D]">
                    Status Publikasi
                  </span>
                  <div className="inline-flex rounded-full bg-white p-1 border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setPublished(true)}
                      className={`rounded-full px-3 py-1 text-xs font-bold cursor-pointer ${
                        published ? 'bg-[#17365D] text-white' : 'text-slate-600'
                      }`}
                    >
                      Terbit
                    </button>
                    <button
                      type="button"
                      onClick={() => setPublished(false)}
                      className={`rounded-full px-3 py-1 text-xs font-bold cursor-pointer ${
                        !published ? 'bg-amber-500 text-[#17365D]' : 'text-slate-600'
                      }`}
                    >
                      Draf
                    </button>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#17365D] font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentConfirmed}
                    onChange={(e) => setConsentConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#17365D]"
                  />
                  <span>
                    Semua orang yang tampil di video telah menyetujui penayangan video ini
                    {published ? ' (wajib dicentang untuk menerbitkan)' : ''}.
                  </span>
                </label>

                {published && !consentConfirmed && (
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
                    <AlertTriangle size={13} aria-hidden="true" />
                    <span>Centang persetujuan di atas atau ubah status ke Draf.</span>
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={
                submitting ||
                videoUploading ||
                (mediaType === 'video' && published && !consentConfirmed)
              }
              className="rounded-full bg-[#F5A31A] hover:bg-[#e5940d] disabled:opacity-50 text-[#17365D] px-6 py-2.5 text-xs font-bold uppercase cursor-pointer transition-colors"
            >
              {submitting
                ? 'Menyimpan...'
                : editingId
                  ? 'Simpan Perubahan'
                  : mediaType === 'video'
                    ? published
                      ? 'Terbitkan Video ke Galeri'
                      : 'Simpan Video sebagai Draf'
                    : 'Tambahkan ke Galeri'}
            </button>
          </div>
        </form>

        {/* Pustaka Media Gambar (tetap tersedia untuk pilih cepat foto atau poster video) */}
        <div className="rounded-3xl bg-white p-6 ixh-shadow-card space-y-4">
          <h2 className="text-base font-extrabold text-[#17365D]">
            Unggah Berkas Gambar (JPG/PNG/WebP)
          </h2>
          <p className="text-xs text-slate-600">
            Server memverifikasi tipe berkas asli (magic bytes) dan menolak berkas eksekusi maupun SVG/HTML. Maksimal 5 MB.{' '}
            {mediaType === 'video'
              ? 'Klik salah satu foto terunggah di bawah bila ingin memakainya sebagai poster video.'
              : ''}
          </p>
          <label className="inline-flex items-center gap-2 rounded-full bg-[#17365D] text-white px-5 py-2.5 text-xs font-bold uppercase cursor-pointer">
            <Upload size={14} aria-hidden="true" />
            <span>Pilih Berkas Gambar</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                const alt = altText.trim() || file.name.replace(/\.[^.]+$/, '');
                try {
                  const asset = await onUploadMediaFile(file, alt, 'Dokumentasi IX-H');
                  if (mediaType === 'video') {
                    setPosterUrl(asset.url);
                  } else {
                    setPhotoUrl(asset.url);
                    if (!altText) setAltText(asset.altText);
                  }
                  onNotifySuccess(`Gambar "${asset.filename}" berhasil diunggah.`);
                } catch (err) {
                  onNotifyError(err instanceof Error ? err.message : 'Upload gagal.');
                }
              }}
            />
          </label>

          <div className="grid grid-cols-3 gap-3 pt-2 max-h-[340px] overflow-y-auto pr-1">
            {media
              .filter((m) => m.kind !== 'file' && m.kind !== 'video')
              .map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (mediaType === 'video') {
                      setPosterUrl(m.url);
                    } else {
                      setPhotoUrl(m.url);
                      setAltText(m.altText);
                    }
                  }}
                  className="rounded-xl overflow-hidden border border-slate-200 hover:border-[#F5A31A] text-left cursor-pointer"
                >
                  <img
                    src={m.thumbUrl || m.url}
                    alt={m.altText}
                    className="w-full h-20 object-cover"
                  />
                  <p className="p-1.5 text-xs font-mono truncate">{m.filename}</p>
                </button>
              ))}
          </div>
        </div>
      </div>

      {/* Daftar Item Galeri */}
      <div className="rounded-3xl bg-white p-6 ixh-shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-[#17365D]">
            Daftar Galeri ({gallery.length} item · {photoCount} Foto, {videoCount} Video)
          </h2>
          <div className="inline-flex rounded-full bg-[#EAF1F8] p-1">
            {(
              [
                { id: 'all', label: `Semua (${gallery.length})` },
                { id: 'photo', label: `Foto (${photoCount})` },
                { id: 'video', label: `Video (${videoCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setListFilter(tab.id)}
                className={`rounded-full px-3.5 py-1 text-xs font-bold cursor-pointer transition-colors ${
                  listFilter === tab.id ? 'bg-[#17365D] text-white' : 'text-[#17365D]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredGallery.map((g) => {
            const isVideo = getGalleryMediaType(g) === 'video';
            const thumb = getGalleryThumbnailUrl(g);
            return (
              <div
                key={g.id}
                className="rounded-2xl border border-slate-200 overflow-hidden flex flex-col bg-white"
              >
                <div className="relative h-40 bg-[#0F2542] flex items-center justify-center overflow-hidden">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={g.imageAlt || g.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 text-white/75">
                      <Film size={28} aria-hidden="true" />
                      <span className="text-[11px] font-semibold">Video Tanpa Poster</span>
                    </div>
                  )}
                  <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                    {isVideo && (
                      <span className="rounded-full bg-[#F5A31A] text-[#17365D] px-2.5 py-0.5 text-[10px] font-extrabold uppercase">
                        Video · {g.videoCategory ? VIDEO_CATEGORY_LABELS[g.videoCategory] : 'Video'}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        g.published
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-900/85 text-amber-300'
                      }`}
                    >
                      {g.published ? 'Terbit' : 'Draf'}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#17365D] truncate">
                      {g.title || 'Tanpa judul'}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {isVideo
                        ? `${g.videoSource === 'youtube' ? 'YouTube' : 'Berkas Lokal'}${
                            g.recordedDate ? ` · ${g.recordedDate}` : ''
                          }`
                        : g.category || 'Tanpa kategori'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleLoadItemForEdit(g)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#245A92] hover:underline cursor-pointer"
                      >
                        <Edit3 size={12} aria-hidden="true" />
                        <span>Sunting</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleQuickTogglePublish(g)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#17365D] cursor-pointer"
                      >
                        {g.published ? (
                          <>
                            <EyeOff size={12} aria-hidden="true" />
                            <span>Draf</span>
                          </>
                        ) : (
                          <>
                            <Eye size={12} aria-hidden="true" />
                            <span>Terbitkan</span>
                          </>
                        )}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRequestDelete(g)}
                      className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
