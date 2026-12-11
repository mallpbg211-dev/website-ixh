import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  Heading,
  Image as ImageIcon,
  List,
  Monitor,
  Plus,
  Quote,
  Save,
  Smartphone,
  Trash2,
  Type,
  X,
  XCircle,
} from 'lucide-react';
import {
  formatIndonesianDate,
  getCanonicalArticleUrl,
  runArticleSeoPreflight,
  slugify,
} from '../../lib/cmsLogic';
import type {
  ArticleKind,
  ArticleRecord,
  ContentBlock,
  ContentBlockType,
  ContentStatus,
  MediaAsset,
} from '../../lib/types';

interface ArticleEditorModalProps {
  initialArticle: ArticleRecord;
  allArticles: ArticleRecord[];
  siteOrigin: string;
  mediaLibrary: MediaAsset[];
  onUploadMedia: (file: File, altText: string, credit: string) => Promise<MediaAsset>;
  onSave: (article: ArticleRecord) => Promise<void>;
  onClose: () => void;
}

export function ArticleEditorModal({
  initialArticle,
  allArticles,
  siteOrigin,
  mediaLibrary,
  onUploadMedia,
  onSave,
  onClose,
}: ArticleEditorModalProps) {
  const [draft, setDraft] = useState<ArticleRecord>(() => ({ ...initialArticle }));
  const [slugLocked, setSlugLocked] = useState(Boolean(initialArticle.slug));
  const [activePanel, setActivePanel] = useState<'editor' | 'seo' | 'preview'>('editor');
  const [previewWidth, setPreviewWidth] = useState<'desktop' | 'mobile'>('desktop');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadAlt, setUploadAlt] = useState('');
  const [uploadCredit, setUploadCredit] = useState('Dokumentasi IX-H');
  const [uploading, setUploading] = useState(false);

  const preflightChecks = useMemo(
    () => runArticleSeoPreflight(draft, allArticles, siteOrigin),
    [draft, allArticles, siteOrigin],
  );

  const criticalFailures = preflightChecks.filter((c) => c.critical && c.status === 'fail');

  const updateTitle = (title: string) => {
    setDraft((prev) => {
      const nextSlug = slugLocked ? prev.slug : slugify(title);
      return {
        ...prev,
        title,
        slug: nextSlug,
        seo: {
          ...prev.seo,
          seoTitle: prev.seo.seoTitle === prev.title || !prev.seo.seoTitle ? title : prev.seo.seoTitle,
          canonicalUrl: getCanonicalArticleUrl(siteOrigin, nextSlug),
        },
      };
    });
  };

  const addBlock = (type: ContentBlockType) => {
    const newBlock: ContentBlock = {
      id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      level: type === 'heading' ? 2 : undefined,
      text: type === 'list' || type === 'image' ? undefined : '',
      items: type === 'list' ? [''] : undefined,
      ordered: type === 'list' ? false : undefined,
    };
    setDraft((prev) => ({ ...prev, blocks: [...prev.blocks, newBlock] }));
  };

  const updateBlock = (id: string, patch: Partial<ContentBlock>) => {
    setDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  };

  const moveBlock = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= draft.blocks.length) return;
    setDraft((prev) => {
      const next = [...prev.blocks];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...prev, blocks: next };
    });
  };

  const removeBlock = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.filter((b) => b.id !== id),
    }));
  };

  const handleFeaturedFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const alt = uploadAlt.trim() || draft.featuredImageAlt?.trim() || draft.title.trim();
    if (!alt) {
      setError('Isi alt text gambar terlebih dahulu sebelum mengunggah foto.');
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const asset = await onUploadMedia(file, alt, uploadCredit);
      setDraft((prev) => ({
        ...prev,
        featuredImage: asset.url,
        featuredImageAlt: asset.altText,
        featuredImageCredit: asset.credit,
      }));
      setUploadAlt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (targetStatus?: ContentStatus) => {
    setError(null);
    const nextDraft: ArticleRecord = {
      ...draft,
      status: targetStatus ?? draft.status,
      slug: slugify(draft.slug || draft.title),
      seo: {
        ...draft.seo,
        seoTitle: draft.seo.seoTitle || draft.title,
        metaDescription: draft.seo.metaDescription || draft.excerpt,
        canonicalUrl:
          draft.seo.canonicalUrl ||
          getCanonicalArticleUrl(siteOrigin, slugify(draft.slug || draft.title)),
      },
    };

    if (nextDraft.status === 'published' && criticalFailures.length > 0) {
      setError(
        `Periksa checklist pra-publikasi terlebih dahulu: ${criticalFailures[0].label} (${criticalFailures[0].detail})`,
      );
      setActivePanel('seo');
      return;
    }

    setSaving(true);
    try {
      await onSave(nextDraft);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan artikel.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F2542]/70 flex items-center justify-center p-2 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Editor Artikel CMS IX-H"
    >
      <div className="w-full max-w-6xl rounded-3xl bg-white shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Header Bar */}
        <div className="bg-[#17365D] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#F5A31A]">
              Editor Editorial IX-H
            </p>
            <h2 className="text-lg font-extrabold text-white truncate">
              {draft.title || 'Artikel Baru'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'editor', label: 'Konten & Blok' },
              { id: 'seo', label: `SEO & Checklist (${criticalFailures.length} isu)` },
              { id: 'preview', label: 'Pratinjau' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActivePanel(tab.id as 'editor' | 'seo' | 'preview')}
                className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                  activePanel === tab.id
                    ? 'bg-[#F5A31A] text-[#17365D]'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {tab.label}
              </button>
            ))}

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup editor artikel"
              className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 inline-flex items-center justify-center focus-visible:outline-[#F5A31A] cursor-pointer ml-2"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        {error && (
          <div role="alert" className="bg-red-50 border-b border-red-200 px-6 py-3 text-xs font-semibold text-red-800">
            {error}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activePanel === 'editor' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Main Editor */}
              <div className="lg:col-span-8 space-y-5">
                <div>
                  <label htmlFor="art-title" className="block text-xs font-bold uppercase tracking-wider text-[#17365D] mb-1.5">
                    Judul Artikel *
                  </label>
                  <input
                    id="art-title"
                    type="text"
                    value={draft.title}
                    onChange={(e) => updateTitle(e.target.value)}
                    placeholder="Contoh: Kegiatan Class Meeting Semester Ganjil IX-H"
                    className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-base font-bold text-[#17365D] focus:outline-2 focus:outline-[#3978B9]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="art-slug" className="block text-xs font-bold uppercase tracking-wider text-[#17365D] mb-1.5">
                      Slug URL
                    </label>
                    <input
                      id="art-slug"
                      type="text"
                      value={draft.slug}
                      onChange={(e) => {
                        setSlugLocked(true);
                        const clean = slugify(e.target.value);
                        setDraft((prev) => ({
                          ...prev,
                          slug: clean,
                          seo: {
                            ...prev.seo,
                            canonicalUrl: getCanonicalArticleUrl(siteOrigin, clean),
                          },
                        }));
                      }}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-xs text-[#17365D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="art-author" className="block text-xs font-bold uppercase tracking-wider text-[#17365D] mb-1.5">
                      Penulis / Redaksi *
                    </label>
                    <input
                      id="art-author"
                      type="text"
                      value={draft.author}
                      onChange={(e) => setDraft((prev) => ({ ...prev, author: e.target.value }))}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-[#17365D]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="art-excerpt" className="block text-xs font-bold uppercase tracking-wider text-[#17365D] mb-1.5">
                    Ringkasan (Excerpt)
                  </label>
                  <textarea
                    id="art-excerpt"
                    rows={2}
                    value={draft.excerpt}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        excerpt: e.target.value,
                        seo: {
                          ...prev.seo,
                          metaDescription:
                            prev.seo.metaDescription === prev.excerpt || !prev.seo.metaDescription
                              ? e.target.value
                              : prev.seo.metaDescription,
                        },
                      }))
                    }
                    placeholder="Ringkasan singkat kegiatan (1-2 kalimat)..."
                    className="w-full rounded-2xl border border-slate-200 px-4 py-2.5 text-sm text-[#334155]"
                  />
                </div>

                {/* Structured Block Editor */}
                <div className="rounded-2xl border border-slate-200 p-5 bg-slate-50/60">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <h3 className="text-sm font-extrabold text-[#17365D]">
                      Blok Isi Artikel Terstruktur
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => addBlock('paragraph')}
                        className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#17365D] hover:bg-[#EAF1F8] cursor-pointer"
                      >
                        <Type size={13} aria-hidden="true" /> Paragraf
                      </button>
                      <button
                        type="button"
                        onClick={() => addBlock('heading')}
                        className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#17365D] hover:bg-[#EAF1F8] cursor-pointer"
                      >
                        <Heading size={13} aria-hidden="true" /> Subjudul
                      </button>
                      <button
                        type="button"
                        onClick={() => addBlock('list')}
                        className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#17365D] hover:bg-[#EAF1F8] cursor-pointer"
                      >
                        <List size={13} aria-hidden="true" /> Daftar
                      </button>
                      <button
                        type="button"
                        onClick={() => addBlock('blockquote')}
                        className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#17365D] hover:bg-[#EAF1F8] cursor-pointer"
                      >
                        <Quote size={13} aria-hidden="true" /> Kutipan
                      </button>
                      <button
                        type="button"
                        onClick={() => addBlock('image')}
                        className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#17365D] hover:bg-[#EAF1F8] cursor-pointer"
                      >
                        <ImageIcon size={13} aria-hidden="true" /> Gambar
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {draft.blocks.map((block, idx) => (
                      <div key={block.id} className="rounded-2xl bg-white p-4 border border-slate-200">
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="font-mono text-[11px] font-bold uppercase text-[#3978B9]">
                            {idx + 1}. {block.type}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveBlock(idx, -1)}
                              aria-label="Naikkan blok"
                              className="p-1 rounded hover:bg-slate-100 cursor-pointer"
                            >
                              <ArrowUp size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveBlock(idx, 1)}
                              aria-label="Turunkan blok"
                              className="p-1 rounded hover:bg-slate-100 cursor-pointer"
                            >
                              <ArrowDown size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeBlock(block.id)}
                              aria-label="Hapus blok"
                              className="p-1 rounded text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        {block.type === 'heading' && (
                          <div className="flex gap-2">
                            <select
                              value={block.level ?? 2}
                              onChange={(e) =>
                                updateBlock(block.id, { level: Number(e.target.value) as 2 | 3 })
                              }
                              className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-bold text-[#17365D]"
                            >
                              <option value={2}>H2</option>
                              <option value={3}>H3</option>
                            </select>
                            <input
                              type="text"
                              value={block.text ?? ''}
                              onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                              placeholder="Tulis subjudul..."
                              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-[#17365D]"
                            />
                          </div>
                        )}

                        {block.type === 'paragraph' && (
                          <textarea
                            rows={3}
                            value={block.text ?? ''}
                            onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                            placeholder="Tulis paragraf artikel dengan fakta yang jelas..."
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#334155]"
                          />
                        )}

                        {block.type === 'blockquote' && (
                          <div className="space-y-2">
                            <textarea
                              rows={2}
                              value={block.text ?? ''}
                              onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                              placeholder="Kutipan narasumber atau siswa..."
                              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm italic text-[#17365D]"
                            />
                            <input
                              type="text"
                              value={block.attribution ?? ''}
                              onChange={(e) => updateBlock(block.id, { attribution: e.target.value })}
                              placeholder="Sumber kutipan (opsional)"
                              className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                            />
                          </div>
                        )}

                        {block.type === 'list' && (
                          <div className="space-y-2">
                            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#17365D]">
                              <input
                                type="checkbox"
                                checked={Boolean(block.ordered)}
                                onChange={(e) => updateBlock(block.id, { ordered: e.target.checked })}
                              />
                              <span>Daftar bernomor (1, 2, 3...)</span>
                            </label>
                            <textarea
                              rows={3}
                              value={(block.items ?? []).join('\n')}
                              onChange={(e) =>
                                updateBlock(block.id, { items: e.target.value.split('\n') })
                              }
                              placeholder="Satu poin per baris..."
                              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                            />
                          </div>
                        )}

                        {block.type === 'image' && (
                          <div className="space-y-2">
                            <div className="flex flex-wrap gap-2">
                              <input
                                type="text"
                                value={block.imageUrl ?? ''}
                                onChange={(e) => updateBlock(block.id, { imageUrl: e.target.value })}
                                placeholder="URL gambar (pilih dari pustaka media atau tempel URL)"
                                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                              />
                              {mediaLibrary.length > 0 && (
                                <select
                                  value=""
                                  onChange={(e) => {
                                    const picked = mediaLibrary.find((m) => m.url === e.target.value);
                                    if (picked) {
                                      updateBlock(block.id, {
                                        imageUrl: picked.url,
                                        imageAlt: picked.altText,
                                        imageCredit: picked.credit,
                                      });
                                    }
                                  }}
                                  className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                                >
                                  <option value="">Pilih dari Media...</option>
                                  {mediaLibrary.map((m) => (
                                    <option key={m.id} value={m.url}>
                                      {m.filename}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                            <input
                              type="text"
                              value={block.imageAlt ?? ''}
                              onChange={(e) => updateBlock(block.id, { imageAlt: e.target.value })}
                              placeholder="Alt text deskriptif (wajib untuk aksesibilitas)"
                              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={block.imageCaption ?? ''}
                                onChange={(e) =>
                                  updateBlock(block.id, { imageCaption: e.target.value })
                                }
                                placeholder="Keterangan foto (opsional)"
                                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                              />
                              <input
                                type="text"
                                value={block.imageCredit ?? ''}
                                onChange={(e) =>
                                  updateBlock(block.id, { imageCredit: e.target.value })
                                }
                                placeholder="Kredit foto (opsional)"
                                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Metadata & Media Sidebar */}
              <div className="lg:col-span-4 space-y-5">
                <div className="rounded-2xl bg-[#EAF1F8] p-5 space-y-4">
                  <h3 className="text-sm font-extrabold text-[#17365D]">Metadata Publikasi</h3>

                  <div>
                    <label htmlFor="art-kind" className="block text-xs font-bold text-[#17365D] mb-1">
                      Jenis Konten
                    </label>
                    <select
                      id="art-kind"
                      value={draft.kind}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, kind: e.target.value as ArticleKind }))
                      }
                      className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-[#17365D]"
                    >
                      <option value="berita">Berita / Laporan</option>
                      <option value="pengumuman">Pengumuman</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="art-category" className="block text-xs font-bold text-[#17365D] mb-1">
                      Kategori
                    </label>
                    <input
                      id="art-category"
                      type="text"
                      value={draft.category}
                      onChange={(e) => setDraft((prev) => ({ ...prev, category: e.target.value }))}
                      placeholder="Kegiatan Sekolah, Akademik, Prestasi, Seni"
                      className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-[#17365D]"
                    />
                  </div>

                  <div>
                    <label htmlFor="art-status" className="block text-xs font-bold text-[#17365D] mb-1">
                      Status Editorial
                    </label>
                    <select
                      id="art-status"
                      value={draft.status}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, status: e.target.value as ContentStatus }))
                      }
                      className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-sm text-[#17365D]"
                    >
                      <option value="draft">Draft</option>
                      <option value="review">Menunggu Tinjauan (Review)</option>
                      <option value="scheduled">Terjadwal</option>
                      <option value="published">Diterbitkan (Published)</option>
                      <option value="archived">Diarsipkan</option>
                    </select>
                  </div>

                  {draft.status === 'scheduled' && (
                    <div>
                      <label htmlFor="art-sched" className="block text-xs font-bold text-[#17365D] mb-1">
                        Jadwal Terbit
                      </label>
                      <input
                        id="art-sched"
                        type="datetime-local"
                        value={(draft.scheduledFor || '').slice(0, 16)}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            scheduledFor: e.target.value ? new Date(e.target.value).toISOString() : undefined,
                          }))
                        }
                        className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs text-[#17365D]"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="art-pubdate" className="block text-xs font-bold text-[#17365D] mb-1">
                      Tanggal Publikasi
                    </label>
                    <input
                      id="art-pubdate"
                      type="date"
                      value={draft.publishedAt.slice(0, 10)}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          publishedAt: e.target.value
                            ? new Date(`${e.target.value}T08:00:00Z`).toISOString()
                            : prev.publishedAt,
                        }))
                      }
                      className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs text-[#17365D]"
                    />
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-bold text-[#17365D]">
                    <input
                      type="checkbox"
                      checked={draft.featured}
                      onChange={(e) => setDraft((prev) => ({ ...prev, featured: e.target.checked }))}
                    />
                    <span>Tampilkan di Kegiatan Unggulan Beranda</span>
                  </label>
                </div>

                {/* Featured Image & Upload */}
                <div className="rounded-2xl bg-[#EAF1F8] p-5 space-y-3">
                  <h3 className="text-sm font-extrabold text-[#17365D]">Gambar Utama</h3>
                  {draft.featuredImage && (
                    <img
                      src={draft.featuredImage}
                      alt={draft.featuredImageAlt || 'Pratinjau gambar utama'}
                      className="w-full h-36 object-cover rounded-xl"
                    />
                  )}
                  <input
                    type="text"
                    value={draft.featuredImage ?? ''}
                    onChange={(e) => setDraft((prev) => ({ ...prev, featuredImage: e.target.value }))}
                    placeholder="URL gambar utama"
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={draft.featuredImageAlt ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, featuredImageAlt: e.target.value }))
                    }
                    placeholder="Alt text gambar utama *"
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  />
                  <div className="pt-2 border-t border-slate-200/70 space-y-2">
                    <p className="text-[11px] font-bold uppercase text-[#245A92]">
                      Atau Unggah Foto Baru (JPG/PNG/WebP)
                    </p>
                    <input
                      type="text"
                      value={uploadAlt}
                      onChange={(e) => setUploadAlt(e.target.value)}
                      placeholder="Alt text untuk foto unggahan"
                      className="w-full rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={uploadCredit}
                      onChange={(e) => setUploadCredit(e.target.value)}
                      placeholder="Kredit foto"
                      className="w-full rounded-xl bg-white border border-slate-200 px-3 py-1.5 text-xs"
                    />
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploading}
                      onChange={handleFeaturedFileUpload}
                      className="block w-full text-xs text-[#17365D]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activePanel === 'seo' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 space-y-4">
                <h3 className="text-base font-extrabold text-[#17365D]">
                  Pengaturan SEO &amp; Open Graph
                </h3>
                <div>
                  <label htmlFor="seo-title" className="block text-xs font-bold text-[#17365D] mb-1">
                    SEO Title
                  </label>
                  <input
                    id="seo-title"
                    type="text"
                    value={draft.seo.seoTitle}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        seo: { ...prev.seo, seoTitle: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="seo-desc" className="block text-xs font-bold text-[#17365D] mb-1">
                    Meta Description
                  </label>
                  <textarea
                    id="seo-desc"
                    rows={3}
                    value={draft.seo.metaDescription}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        seo: { ...prev.seo, metaDescription: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="seo-canon" className="block text-xs font-bold text-[#17365D] mb-1">
                    Canonical URL
                  </label>
                  <input
                    id="seo-canon"
                    type="text"
                    value={draft.seo.canonicalUrl}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        seo: { ...prev.seo, canonicalUrl: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-xs"
                  />
                </div>
                <label className="flex items-start gap-2.5 rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-[#17365D]">
                  <input
                    type="checkbox"
                    checked={draft.seo.noIndex}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        seo: { ...prev.seo, noIndex: e.target.checked },
                      }))
                    }
                    className="mt-0.5"
                  />
                  <span>
                    <strong>Tandai noindex (kasus khusus)</strong>: Jika dicentang, halaman ini dikecualikan dari sitemap.xml dan disarankan tidak diindeks mesin pencari.
                  </span>
                </label>

                {/* Approximate Search Snippet Preview */}
                <div className="rounded-2xl border border-slate-200 p-5 bg-white">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Perkiraan Cuplikan Pencarian (Hanya Simulasi)
                  </p>
                  <p className="text-xs font-mono text-emerald-700 truncate">
                    {draft.seo.canonicalUrl || getCanonicalArticleUrl(siteOrigin, draft.slug || 'artikel')}
                  </p>
                  <p className="mt-1 text-lg font-semibold text-blue-700 leading-snug">
                    {draft.seo.seoTitle || draft.title || 'Judul Artikel IX-H'}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {draft.seo.metaDescription ||
                      draft.excerpt ||
                      'Ringkasan artikel akan tampil di sini.'}
                  </p>
                </div>
              </div>

              <div className="lg:col-span-6 space-y-4">
                <h3 className="text-base font-extrabold text-[#17365D]">
                  Checklist Pra-Publikasi &amp; Kualitas Editorial
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Checklist ini membantu memastikan kelengkapan teknis dan keakuratan data sebelum terbit. Lolos pengecekan tidak menjamin peringkat atau pengindeksan otomatis oleh Google.
                </p>

                <ul className="space-y-2.5">
                  {preflightChecks.map((check) => (
                    <li
                      key={check.id}
                      className="rounded-2xl border border-slate-200 p-3.5 flex items-start gap-3 bg-slate-50/70"
                    >
                      {check.status === 'pass' ? (
                        <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
                      ) : check.status === 'warn' ? (
                        <AlertTriangle size={18} className="text-[#F5A31A] shrink-0 mt-0.5" />
                      ) : (
                        <XCircle size={18} className="text-red-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#17365D]">{check.label}</p>
                        <p className="text-xs text-slate-600 mt-0.5 break-words">{check.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {activePanel === 'preview' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-[#3978B9]">
                  Pratinjau Tata Letak Artikel
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewWidth('desktop')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                      previewWidth === 'desktop'
                        ? 'bg-[#17365D] text-white'
                        : 'bg-[#EAF1F8] text-[#17365D]'
                    }`}
                  >
                    <Monitor size={14} /> Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewWidth('mobile')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                      previewWidth === 'mobile'
                        ? 'bg-[#17365D] text-white'
                        : 'bg-[#EAF1F8] text-[#17365D]'
                    }`}
                  >
                    <Smartphone size={14} /> Seluler (390px)
                  </button>
                </div>
              </div>

              <div
                className={`mx-auto rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 shadow-inner ${
                  previewWidth === 'mobile' ? 'max-w-[390px]' : 'max-w-3xl'
                }`}
              >
                <p className="font-mono text-xs text-slate-500">
                  {draft.category} · {formatIndonesianDate(draft.publishedAt)} · {draft.author}
                </p>
                <h1 className="mt-3 font-[var(--font-newsreader)] text-3xl font-bold text-[#17365D] leading-tight">
                  {draft.title || 'Judul Artikel'}
                </h1>
                {draft.excerpt && (
                  <p className="mt-3 font-[var(--font-newsreader)] text-base text-slate-600">
                    {draft.excerpt}
                  </p>
                )}
                {draft.featuredImage && (
                  <img
                    src={draft.featuredImage}
                    alt={draft.featuredImageAlt || draft.title}
                    className="mt-6 w-full rounded-2xl aspect-[16/9] object-cover"
                  />
                )}
                <div className="mt-6 space-y-4 font-[var(--font-newsreader)] text-[#334155]">
                  {draft.blocks.map((b) => {
                    if (b.type === 'heading') {
                      return (
                        <h2 key={b.id} className="text-xl font-bold text-[#17365D]">
                          {b.text}
                        </h2>
                      );
                    }
                    if (b.type === 'list') {
                      return (
                        <ul key={b.id} className="list-disc pl-5 space-y-1">
                          {(b.items ?? []).map((it, i) => (
                            <li key={i}>{it}</li>
                          ))}
                        </ul>
                      );
                    }
                    if (b.type === 'blockquote') {
                      return (
                        <blockquote key={b.id} className="rounded-xl bg-[#EAF1F8] p-4 italic">
                          {b.text}
                        </blockquote>
                      );
                    }
                    if (b.type === 'image' && b.imageUrl) {
                      return (
                        <img
                          key={b.id}
                          src={b.imageUrl}
                          alt={b.imageAlt || ''}
                          className="w-full rounded-xl"
                        />
                      );
                    }
                    return <p key={b.id}>{b.text}</p>;
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="border-t border-slate-200 bg-slate-50 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => handleSave('draft')}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full border border-[#17365D]/25 bg-white px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#17365D] hover:bg-[#EAF1F8] cursor-pointer"
          >
            <Save size={14} /> Simpan Draft
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActivePanel('preview')}
              className="inline-flex items-center gap-2 rounded-full bg-[#EAF1F8] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#17365D] cursor-pointer"
            >
              <Eye size={14} /> Pratinjau
            </button>
            <button
              type="button"
              onClick={() => handleSave()}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-full bg-[#17365D] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#0F2542] cursor-pointer"
            >
              <Save size={14} /> {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
            {draft.status !== 'published' && (
              <button
                type="button"
                onClick={() => handleSave('published')}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-full bg-[#F5A31A] px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-[#17365D] hover:bg-[#e5940d] cursor-pointer"
              >
                <Plus size={14} /> Terbitkan Sekarang
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
