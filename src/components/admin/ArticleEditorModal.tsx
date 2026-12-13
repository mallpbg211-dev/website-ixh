import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  History,
  Lock,
  Monitor,
  Save,
  SearchCheck,
  Smartphone,
  Tablet,
  Unlock,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  computeReadingMinutes,
  countDocWords,
  formatIndonesianShortDateTimeWib,
  getArticleTipTapDoc,
  isoToWibInputValue,
  toWibIsoString,
} from '../../lib/articleDoc';
import {
  getCanonicalArticleUrl,
  runArticleSeoPreflight,
  slugify,
} from '../../lib/cmsLogic';
import type {
  ArticleKind,
  ArticleRecord,
  ContentStatus,
  MediaAsset,
  PublicSitePayload,
  SiteSettings,
  TipTapDoc,
} from '../../lib/types';
import { ArticleDetailPage } from '../pages/NewsArchivePage';

const LazyTipTapArticleEditor = lazy(() => import('./TipTapArticleEditor'));

interface ArticleEditorModalProps {
  initialArticle: ArticleRecord;
  allArticles: ArticleRecord[];
  settings: SiteSettings;
  siteOrigin: string;
  mediaLibrary: MediaAsset[];
  csrfToken: string;
  onUploadMedia: (file: File, altText: string, credit: string) => Promise<MediaAsset>;
  onUploadFile: (file: File) => Promise<MediaAsset>;
  onSave: (article: ArticleRecord) => Promise<void>;
  onClose: () => void;
}

interface StoredDraft {
  savedAt: string;
  article: ArticleRecord;
}

const DEFAULT_CATEGORIES = [
  'Kegiatan Sekolah',
  'Prestasi',
  'Pengumuman',
  'Belajar & Akademik',
  'Literasi & Karya',
  'Kebersamaan',
];

function EditorLoadingFallback() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      <div className="h-12 bg-[#EAF1F8] border-b border-slate-200 ixh-skeleton-pulse" />
      <div className="p-6 space-y-3 min-h-[340px]">
        <div className="h-5 w-2/3 rounded bg-slate-200 ixh-skeleton-pulse" />
        <div className="h-4 w-full rounded bg-slate-100 ixh-skeleton-pulse" />
        <div className="h-4 w-5/6 rounded bg-slate-100 ixh-skeleton-pulse" />
        <div className="h-4 w-3/4 rounded bg-slate-100 ixh-skeleton-pulse" />
      </div>
    </div>
  );
}

export function ArticleEditorModal({
  initialArticle,
  allArticles,
  settings,
  siteOrigin,
  mediaLibrary,
  csrfToken,
  onUploadMedia,
  onUploadFile,
  onSave,
  onClose,
}: ArticleEditorModalProps) {
  const initialPrepared = useMemo<ArticleRecord>(() => {
    const body = getArticleTipTapDoc(initialArticle);
    const hasLegacy = !initialArticle.body && Array.isArray(initialArticle.blocks) && initialArticle.blocks.length > 0;
    return {
      ...initialArticle,
      authorName: initialArticle.authorName || initialArticle.author || 'Tim Redaksi IX-H',
      editorName: initialArticle.editorName || '',
      photographer: initialArticle.photographer || '',
      tags: Array.isArray(initialArticle.tags) ? initialArticle.tags : [],
      body,
      bodyVersion: 2,
      readingMinutes:
        initialArticle.readingMinutes ?? computeReadingMinutes(countDocWords(body)),
      ...(hasLegacy && !initialArticle.legacyBlocksBackup
        ? { legacyBlocksBackup: initialArticle.blocks }
        : {}),
    };
  }, [initialArticle]);

  const draftKey = useMemo(
    () => (initialArticle.id ? initialArticle.id.replace(/[^a-zA-Z0-9_-]/g, '') : 'new'),
    [initialArticle.id],
  );
  const localDraftStorageKey = `ixh_article_draft_${draftKey}`;

  const [draft, setDraft] = useState<ArticleRecord>(initialPrepared);
  const [docRevisionKey, setDocRevisionKey] = useState('init');
  const [slugLocked, setSlugLocked] = useState(Boolean(initialArticle.id && initialArticle.slug));
  const [activeTab, setActiveTab] = useState<'write' | 'seo' | 'preview'>('write');
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [tagInput, setTagInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [showMediaPicker, setShowMediaPicker] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [recoverableDraft, setRecoverableDraft] = useState<StoredDraft | null>(null);

  const imageAssets = useMemo(
    () => mediaLibrary.filter((m) => m.kind !== 'file'),
    [mediaLibrary],
  );

  // Periksa draf lokal & server saat modal dibuka
  useEffect(() => {
    let cancelled = false;
    const baseTime = new Date(initialPrepared.updatedAt || 0).getTime() || 0;

    (async () => {
      let best: StoredDraft | null = null;
      try {
        const raw = window.localStorage.getItem(localDraftStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as StoredDraft;
          if (parsed?.savedAt && parsed?.article) best = parsed;
        }
      } catch {
        // Abaikan storage corrupt
      }

      try {
        const res = await fetch(`/api/admin/articles/draft/${encodeURIComponent(draftKey)}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const json = (await res.json()) as { draft?: StoredDraft | null };
          const srv = json.draft;
          if (srv?.savedAt && srv?.article) {
            const srvTs = new Date(srv.savedAt).getTime() || 0;
            const bestTs = best ? new Date(best.savedAt).getTime() || 0 : 0;
            if (srvTs > bestTs) best = srv;
          }
        }
      } catch {
        // Offline / server tidak merespons
      }

      if (!cancelled && best) {
        const bestTs = new Date(best.savedAt).getTime() || 0;
        if (bestTs > baseTime + 2000) {
          setRecoverableDraft(best);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [draftKey, localDraftStorageKey, initialPrepared.updatedAt]);

  // Autosave debounced (~2 detik) ke localStorage & server saat dirty
  const draftRef = useRef(draft);
  draftRef.current = draft;

  useEffect(() => {
    if (!dirty) return;
    setAutosaveStatus('saving');
    const timer = window.setTimeout(async () => {
      const payload: StoredDraft = {
        savedAt: new Date().toISOString(),
        article: draftRef.current,
      };
      try {
        window.localStorage.setItem(localDraftStorageKey, JSON.stringify(payload));
      } catch {
        // Abaikan bila kuota storage penuh
      }
      try {
        await fetch(`/api/admin/articles/draft/${encodeURIComponent(draftKey)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
          },
          body: JSON.stringify(payload),
        });
      } catch {
        // Tetap aman tersimpan lokal
      }
      setAutosaveStatus('saved');
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [dirty, draft, draftKey, localDraftStorageKey, csrfToken]);

  // Peringatan keluar tab jika ada perubahan belum disimpan
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const clearSavedDrafts = async () => {
    try {
      window.localStorage.removeItem(localDraftStorageKey);
    } catch {
      // Abaikan
    }
    try {
      await fetch(`/api/admin/articles/draft/${encodeURIComponent(draftKey)}`, {
        method: 'DELETE',
        headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : undefined,
      });
    } catch {
      // Abaikan
    }
  };

  const patchDraft = (updater: (prev: ArticleRecord) => ArticleRecord) => {
    setDraft((prev) => updater(prev));
    setDirty(true);
  };

  const handleTitleChange = (title: string) => {
    patchDraft((prev) => {
      const nextSlug = slugLocked ? prev.slug : slugify(title);
      return {
        ...prev,
        title,
        slug: nextSlug,
        seo: {
          ...prev.seo,
          canonicalUrl: nextSlug ? getCanonicalArticleUrl(siteOrigin, nextSlug) : prev.seo.canonicalUrl,
        },
      };
    });
  };

  const handleBodyChange = (nextBody: TipTapDoc) => {
    const mins = computeReadingMinutes(countDocWords(nextBody));
    patchDraft((prev) => ({
      ...prev,
      body: nextBody,
      bodyVersion: 2,
      readingMinutes: mins,
    }));
  };

  const addTagsFromString = (raw: string) => {
    const parts = raw
      .split(',')
      .map((t) => t.replace(/^#+/, '').trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    patchDraft((prev) => {
      const existing = prev.tags ?? [];
      const lower = new Set(existing.map((t) => t.toLowerCase()));
      const merged = [...existing];
      for (const p of parts) {
        if (!lower.has(p.toLowerCase()) && merged.length < 12) {
          lower.add(p.toLowerCase());
          merged.push(p);
        }
      }
      return { ...prev, tags: merged };
    });
  };

  const preflightChecks = useMemo(
    () => runArticleSeoPreflight(draft, allArticles, siteOrigin),
    [draft, allArticles, siteOrigin],
  );
  const criticalFails = preflightChecks.filter((c) => c.critical && c.status === 'fail');

  const handleRequestClose = () => {
    if (dirty) setConfirmDiscardOpen(true);
    else onClose();
  };

  const handleSubmit = async (overrideStatus?: ContentStatus) => {
    setErrorMsg(null);
    const nextStatus = overrideStatus ?? draft.status;
    const finalAuthor = (draft.authorName || draft.author || 'Tim Redaksi IX-H').trim();
    const finalSlug = slugify(draft.slug || draft.title);
    const pendingTag = tagInput.trim().replace(/^#+/, '');
    const tags = [...(draft.tags ?? [])];
    if (pendingTag && !tags.some((t) => t.toLowerCase() === pendingTag.toLowerCase())) {
      tags.push(pendingTag);
    }

    const toSave: ArticleRecord = {
      ...draft,
      slug: finalSlug,
      status: nextStatus,
      author: finalAuthor,
      authorName: finalAuthor,
      editorName: (draft.editorName || '').trim(),
      photographer: (draft.photographer || '').trim(),
      tags,
      body: draft.body ?? getArticleTipTapDoc(draft),
      bodyVersion: 2,
      readingMinutes: computeReadingMinutes(countDocWords(draft.body ?? getArticleTipTapDoc(draft))),
      seo: {
        ...draft.seo,
        canonicalUrl: draft.seo.canonicalUrl.trim() || getCanonicalArticleUrl(siteOrigin, finalSlug),
      },
    };

    if ((nextStatus === 'published' || nextStatus === 'scheduled') && criticalFails.length > 0) {
      setActiveTab('seo');
      setErrorMsg(
        `Perbaiki ${criticalFails.length} pemeriksaan penting sebelum menerbitkan artikel.`,
      );
      return;
    }
    if (!toSave.title.trim()) {
      setActiveTab('write');
      setErrorMsg('Judul artikel wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      await onSave(toSave);
      setDirty(false);
      await clearSavedDrafts();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan artikel.');
    } finally {
      setSaving(false);
    }
  };

  const previewPayload = useMemo<PublicSitePayload>(
    () => ({
      settings,
      stats: { students: settings.studentCount, officers: 0, galleryPhotos: 0, articlesAndEvents: allArticles.length },
      articles: allArticles,
      events: [],
      students: [],
      structure: [],
      gallery: [],
      guestbook: [],
    }),
    [settings, allArticles],
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={draft.id ? `Sunting artikel ${draft.title}` : 'Buat artikel baru'}
      className="fixed inset-0 z-50 bg-[#0F2542]/70 flex flex-col"
    >
      {/* Top Bar Modal */}
      <header className="bg-[#17365D] text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="Tutup editor"
            className="min-w-[42px] min-h-[42px] rounded-xl bg-white/10 hover:bg-white/20 inline-flex items-center justify-center cursor-pointer shrink-0"
          >
            <X size={19} />
          </button>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold truncate">
              {draft.id ? 'Sunting Artikel' : 'Tulis Artikel Baru'}
            </h2>
            <p className="text-xs text-white/75 truncate">
              {autosaveStatus === 'saving'
                ? 'Menyimpan draf otomatis...'
                : autosaveStatus === 'saved'
                  ? 'Draf otomatis tersimpan'
                  : dirty
                    ? 'Ada perubahan belum disimpan'
                    : 'Semua perubahan tersimpan'}
            </p>
          </div>
        </div>

        {/* Switcher Tab */}
        <div className="flex items-center gap-1 rounded-xl bg-[#0F2542] p-1">
          {([
            { id: 'write', label: 'Tulis', icon: <FileText size={14} /> },
            {
              id: 'seo',
              label: `SEO${criticalFails.length > 0 ? ` (${criticalFails.length})` : ''}`,
              icon: <SearchCheck size={14} />,
            },
            { id: 'preview', label: 'Pratinjau', icon: <Eye size={14} /> },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              aria-pressed={activeTab === t.id}
              className={`min-h-[38px] px-3 sm:px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeTab === t.id
                  ? 'bg-[#F5A31A] text-[#17365D]'
                  : 'text-white/85 hover:bg-white/10'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Tombol Simpan */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSubmit('draft')}
            className="min-h-[42px] px-3.5 sm:px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            Simpan Draf
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSubmit()}
            className="min-h-[42px] px-4 sm:px-5 rounded-xl bg-[#F5A31A] hover:bg-[#e5940d] text-[#17365D] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save size={14} />
            <span>{saving ? 'Menyimpan...' : draft.status === 'published' ? 'Terbitkan' : 'Simpan'}</span>
          </button>
        </div>
      </header>

      {/* Isi Utama Modal */}
      <div className="flex-1 overflow-y-auto bg-[#EAF1F8]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
          {/* Banner pemulihan draf otomatis */}
          {recoverableDraft && (
            <div className="rounded-2xl border border-[#245A92]/30 bg-white px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ixh-shadow-card">
              <div className="text-xs sm:text-sm text-[#17365D]">
                <strong>Ditemukan draf tersimpan otomatis</strong> dari{' '}
                <span className="tabular-nums">
                  {formatIndonesianShortDateTimeWib(recoverableDraft.savedAt)}
                </span>
                . Pulihkan perubahan tersebut?
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const body = getArticleTipTapDoc(recoverableDraft.article);
                    setDraft({ ...recoverableDraft.article, body, bodyVersion: 2 });
                    setDocRevisionKey(`recover-${Date.now()}`);
                    setDirty(true);
                    setRecoverableDraft(null);
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-[#17365D] text-white text-xs font-bold cursor-pointer"
                >
                  Pulihkan draf
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRecoverableDraft(null);
                    void clearSavedDrafts();
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Abaikan
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-semibold text-red-800 flex items-center justify-between gap-3"
            >
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-xs underline cursor-pointer shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {/* TAB TULIS */}
          {activeTab === 'write' && (
            <div className="space-y-5">
              {/* Kartu Judul & Ringkasan */}
              <div className="rounded-3xl bg-white p-5 sm:p-7 ixh-shadow-card space-y-4">
                <div>
                  <label htmlFor="art-title" className="block text-xs font-bold text-[#17365D] mb-1.5">
                    Judul Artikel *
                  </label>
                  <input
                    id="art-title"
                    type="text"
                    value={draft.title}
                    onChange={(e) => handleTitleChange(e.target.value)}
                    placeholder="Tulis judul berita atau pengumuman yang jelas dan informatif..."
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 font-newsreader text-xl sm:text-2xl font-bold text-[#17365D] focus-visible:outline-2 focus-visible:outline-[#245A92]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="art-slug" className="text-xs font-bold text-[#17365D]">
                      Slug URL (/berita/…)
                    </label>
                    <button
                      type="button"
                      onClick={() => setSlugLocked((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#245A92] hover:underline cursor-pointer"
                    >
                      {slugLocked ? <Lock size={12} /> : <Unlock size={12} />}
                      <span>{slugLocked ? 'Slug terkunci' : 'Ikuti judul otomatis'}</span>
                    </button>
                  </div>
                  <input
                    id="art-slug"
                    type="text"
                    value={draft.slug}
                    onChange={(e) => {
                      setSlugLocked(true);
                      const cleaned = slugify(e.target.value);
                      patchDraft((prev) => ({
                        ...prev,
                        slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                        seo: {
                          ...prev.seo,
                          canonicalUrl: cleaned ? getCanonicalArticleUrl(siteOrigin, cleaned) : prev.seo.canonicalUrl,
                        },
                      }));
                    }}
                    placeholder="judul-artikel-ix-h"
                    className="w-full rounded-xl border border-slate-200 px-3.5 min-h-[44px] text-xs sm:text-sm font-mono text-[#17365D]"
                  />
                </div>

                <div>
                  <label htmlFor="art-excerpt" className="block text-xs font-bold text-[#17365D] mb-1.5">
                    Ringkasan / Lead Artikel
                  </label>
                  <textarea
                    id="art-excerpt"
                    rows={2}
                    value={draft.excerpt}
                    onChange={(e) => patchDraft((prev) => ({ ...prev, excerpt: e.target.value }))}
                    placeholder="Teras berita singkat 1–2 kalimat yang tampil di bawah judul dan kartu arsip..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-[#334155]"
                  />
                </div>
              </div>

              {/* Editor TipTap Rich Text */}
              <Suspense fallback={<EditorLoadingFallback />}>
                <LazyTipTapArticleEditor
                  initialDoc={draft.body ?? getArticleTipTapDoc(draft)}
                  docRevisionKey={docRevisionKey}
                  allArticles={allArticles}
                  currentArticleId={draft.id}
                  mediaLibrary={mediaLibrary}
                  onUploadMedia={onUploadMedia}
                  onUploadFile={onUploadFile}
                  onChange={handleBodyChange}
                />
              </Suspense>

              {/* Metadata Publikasi, Byline & Tag (sama di seluler & desktop) */}
              <div className="rounded-3xl bg-white p-5 sm:p-7 ixh-shadow-card space-y-5">
                <h3 className="text-base font-extrabold text-[#17365D]">
                  Metadata Publikasi &amp; Redaksi
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="art-kind" className="block text-xs font-bold text-[#17365D] mb-1">
                      Jenis Konten
                    </label>
                    <select
                      id="art-kind"
                      value={draft.kind}
                      onChange={(e) =>
                        patchDraft((prev) => ({ ...prev, kind: e.target.value as ArticleKind }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 min-h-[44px] text-sm"
                    >
                      <option value="berita">Berita</option>
                      <option value="pengumuman">Pengumuman</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="art-category" className="block text-xs font-bold text-[#17365D] mb-1">
                      Kategori *
                    </label>
                    <input
                      id="art-category"
                      list="ixh-article-categories"
                      type="text"
                      value={draft.category}
                      onChange={(e) => patchDraft((prev) => ({ ...prev, category: e.target.value }))}
                      placeholder="Kegiatan Sekolah"
                      className="w-full rounded-xl border border-slate-200 px-3 min-h-[44px] text-sm"
                    />
                    <datalist id="ixh-article-categories">
                      {DEFAULT_CATEGORIES.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label htmlFor="art-status" className="block text-xs font-bold text-[#17365D] mb-1">
                      Status Publikasi
                    </label>
                    <select
                      id="art-status"
                      value={draft.status}
                      onChange={(e) =>
                        patchDraft((prev) => ({ ...prev, status: e.target.value as ContentStatus }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 min-h-[44px] text-sm"
                    >
                      <option value="draft">Draft</option>
                      <option value="review">Review</option>
                      <option value="scheduled">Terjadwal (Scheduled)</option>
                      <option value="published">Terbit (Published)</option>
                      <option value="archived">Arsip (Archived)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="art-author" className="block text-xs font-bold text-[#17365D] mb-1">
                      Penulis *
                    </label>
                    <input
                      id="art-author"
                      type="text"
                      value={draft.authorName ?? draft.author}
                      onChange={(e) =>
                        patchDraft((prev) => ({
                          ...prev,
                          authorName: e.target.value,
                          author: e.target.value,
                        }))
                      }
                      placeholder="Tim Redaksi IX-H"
                      className="w-full rounded-xl border border-slate-200 px-3 min-h-[44px] text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="art-editor" className="block text-xs font-bold text-[#17365D] mb-1">
                      Editor (opsional)
                    </label>
                    <input
                      id="art-editor"
                      type="text"
                      value={draft.editorName ?? ''}
                      onChange={(e) => patchDraft((prev) => ({ ...prev, editorName: e.target.value }))}
                      placeholder="Nama editor"
                      className="w-full rounded-xl border border-slate-200 px-3 min-h-[44px] text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="art-photo-credit" className="block text-xs font-bold text-[#17365D] mb-1">
                      Kredit Fotografer (opsional)
                    </label>
                    <input
                      id="art-photo-credit"
                      type="text"
                      value={draft.photographer ?? ''}
                      onChange={(e) => patchDraft((prev) => ({ ...prev, photographer: e.target.value }))}
                      placeholder="Dokumentasi IX-H"
                      className="w-full rounded-xl border border-slate-200 px-3 min-h-[44px] text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="art-pub-date" className="block text-xs font-bold text-[#17365D] mb-1">
                      Tanggal &amp; Jam Terbit (WIB)
                    </label>
                    <input
                      id="art-pub-date"
                      type="datetime-local"
                      value={isoToWibInputValue(draft.publishedAt)}
                      onChange={(e) =>
                        patchDraft((prev) => ({
                          ...prev,
                          publishedAt: toWibIsoString(e.target.value),
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 min-h-[44px] text-sm font-mono"
                    />
                  </div>

                  {draft.status === 'scheduled' && (
                    <div>
                      <label htmlFor="art-sched-date" className="block text-xs font-bold text-[#17365D] mb-1">
                        Jadwal Tayang Otomatis (WIB)
                      </label>
                      <input
                        id="art-sched-date"
                        type="datetime-local"
                        value={isoToWibInputValue(draft.scheduledFor || draft.publishedAt)}
                        onChange={(e) =>
                          patchDraft((prev) => ({
                            ...prev,
                            scheduledFor: toWibIsoString(e.target.value),
                          }))
                        }
                        className="w-full rounded-xl border border-slate-200 px-3 min-h-[44px] text-sm font-mono"
                      />
                    </div>
                  )}

                  <div className="flex items-center pt-5">
                    <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#17365D] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.featured}
                        onChange={(e) =>
                          patchDraft((prev) => ({ ...prev, featured: e.target.checked }))
                        }
                        className="w-4 h-4 accent-[#17365D]"
                      />
                      <span>Tandai sebagai artikel utama</span>
                    </label>
                  </div>
                </div>

                {/* Tags */}
                <div>
                  <label htmlFor="art-tags" className="block text-xs font-bold text-[#17365D] mb-1.5">
                    Tag Topik (pisahkan dengan koma atau Enter)
                  </label>
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    {(draft.tags ?? []).map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF1F8] text-[#17365D] px-3 py-1 text-xs font-semibold"
                      >
                        <span>#{tag}</span>
                        <button
                          type="button"
                          aria-label={`Hapus tag ${tag}`}
                          onClick={() =>
                            patchDraft((prev) => ({
                              ...prev,
                              tags: (prev.tags ?? []).filter((t) => t !== tag),
                            }))
                          }
                          className="text-slate-500 hover:text-red-700 cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      id="art-tags"
                      type="text"
                      value={tagInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val.includes(',')) {
                          addTagsFromString(val);
                          setTagInput('');
                        } else {
                          setTagInput(val);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addTagsFromString(tagInput);
                          setTagInput('');
                        }
                      }}
                      placeholder="Contoh: belajar, diskusi, spensari"
                      className="flex-1 rounded-xl border border-slate-200 px-3.5 min-h-[44px] text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        addTagsFromString(tagInput);
                        setTagInput('');
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-[#EAF1F8] hover:bg-[#17365D] text-[#17365D] hover:text-white text-xs font-bold cursor-pointer"
                    >
                      Tambah
                    </button>
                  </div>
                </div>
              </div>

              {/* Foto Utama */}
              <div className="rounded-3xl bg-white p-5 sm:p-7 ixh-shadow-card space-y-4">
                <h3 className="text-base font-extrabold text-[#17365D]">Foto Utama (Featured Image)</h3>
                {draft.featuredImage && (
                  <div className="relative rounded-2xl overflow-hidden border border-slate-200 aspect-video max-w-xl bg-[#EAF1F8]">
                    <img
                      src={draft.featuredImage}
                      alt={draft.featuredImageAlt || draft.title}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        patchDraft((prev) => ({
                          ...prev,
                          featuredImage: '',
                          featuredImageAlt: '',
                        }))
                      }
                      aria-label="Hapus foto utama"
                      className="absolute top-3 right-3 min-w-[38px] min-h-[38px] rounded-full bg-[#0F2542]/85 text-white inline-flex items-center justify-center cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#17365D] text-white text-xs font-bold cursor-pointer">
                    <Upload size={14} />
                    <span>{uploadingCover ? 'Mengunggah...' : 'Unggah Foto Utama'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={uploadingCover}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setErrorMsg(null);
                        setUploadingCover(true);
                        try {
                          const alt =
                            draft.featuredImageAlt?.trim() ||
                            draft.title.trim() ||
                            file.name.replace(/\.[^.]+$/, '');
                          const asset = await onUploadMedia(
                            file,
                            alt,
                            draft.featuredImageCredit?.trim() || 'Dokumentasi IX-H',
                          );
                          patchDraft((prev) => ({
                            ...prev,
                            featuredImage: asset.largeUrl || asset.url,
                            featuredImageAlt: prev.featuredImageAlt?.trim() || asset.altText,
                          }));
                        } catch (err) {
                          setErrorMsg(err instanceof Error ? err.message : 'Upload foto utama gagal.');
                        } finally {
                          setUploadingCover(false);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowMediaPicker((v) => !v)}
                    className="min-h-[44px] px-4 rounded-xl bg-[#EAF1F8] text-[#17365D] text-xs font-bold cursor-pointer"
                  >
                    {showMediaPicker ? 'Tutup Pustaka Media' : `Pilih dari Media (${imageAssets.length})`}
                  </button>
                </div>

                {showMediaPicker && imageAssets.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 max-h-48 overflow-y-auto p-2 rounded-2xl bg-slate-50 border border-slate-200">
                    {imageAssets.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          patchDraft((prev) => ({
                            ...prev,
                            featuredImage: m.largeUrl || m.url,
                            featuredImageAlt: prev.featuredImageAlt?.trim() || m.altText,
                          }));
                          setShowMediaPicker(false);
                        }}
                        className="rounded-xl overflow-hidden border border-slate-200 hover:border-[#F5A31A] cursor-pointer text-left bg-white"
                      >
                        <img src={m.thumbUrl || m.url} alt={m.altText} className="w-full h-20 object-cover" />
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#17365D] mb-1">
                      Alt Text Foto Utama *
                    </label>
                    <input
                      type="text"
                      value={draft.featuredImageAlt ?? ''}
                      onChange={(e) =>
                        patchDraft((prev) => ({ ...prev, featuredImageAlt: e.target.value }))
                      }
                      placeholder="Deskripsi singkat foto"
                      className="w-full rounded-xl border border-slate-200 px-3 min-h-[44px] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#17365D] mb-1">
                      Keterangan (Caption)
                    </label>
                    <input
                      type="text"
                      value={draft.featuredImageCaption ?? ''}
                      onChange={(e) =>
                        patchDraft((prev) => ({ ...prev, featuredImageCaption: e.target.value }))
                      }
                      placeholder="Opsional"
                      className="w-full rounded-xl border border-slate-200 px-3 min-h-[44px] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#17365D] mb-1">
                      Kredit Foto
                    </label>
                    <input
                      type="text"
                      value={draft.featuredImageCredit ?? ''}
                      onChange={(e) =>
                        patchDraft((prev) => ({ ...prev, featuredImageCredit: e.target.value }))
                      }
                      placeholder="Dokumentasi IX-H"
                      className="w-full rounded-xl border border-slate-200 px-3 min-h-[44px] text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB SEO & CHECKLIST */}
          {activeTab === 'seo' && (
            <div className="space-y-5">
              <div className="rounded-3xl bg-white p-5 sm:p-7 ixh-shadow-card space-y-3">
                <h3 className="text-base font-extrabold text-[#17365D]">
                  Pemeriksaan Pra-Terbit (SEO &amp; Kualitas)
                </h3>
                <ul className="divide-y divide-slate-100">
                  {preflightChecks.map((chk) => (
                    <li key={chk.id} className="py-3 flex items-start gap-3">
                      {chk.status === 'pass' ? (
                        <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
                      ) : chk.status === 'warn' ? (
                        <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle size={18} className="text-red-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="text-sm font-bold text-[#17365D]">{chk.label}</p>
                        <p className="text-xs text-slate-600 mt-0.5">{chk.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-3xl bg-white p-5 sm:p-7 ixh-shadow-card space-y-4">
                <h3 className="text-base font-extrabold text-[#17365D]">Metadata SEO &amp; OpenGraph</h3>
                <div>
                  <label className="block text-xs font-bold text-[#17365D] mb-1">SEO Title</label>
                  <input
                    type="text"
                    value={draft.seo.seoTitle}
                    onChange={(e) =>
                      patchDraft((prev) => ({
                        ...prev,
                        seo: { ...prev.seo, seoTitle: e.target.value },
                      }))
                    }
                    placeholder={draft.title}
                    className="w-full rounded-xl border border-slate-200 px-3.5 min-h-[44px] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#17365D] mb-1">Meta Description</label>
                  <textarea
                    rows={2}
                    value={draft.seo.metaDescription}
                    onChange={(e) =>
                      patchDraft((prev) => ({
                        ...prev,
                        seo: { ...prev.seo, metaDescription: e.target.value },
                      }))
                    }
                    placeholder={draft.excerpt}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#17365D] mb-1">Canonical URL</label>
                  <input
                    type="url"
                    value={draft.seo.canonicalUrl}
                    onChange={(e) =>
                      patchDraft((prev) => ({
                        ...prev,
                        seo: { ...prev.seo, canonicalUrl: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 min-h-[44px] text-xs font-mono"
                  />
                </div>
                <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#17365D]">
                  <input
                    type="checkbox"
                    checked={draft.seo.noIndex}
                    onChange={(e) =>
                      patchDraft((prev) => ({
                        ...prev,
                        seo: { ...prev.seo, noIndex: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 accent-[#17365D]"
                  />
                  <span>Sembunyikan dari mesin pencari (noindex)</span>
                </label>
              </div>

              {draft.revisions.length > 0 && (
                <div className="rounded-3xl bg-white p-5 sm:p-7 ixh-shadow-card space-y-3">
                  <h3 className="inline-flex items-center gap-2 text-base font-extrabold text-[#17365D]">
                    <History size={17} className="text-[#245A92]" />
                    <span>Riwayat Suntingan ({draft.revisions.length})</span>
                  </h3>
                  <ul className="divide-y divide-slate-100 text-xs">
                    {draft.revisions.slice(0, 10).map((rev, idx) => (
                      <li key={idx} className="py-2.5 flex items-center justify-between gap-3">
                        <span className="font-semibold text-[#17365D]">{rev.summary}</span>
                        <span className="text-slate-500 tabular-nums shrink-0">
                          {rev.editor} · {formatIndonesianShortDateTimeWib(rev.timestamp)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* TAB PRATINJAU */}
          {activeTab === 'preview' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 border border-slate-200">
                <span className="text-xs font-bold text-[#17365D]">
                  Pratinjau langsung menggunakan tampilan artikel publik
                </span>
                <div className="flex items-center gap-1.5">
                  {([
                    { id: 'desktop', label: 'Desktop', icon: <Monitor size={14} /> },
                    { id: 'tablet', label: 'Tablet', icon: <Tablet size={14} /> },
                    { id: 'mobile', label: 'Seluler', icon: <Smartphone size={14} /> },
                  ] as const).map((vp) => (
                    <button
                      key={vp.id}
                      type="button"
                      onClick={() => setPreviewViewport(vp.id)}
                      aria-pressed={previewViewport === vp.id}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                        previewViewport === vp.id
                          ? 'bg-[#17365D] text-[#F5A31A]'
                          : 'bg-[#EAF1F8] text-[#17365D]'
                      }`}
                    >
                      {vp.icon}
                      <span>{vp.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-center">
                <div
                  className={`w-full rounded-3xl overflow-hidden border border-slate-300 bg-white ixh-shadow-card transition-all ${
                    previewViewport === 'mobile'
                      ? 'max-w-[390px]'
                      : previewViewport === 'tablet'
                        ? 'max-w-[768px]'
                        : 'max-w-full'
                  }`}
                >
                  <ArticleDetailPage
                    slug={draft.slug || 'pratinjau'}
                    data={previewPayload}
                    previewArticle={draft}
                    isPreview
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal konfirmasi perubahan belum disimpan (tanpa window.confirm) */}
      {confirmDiscardOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Konfirmasi keluar tanpa menyimpan"
          className="fixed inset-0 z-[80] bg-[#0F2542]/65 flex items-center justify-center p-4"
        >
          <div className="max-w-md w-full rounded-3xl bg-white p-6 sm:p-7 ixh-shadow-card space-y-4">
            <h3 className="text-lg font-extrabold text-[#17365D]">
              Tutup editor sekarang?
            </h3>
            <p className="text-sm text-[#334155] leading-relaxed">
              Ada perubahan yang belum disimpan ke artikel resmi. Draf otomatis terakhir tetap tersedia saat Anda membuka editor kembali, kecuali Anda menyimpannya sekarang.
            </p>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="min-h-[44px] px-4 rounded-xl bg-[#EAF1F8] text-[#17365D] text-xs font-bold cursor-pointer"
              >
                Lanjut menulis
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscardOpen(false);
                  onClose();
                }}
                className="min-h-[44px] px-4 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
              >
                Tutup tanpa menyimpan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
