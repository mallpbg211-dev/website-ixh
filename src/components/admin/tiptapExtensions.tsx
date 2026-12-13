import React, { useRef } from 'react';
import {
  Node,
  mergeAttributes,
  type Editor,
  type Extensions,
} from '@tiptap/core';
import Blockquote from '@tiptap/extension-blockquote';
import CharacterCount from '@tiptap/extension-character-count';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import Highlight from '@tiptap/extension-highlight';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import {
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from '@tiptap/extension-table';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import TextAlign from '@tiptap/extension-text-align';
import {
  BackgroundColor,
  Color,
  FontFamily,
  FontSize,
  LineHeight,
  TextStyle,
} from '@tiptap/extension-text-style';
import Typography from '@tiptap/extension-typography';
import Underline from '@tiptap/extension-underline';
import StarterKit from '@tiptap/starter-kit';
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import Suggestion, { type SuggestionOptions } from '@tiptap/suggestion';
import { common, createLowlight } from 'lowlight';
import {
  AlertTriangle,
  Bookmark,
  FileDown,
  Images,
  Info,
  Pencil,
  Play,
  Quote,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  ALLOWED_CALLOUT_TONES,
  ALLOWED_CODE_LANGUAGES,
  ALLOWED_IMAGE_ALIGNS,
  ALLOWED_TEXT_ALIGNS,
  extractYouTubeId,
  formatFileSize,
  isValidArticleLinkHref,
  isValidHexColor,
  isValidInternalImageUrl,
  normalizeFontFamily,
  normalizeFontSize,
  normalizeLineHeight,
} from '../../lib/articleDoc';
import type { TipTapDoc, TipTapMark, TipTapNode } from '../../lib/types';

export const editorLowlight = createLowlight(common);

export interface SlashCommandItem {
  id: string;
  label: string;
  description: string;
  keywords: string[];
}

export const SLASH_COMMAND_ITEMS: SlashCommandItem[] = [
  { id: 'paragraph', label: 'Paragraf', description: 'Teks isi standar', keywords: ['p', 'teks', 'text'] },
  { id: 'h2', label: 'Subjudul Besar (H2)', description: 'Judul bagian utama artikel', keywords: ['heading', 'judul', 'h2'] },
  { id: 'h3', label: 'Subjudul Sedang (H3)', description: 'Sub-bagian di bawah H2', keywords: ['heading', 'judul', 'h3'] },
  { id: 'h4', label: 'Subjudul Kecil (H4)', description: 'Judul rincian kecil', keywords: ['heading', 'judul', 'h4'] },
  { id: 'bulletList', label: 'Daftar Poin', description: 'Daftar tak bernomor', keywords: ['ul', 'list', 'bullet'] },
  { id: 'orderedList', label: 'Daftar Bernomor', description: 'Daftar berurutan 1, 2, 3', keywords: ['ol', 'list', 'nomor', 'number'] },
  { id: 'taskList', label: 'Daftar Centang', description: 'Checklist tugas / persiapan', keywords: ['check', 'todo', 'task'] },
  { id: 'blockquote', label: 'Kutipan', description: 'Blok kutipan dengan sumber opsional', keywords: ['quote', 'kutip'] },
  { id: 'pullQuote', label: 'Kutipan Besar (Pull Quote)', description: 'Kutipan sorotan editorial besar', keywords: ['pullquote', 'highlight', 'sorotan'] },
  { id: 'callout', label: 'Kotak Catatan (Callout)', description: 'Info, peringatan, atau catatan penting', keywords: ['info', 'warning', 'note', 'catatan'] },
  { id: 'readAlso', label: 'Baca Juga', description: 'Kartu tautan ke artikel internal IX-H', keywords: ['related', 'internal', 'link', 'baca'] },
  { id: 'image', label: 'Gambar', description: 'Unggah atau pilih foto dari pustaka media', keywords: ['foto', 'photo', 'img'] },
  { id: 'photoGallery', label: 'Galeri 2–4 Foto', description: 'Grid foto sejajar dalam artikel', keywords: ['gallery', 'kolase', 'foto'] },
  { id: 'youtube', label: 'Video YouTube', description: 'Sematkan video YouTube ramah privasi', keywords: ['video', 'yt', 'embed'] },
  { id: 'fileAttachment', label: 'Lampiran File', description: 'Lampirkan PDF, Word, Excel, atau PPT', keywords: ['pdf', 'doc', 'dokumen', 'file', 'unduh'] },
  { id: 'table', label: 'Tabel 3×3', description: 'Sisipkan tabel data responsif', keywords: ['grid', 'jadwal', 'data'] },
  { id: 'codeBlock', label: 'Blok Kode', description: 'Cuplikan kode dengan penyorotan sintaks', keywords: ['code', 'pre', 'snippet'] },
  { id: 'horizontalRule', label: 'Garis Pemisah', description: 'Pembatas horizontal antarbagian', keywords: ['hr', 'divider', 'garis'] },
];

export type CustomNodeEditRequest =
  | { type: 'image'; pos: number; attrs: Record<string, unknown> }
  | { type: 'readAlso'; pos: number; attrs: Record<string, unknown> }
  | { type: 'callout'; pos: number; attrs: Record<string, unknown> }
  | { type: 'pullQuote'; pos: number; attrs: Record<string, unknown> }
  | { type: 'photoGallery'; pos: number; attrs: Record<string, unknown> }
  | { type: 'youtube'; pos: number; attrs: Record<string, unknown> };

interface NodeEditorCallbacks {
  onEditNode: (req: CustomNodeEditRequest) => void;
}

function createImageNodeView(callbacks: NodeEditorCallbacks) {
  return function ImageNodeView({ node, selected, updateAttributes, deleteNode, getPos }: NodeViewProps) {
    const figureRef = useRef<HTMLElement | null>(null);
    const src = String(node.attrs.src ?? '');
    const alt = String(node.attrs.alt ?? '');
    const caption = String(node.attrs.caption ?? '');
    const credit = String(node.attrs.credit ?? '');
    const align = (ALLOWED_IMAGE_ALIGNS as readonly string[]).includes(String(node.attrs.align))
      ? String(node.attrs.align)
      : 'full';
    const rawW = Number(node.attrs.width);
    const width = Number.isFinite(rawW) ? Math.min(100, Math.max(10, Math.round(rawW))) : 100;

    const startResize = (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const fig = figureRef.current;
      const parent = fig?.parentElement;
      if (!fig || !parent) return;
      const startX = e.clientX;
      const startWidthPx = fig.getBoundingClientRect().width;
      const parentWidthPx = Math.max(240, parent.getBoundingClientRect().width);
      e.currentTarget.setPointerCapture(e.pointerId);

      const onMove = (ev: PointerEvent) => {
        const delta = align === 'right' ? startX - ev.clientX : ev.clientX - startX;
        const pct = Math.round(((startWidthPx + delta) / parentWidthPx) * 100);
        const clamped = Math.min(100, Math.max(20, pct));
        updateAttributes({ width: clamped });
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    };

    const alignClass =
      align === 'left'
        ? 'mr-auto'
        : align === 'right'
          ? 'ml-auto'
          : 'mx-auto';

    return (
      <NodeViewWrapper
        as="figure"
        ref={figureRef}
        style={{ width: align === 'full' ? '100%' : `${width}%` }}
        className={`relative my-5 ${alignClass} max-w-full rounded-2xl transition-all ${
          selected ? 'ring-2 ring-[#245A92] ring-offset-2' : 'ring-1 ring-slate-200/80'
        }`}
        data-drag-handle
      >
        <div className="relative overflow-hidden rounded-2xl bg-[#EAF1F8]">
          {src ? (
            <img
              src={src}
              alt={alt}
              className="w-full h-auto block object-cover"
              draggable={false}
            />
          ) : (
            <div className="p-8 text-center text-sm text-slate-500">Gambar kosong</div>
          )}

          {/* Pointer-events corner resize handle (min 28x28 touch target) */}
          <button
            type="button"
            onPointerDown={startResize}
            aria-label={`Ubah lebar gambar (${width}%)`}
            title="Seret untuk mengubah lebar gambar"
            className="absolute bottom-2 right-2 min-w-[28px] min-h-[28px] rounded-lg bg-[#17365D]/90 hover:bg-[#F5A31A] text-white hover:text-[#17365D] border border-white/40 flex items-center justify-center cursor-ew-resize touch-none text-[11px] font-bold"
          >
            ↔
          </button>
        </div>

        {(caption || credit) && (
          <figcaption className="px-3 py-2 text-[13px] text-slate-600 leading-snug">
            {caption}
            {caption && credit ? ' — ' : ''}
            {credit && <span className="text-slate-500">Foto: {credit}</span>}
          </figcaption>
        )}

        {!alt.trim() && (
          <p className="px-3 py-1 text-xs font-semibold text-amber-800 bg-amber-50 border-t border-amber-200 rounded-b-2xl">
            Alt text belum diisi — klik &ldquo;Atur gambar&rdquo; untuk melengkapi aksesibilitas.
          </p>
        )}

        {selected && (
          <div
            contentEditable={false}
            className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl bg-[#0F2542] text-white p-1.5 text-xs"
          >
            {([
              { id: 'left', label: 'Kiri' },
              { id: 'center', label: 'Tengah' },
              { id: 'right', label: 'Kanan' },
              { id: 'full', label: 'Penuh' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  updateAttributes({
                    align: opt.id,
                    ...(opt.id === 'full' ? { width: 100 } : width === 100 ? { width: 60 } : {}),
                  })
                }
                className={`px-2.5 min-h-[34px] rounded-lg font-semibold cursor-pointer ${
                  align === opt.id ? 'bg-[#F5A31A] text-[#17365D]' : 'hover:bg-white/15'
                }`}
              >
                {opt.label}
              </button>
            ))}
            <span className="px-1.5 text-white/60 tabular-nums">{width}%</span>
            <button
              type="button"
              onClick={() => {
                const pos = typeof getPos === 'function' ? getPos() : undefined;
                if (typeof pos === 'number') {
                  callbacks.onEditNode({ type: 'image', pos, attrs: { ...node.attrs } });
                }
              }}
              className="ml-auto inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg bg-white/15 hover:bg-white/25 font-semibold cursor-pointer"
            >
              <Pencil size={12} /> Atur
            </button>
            <button
              type="button"
              onClick={() => deleteNode()}
              aria-label="Hapus gambar"
              className="inline-flex items-center justify-center min-w-[34px] min-h-[34px] rounded-lg bg-red-500/80 hover:bg-red-500 text-white cursor-pointer"
            >
              <Trash2 size={13} />
            </button>
          </div>
        )}
      </NodeViewWrapper>
    );
  };
}

function createYouTubeNodeView(callbacks: NodeEditorCallbacks) {
  return function YouTubeNodeView({ node, selected, deleteNode, getPos }: NodeViewProps) {
    const videoId = extractYouTubeId(node.attrs.videoId ?? node.attrs.src) ?? '';
    return (
      <NodeViewWrapper
        className={`my-5 rounded-2xl overflow-hidden border bg-[#0F2542] text-white ${
          selected ? 'ring-2 ring-[#245A92] ring-offset-2 border-[#245A92]' : 'border-slate-200'
        }`}
      >
        <div className="relative aspect-video flex items-center justify-center bg-[#0F2542]">
          {videoId && (
            <img
              src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
              alt="Pratinjau video YouTube"
              className="absolute inset-0 w-full h-full object-cover opacity-75"
              draggable={false}
            />
          )}
          <div className="relative z-10 flex flex-col items-center gap-2 text-center px-4">
            <span className="w-14 h-14 rounded-full bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center">
              <Play size={24} className="ml-0.5" />
            </span>
            <span className="rounded-full bg-[#0F2542]/85 px-3 py-1 text-xs font-mono">
              YouTube: {videoId || 'ID tidak valid'}
            </span>
          </div>
        </div>
        <div contentEditable={false} className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-[#0F2542]">
          <span className="text-white/80">Diputar via youtube-nocookie.com saat diklik pembaca</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const pos = typeof getPos === 'function' ? getPos() : undefined;
                if (typeof pos === 'number') {
                  callbacks.onEditNode({ type: 'youtube', pos, attrs: { ...node.attrs } });
                }
              }}
              className="px-2.5 min-h-[34px] rounded-lg bg-white/15 hover:bg-white/25 font-semibold cursor-pointer inline-flex items-center gap-1"
            >
              <Pencil size={12} /> Ubah
            </button>
            <button
              type="button"
              onClick={() => deleteNode()}
              aria-label="Hapus video YouTube"
              className="min-w-[34px] min-h-[34px] rounded-lg bg-red-500/80 hover:bg-red-500 text-white inline-flex items-center justify-center cursor-pointer"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>
      </NodeViewWrapper>
    );
  };
}

function createReadAlsoNodeView(callbacks: NodeEditorCallbacks) {
  return function ReadAlsoNodeView({ node, selected, deleteNode, getPos }: NodeViewProps) {
    const title = String(node.attrs.title ?? 'Artikel terkait');
    const slug = String(node.attrs.slug ?? '');
    const category = String(node.attrs.category ?? '');
    return (
      <NodeViewWrapper
        contentEditable={false}
        className={`my-5 rounded-2xl border-l-4 border-l-[#245A92] border border-slate-200 bg-[#EAF1F8]/70 px-4 py-3.5 flex items-center justify-between gap-3 ${
          selected ? 'ring-2 ring-[#245A92] ring-offset-2' : ''
        }`}
      >
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#245A92]">
            <Bookmark size={13} />
            <span>Baca juga{category ? ` · ${category}` : ''}</span>
          </p>
          <p className="mt-1 font-newsreader text-lg font-bold text-[#17365D] leading-snug">
            {title}
          </p>
          <p className="text-xs font-mono text-slate-500 truncate">/berita/{slug}</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              const pos = typeof getPos === 'function' ? getPos() : undefined;
              if (typeof pos === 'number') {
                callbacks.onEditNode({ type: 'readAlso', pos, attrs: { ...node.attrs } });
              }
            }}
            className="min-w-[36px] min-h-[36px] rounded-lg bg-white border border-slate-200 text-[#17365D] hover:bg-slate-50 inline-flex items-center justify-center cursor-pointer"
            aria-label="Ubah blok Baca juga"
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            onClick={() => deleteNode()}
            className="min-w-[36px] min-h-[36px] rounded-lg bg-red-50 text-red-700 hover:bg-red-100 inline-flex items-center justify-center cursor-pointer"
            aria-label="Hapus blok Baca juga"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </NodeViewWrapper>
    );
  };
}

function createCalloutNodeView(callbacks: NodeEditorCallbacks) {
  return function CalloutNodeView({ node, selected, deleteNode, getPos }: NodeViewProps) {
    const tone = String(node.attrs.tone ?? 'info');
    const title = String(node.attrs.title ?? '');
    const styles =
      tone === 'warning'
        ? { wrap: 'bg-amber-50 border-amber-400 text-amber-950', icon: <AlertTriangle size={16} className="text-amber-700" />, label: 'Peringatan' }
        : tone === 'important'
          ? { wrap: 'bg-[#17365D]/8 border-[#17365D] text-[#17365D]', icon: <Sparkles size={16} className="text-[#17365D]" />, label: 'Penting' }
          : { wrap: 'bg-[#EAF1F8] border-[#245A92] text-[#17365D]', icon: <Info size={16} className="text-[#245A92]" />, label: 'Info' };

    return (
      <NodeViewWrapper
        className={`my-5 rounded-2xl border-l-4 p-4 ${styles.wrap} ${
          selected ? 'ring-2 ring-[#245A92] ring-offset-2' : ''
        }`}
      >
        <div contentEditable={false} className="flex items-center justify-between gap-2 mb-2">
          <span className="inline-flex items-center gap-2 text-sm font-bold">
            {styles.icon}
            <span>{title || styles.label}</span>
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const pos = typeof getPos === 'function' ? getPos() : undefined;
                if (typeof pos === 'number') {
                  callbacks.onEditNode({ type: 'callout', pos, attrs: { ...node.attrs } });
                }
              }}
              className="px-2 min-h-[32px] rounded-lg bg-white/80 text-xs font-semibold text-[#17365D] hover:bg-white cursor-pointer"
            >
              Atur
            </button>
            <button
              type="button"
              onClick={() => deleteNode()}
              aria-label="Hapus kotak catatan"
              className="min-w-[32px] min-h-[32px] rounded-lg bg-white/80 text-red-700 hover:bg-red-50 inline-flex items-center justify-center cursor-pointer"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>
        <NodeViewContent className="text-sm text-[#334155] [&>p]:my-1" />
      </NodeViewWrapper>
    );
  };
}

function createPullQuoteNodeView(callbacks: NodeEditorCallbacks) {
  return function PullQuoteNodeView({ node, selected, deleteNode, getPos }: NodeViewProps) {
    const quote = String(node.attrs.quote ?? '');
    const attribution = String(node.attrs.attribution ?? '');
    return (
      <NodeViewWrapper
        contentEditable={false}
        className={`my-6 border-l-4 border-[#F5A31A] pl-5 pr-3 py-3 bg-[#EAF1F8]/40 rounded-r-2xl flex items-start justify-between gap-3 ${
          selected ? 'ring-2 ring-[#245A92] ring-offset-2' : ''
        }`}
      >
        <div>
          <Quote size={20} className="text-[#245A92] mb-1.5" />
          <p className="font-newsreader italic text-xl sm:text-2xl text-[#17365D] leading-snug">
            &ldquo;{quote}&rdquo;
          </p>
          {attribution && (
            <p className="mt-2 text-sm font-semibold text-[#245A92]">— {attribution}</p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              const pos = typeof getPos === 'function' ? getPos() : undefined;
              if (typeof pos === 'number') {
                callbacks.onEditNode({ type: 'pullQuote', pos, attrs: { ...node.attrs } });
              }
            }}
            aria-label="Ubah kutipan besar"
            className="min-w-[36px] min-h-[36px] rounded-lg bg-white border border-slate-200 text-[#17365D] inline-flex items-center justify-center cursor-pointer"
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            onClick={() => deleteNode()}
            aria-label="Hapus kutipan besar"
            className="min-w-[36px] min-h-[36px] rounded-lg bg-red-50 text-red-700 inline-flex items-center justify-center cursor-pointer"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </NodeViewWrapper>
    );
  };
}

function FileAttachmentNodeView({ node, selected, deleteNode }: NodeViewProps) {
  const filename = String(node.attrs.filename ?? 'Lampiran');
  const sizeBytes = Number(node.attrs.sizeBytes ?? 0);
  return (
    <NodeViewWrapper
      contentEditable={false}
      className={`my-4 rounded-2xl border border-slate-200 bg-white px-4 py-3 flex items-center justify-between gap-3 ${
        selected ? 'ring-2 ring-[#245A92] ring-offset-2' : ''
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-10 h-10 rounded-xl bg-[#EAF1F8] text-[#17365D] inline-flex items-center justify-center shrink-0">
          <FileDown size={18} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-bold text-[#17365D] truncate">{filename}</p>
          <p className="text-xs text-slate-500">{formatFileSize(sizeBytes)} · Lampiran dokumen</p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => deleteNode()}
        aria-label={`Hapus lampiran ${filename}`}
        className="min-w-[36px] min-h-[36px] rounded-lg bg-red-50 text-red-700 inline-flex items-center justify-center cursor-pointer shrink-0"
      >
        <Trash2 size={14} />
      </button>
    </NodeViewWrapper>
  );
}

function createPhotoGalleryNodeView(callbacks: NodeEditorCallbacks) {
  return function PhotoGalleryNodeView({ node, selected, deleteNode, getPos }: NodeViewProps) {
    const images = Array.isArray(node.attrs.images)
      ? (node.attrs.images as Array<{ src: string; alt?: string; caption?: string }>)
      : [];
    const columns = Number(node.attrs.columns) === 3 ? 3 : Number(node.attrs.columns) === 4 ? 4 : 2;
    const caption = String(node.attrs.caption ?? '');
    const gridClass =
      columns === 4
        ? 'grid-cols-2 sm:grid-cols-4'
        : columns === 3
          ? 'grid-cols-2 sm:grid-cols-3'
          : 'grid-cols-2';

    return (
      <NodeViewWrapper
        contentEditable={false}
        className={`my-5 rounded-2xl border border-slate-200 bg-slate-50 p-3 ${
          selected ? 'ring-2 ring-[#245A92] ring-offset-2' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#17365D]">
            <Images size={14} className="text-[#245A92]" />
            <span>Galeri {images.length} foto ({columns} kolom)</span>
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const pos = typeof getPos === 'function' ? getPos() : undefined;
                if (typeof pos === 'number') {
                  callbacks.onEditNode({ type: 'photoGallery', pos, attrs: { ...node.attrs } });
                }
              }}
              className="px-2.5 min-h-[32px] rounded-lg bg-white border border-slate-200 font-semibold text-[#17365D] cursor-pointer"
            >
              Atur
            </button>
            <button
              type="button"
              onClick={() => deleteNode()}
              aria-label="Hapus galeri foto"
              className="min-w-[32px] min-h-[32px] rounded-lg bg-red-50 text-red-700 inline-flex items-center justify-center cursor-pointer"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>
        <div className={`grid ${gridClass} gap-2.5`}>
          {images.map((img, i) => (
            <div key={i} className="rounded-xl overflow-hidden bg-white border border-slate-200">
              <img
                src={img.src}
                alt={img.alt || ''}
                className="w-full aspect-[4/3] object-cover block"
                draggable={false}
              />
              {img.caption && (
                <p className="px-2 py-1 text-xs text-slate-600 truncate">{img.caption}</p>
              )}
            </div>
          ))}
        </div>
        {caption && <p className="mt-2 text-xs text-slate-600 text-center">{caption}</p>}
      </NodeViewWrapper>
    );
  };
}

export function createArticleTipTapExtensions(options: {
  placeholder: string;
  onEditNode: (req: CustomNodeEditRequest) => void;
  slashRender: SuggestionOptions<SlashCommandItem>['render'];
  onSlashSelect: (editor: Editor, item: SlashCommandItem) => void;
}): Extensions {
  const callbacks: NodeEditorCallbacks = { onEditNode: options.onEditNode };

  const CustomBlockquote = Blockquote.extend({
    addAttributes() {
      return {
        attribution: {
          default: null,
          parseHTML: (el) => el.getAttribute('data-attribution'),
          renderHTML: (attrs) =>
            attrs.attribution ? { 'data-attribution': String(attrs.attribution) } : {},
        },
      };
    },
  });

  const CustomImage = Image.extend({
    addAttributes() {
      return {
        src: { default: null },
        alt: { default: '' },
        title: { default: null },
        caption: {
          default: '',
          parseHTML: (el) => el.getAttribute('data-caption') ?? '',
        },
        credit: {
          default: '',
          parseHTML: (el) => el.getAttribute('data-credit') ?? '',
        },
        width: {
          default: 100,
          parseHTML: (el) => {
            const raw = el.getAttribute('data-width');
            const n = raw ? Number(raw) : 100;
            return Number.isFinite(n) && n >= 10 && n <= 100 ? n : 100;
          },
        },
        align: {
          default: 'full',
          parseHTML: (el) => {
            const raw = el.getAttribute('data-align') ?? 'full';
            return (ALLOWED_IMAGE_ALIGNS as readonly string[]).includes(raw) ? raw : 'full';
          },
        },
      };
    },
    addNodeView() {
      return ReactNodeViewRenderer(createImageNodeView(callbacks));
    },
  });

  const CustomYouTube = Node.create({
    name: 'youtube',
    group: 'block',
    atom: true,
    selectable: true,
    draggable: true,
    addAttributes() {
      return {
        videoId: { default: '' },
        src: { default: '' },
        start: { default: 0 },
      };
    },
    parseHTML() {
      return [{ tag: 'div[data-youtube-id]' }];
    },
    renderHTML({ HTMLAttributes }) {
      return ['div', mergeAttributes({ 'data-youtube-id': HTMLAttributes.videoId })];
    },
    addNodeView() {
      return ReactNodeViewRenderer(createYouTubeNodeView(callbacks));
    },
  });

  const ReadAlsoNode = Node.create({
    name: 'readAlso',
    group: 'block',
    atom: true,
    selectable: true,
    draggable: true,
    addAttributes() {
      return {
        articleId: { default: '' },
        slug: { default: '' },
        title: { default: '' },
        category: { default: '' },
      };
    },
    parseHTML() {
      return [{ tag: 'aside[data-read-also]' }];
    },
    renderHTML({ HTMLAttributes }) {
      return ['aside', mergeAttributes({ 'data-read-also': HTMLAttributes.slug })];
    },
    addNodeView() {
      return ReactNodeViewRenderer(createReadAlsoNodeView(callbacks));
    },
  });

  const CalloutNode = Node.create({
    name: 'callout',
    group: 'block',
    content: 'block+',
    defining: true,
    addAttributes() {
      return {
        tone: { default: 'info' },
        title: { default: '' },
      };
    },
    parseHTML() {
      return [{ tag: 'div[data-callout]' }];
    },
    renderHTML({ HTMLAttributes }) {
      return ['div', mergeAttributes({ 'data-callout': HTMLAttributes.tone }), 0];
    },
    addNodeView() {
      return ReactNodeViewRenderer(createCalloutNodeView(callbacks));
    },
  });

  const PullQuoteNode = Node.create({
    name: 'pullQuote',
    group: 'block',
    atom: true,
    selectable: true,
    draggable: true,
    addAttributes() {
      return {
        quote: { default: '' },
        attribution: { default: '' },
      };
    },
    parseHTML() {
      return [{ tag: 'figure[data-pull-quote]' }];
    },
    renderHTML() {
      return ['figure', { 'data-pull-quote': 'true' }];
    },
    addNodeView() {
      return ReactNodeViewRenderer(createPullQuoteNodeView(callbacks));
    },
  });

  const FileAttachmentNode = Node.create({
    name: 'fileAttachment',
    group: 'block',
    atom: true,
    selectable: true,
    draggable: true,
    addAttributes() {
      return {
        url: { default: '' },
        filename: { default: '' },
        sizeBytes: { default: 0 },
        mimeType: { default: 'application/octet-stream' },
      };
    },
    parseHTML() {
      return [{ tag: 'div[data-file-attachment]' }];
    },
    renderHTML({ HTMLAttributes }) {
      return ['div', mergeAttributes({ 'data-file-attachment': HTMLAttributes.url })];
    },
    addNodeView() {
      return ReactNodeViewRenderer(FileAttachmentNodeView);
    },
  });

  const PhotoGalleryNode = Node.create({
    name: 'photoGallery',
    group: 'block',
    atom: true,
    selectable: true,
    draggable: true,
    addAttributes() {
      return {
        images: { default: [] },
        columns: { default: 2 },
        caption: { default: '' },
      };
    },
    parseHTML() {
      return [{ tag: 'div[data-photo-gallery]' }];
    },
    renderHTML() {
      return ['div', { 'data-photo-gallery': 'true' }];
    },
    addNodeView() {
      return ReactNodeViewRenderer(createPhotoGalleryNodeView(callbacks));
    },
  });

  const SlashCommandExtension = Node.create({
    name: 'slashCommandTrigger',
    addProseMirrorPlugins() {
      return [
        Suggestion<SlashCommandItem>({
          editor: this.editor,
          char: '/',
          startOfLine: false,
          items: ({ query }) => {
            const q = query.trim().toLowerCase();
            if (!q) return SLASH_COMMAND_ITEMS;
            return SLASH_COMMAND_ITEMS.filter(
              (item) =>
                item.label.toLowerCase().includes(q) ||
                item.description.toLowerCase().includes(q) ||
                item.keywords.some((k) => k.includes(q)),
            );
          },
          command: ({ editor, range, props }) => {
            editor.chain().focus().deleteRange(range).run();
            options.onSlashSelect(editor, props);
          },
          render: options.slashRender,
        }),
      ];
    },
  });

  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4] },
      codeBlock: false,
      blockquote: false,
      link: false,
      underline: false,
    }),
    Underline,
    Link.configure({
      openOnClick: false,
      autolink: true,
      defaultProtocol: 'https',
      protocols: ['http', 'https', 'mailto', 'tel'],
      HTMLAttributes: {
        rel: 'noopener noreferrer',
      },
      isAllowedUri: (url) => isValidArticleLinkHref(url),
    }),
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({ types: ['heading', 'paragraph'] }),
    TextStyle,
    Color,
    BackgroundColor,
    FontFamily,
    FontSize,
    LineHeight,
    Subscript,
    Superscript,
    Table.configure({ resizable: true }),
    TableRow,
    TableHeader,
    TableCell,
    TaskList,
    TaskItem.configure({ nested: true }),
    Placeholder.configure({
      placeholder: options.placeholder,
    }),
    CharacterCount,
    Typography,
    CodeBlockLowlight.configure({
      lowlight: editorLowlight,
      defaultLanguage: 'plaintext',
    }),
    CustomBlockquote,
    CustomImage,
    CustomYouTube,
    ReadAlsoNode,
    CalloutNode,
    PullQuoteNode,
    FileAttachmentNode,
    PhotoGalleryNode,
    SlashCommandExtension,
  ];
}

function rgbStringToHex(raw: string): string | null {
  const trimmed = raw.trim();
  if (isValidHexColor(trimmed)) return trimmed.toUpperCase();
  const shortHex = /^#([0-9a-fA-F]{3})$/.exec(trimmed);
  if (shortHex) {
    const [r, g, b] = shortHex[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/.exec(trimmed);
  if (!rgb) return null;
  const toHex = (v: string) =>
    Math.min(255, Math.max(0, Number.parseInt(v, 10)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(rgb[1])}${toHex(rgb[2])}${toHex(rgb[3])}`.toUpperCase();
}

/**
 * Membersihkan HTML hasil tempel (paste) dari Microsoft Word / Google Docs
 * agar gaya `mso-*`, script/style, dan font/ukuran di luar whitelist terbuang rapi.
 */
export function cleanPastedHtml(html: string): string {
  if (typeof DOMParser === 'undefined') return html;
  const stripped = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<o:p>[\s\S]*?<\/o:p>/gi, '');
  const parser = new DOMParser();
  const doc = parser.parseFromString(stripped, 'text/html');

  doc.querySelectorAll('script, style, meta, link, title, iframe, object, embed, form, xml').forEach((el) => {
    el.remove();
  });

  const walk = (el: Element) => {
    el.removeAttribute('class');
    el.removeAttribute('id');
    el.removeAttribute('lang');
    for (const attr of Array.from(el.attributes)) {
      if (attr.name.startsWith('on') || attr.name.startsWith('data-') || attr.name.startsWith('aria-')) {
        el.removeAttribute(attr.name);
      }
    }

    if (el instanceof HTMLElement && el.getAttribute('style')) {
      const kept: string[] = [];
      const style = el.style;
      const colorHex = style.color ? rgbStringToHex(style.color) : null;
      if (colorHex) kept.push(`color: ${colorHex}`);
      const bgHex = style.backgroundColor ? rgbStringToHex(style.backgroundColor) : null;
      if (bgHex && bgHex !== '#FFFFFF') kept.push(`background-color: ${bgHex}`);
      const fontFamily = normalizeFontFamily(style.fontFamily);
      if (fontFamily) kept.push(`font-family: ${fontFamily}`);
      const fontSize = normalizeFontSize(style.fontSize);
      if (fontSize) kept.push(`font-size: ${fontSize}`);
      const lineHeight = normalizeLineHeight(style.lineHeight);
      if (lineHeight) kept.push(`line-height: ${lineHeight}`);
      const align = style.textAlign?.toLowerCase();
      if (align && (ALLOWED_TEXT_ALIGNS as readonly string[]).includes(align)) {
        kept.push(`text-align: ${align}`);
      }
      if (style.fontWeight === 'bold' || Number(style.fontWeight) >= 600) {
        kept.push('font-weight: bold');
      }
      if (style.fontStyle === 'italic') {
        kept.push('font-style: italic');
      }
      if (style.textDecoration.includes('underline')) {
        kept.push('text-decoration: underline');
      }
      if (kept.length > 0) el.setAttribute('style', kept.join('; '));
      else el.removeAttribute('style');
    }

    if (el.tagName === 'IMG') {
      const src = el.getAttribute('src') ?? '';
      if (!isValidInternalImageUrl(src, { allowDemo: true, allowAssets: true })) {
        el.remove();
        return;
      }
    }

    if (el.tagName === 'A') {
      const href = el.getAttribute('href') ?? '';
      if (!isValidArticleLinkHref(href)) {
        el.removeAttribute('href');
      }
    }

    for (const child of Array.from(el.children)) {
      walk(child);
    }
  };

  for (const child of Array.from(doc.body.children)) {
    walk(child);
  }
  return doc.body.innerHTML;
}

/**
 * Menormalkan output JSON TipTap sebelum disimpan atau dikirim ke server
 * agar atribut tetap sesuai whitelist (mis. konversi rgb() ke hex 6 digit).
 */
export function normalizeTipTapDocForSave(raw: TipTapDoc): TipTapDoc {
  const cleanMark = (mark: TipTapMark): TipTapMark | null => {
    const attrs = mark.attrs ?? {};
    switch (mark.type) {
      case 'bold':
      case 'italic':
      case 'underline':
      case 'strike':
      case 'code':
      case 'subscript':
      case 'superscript':
        return { type: mark.type };
      case 'highlight': {
        const hex = typeof attrs.color === 'string' ? rgbStringToHex(attrs.color) : null;
        return hex ? { type: 'highlight', attrs: { color: hex } } : { type: 'highlight' };
      }
      case 'link': {
        if (!isValidArticleLinkHref(attrs.href)) return null;
        const out: Record<string, unknown> = { href: String(attrs.href).trim() };
        if (attrs.target === '_blank' || attrs.target === '_self') out.target = attrs.target;
        if (typeof attrs.rel === 'string' && attrs.rel.trim()) out.rel = attrs.rel.trim();
        else if (out.target === '_blank') out.rel = 'noopener noreferrer';
        if (typeof attrs.title === 'string' && attrs.title.trim()) out.title = attrs.title.trim();
        return { type: 'link', attrs: out };
      }
      case 'textStyle': {
        const out: Record<string, unknown> = {};
        if (typeof attrs.color === 'string') {
          const hex = rgbStringToHex(attrs.color);
          if (hex) out.color = hex;
        }
        if (typeof attrs.backgroundColor === 'string') {
          const hex = rgbStringToHex(attrs.backgroundColor);
          if (hex) out.backgroundColor = hex;
        }
        const ff = normalizeFontFamily(attrs.fontFamily);
        if (ff) out.fontFamily = ff;
        const fs = normalizeFontSize(attrs.fontSize);
        if (fs) out.fontSize = fs;
        const lh = normalizeLineHeight(attrs.lineHeight);
        if (lh) out.lineHeight = lh;
        return Object.keys(out).length > 0 ? { type: 'textStyle', attrs: out } : null;
      }
      default:
        return null;
    }
  };

  const cleanNode = (node: TipTapNode): TipTapNode | null => {
    const attrs = node.attrs ?? {};
    const children = Array.isArray(node.content)
      ? node.content.map(cleanNode).filter((n): n is TipTapNode => n !== null)
      : undefined;

    if (node.type === 'text') {
      const marks = Array.isArray(node.marks)
        ? node.marks.map(cleanMark).filter((m): m is TipTapMark => m !== null)
        : undefined;
      return {
        type: 'text',
        text: node.text ?? '',
        ...(marks && marks.length > 0 ? { marks } : {}),
      };
    }

    const withChildren = (base: TipTapNode): TipTapNode =>
      children && children.length > 0 ? { ...base, content: children } : base;

    switch (node.type) {
      case 'paragraph': {
        const out: Record<string, unknown> = {};
        if (typeof attrs.textAlign === 'string' && (ALLOWED_TEXT_ALIGNS as readonly string[]).includes(attrs.textAlign)) {
          out.textAlign = attrs.textAlign;
        }
        const lh = normalizeLineHeight(attrs.lineHeight);
        if (lh) out.lineHeight = lh;
        return withChildren(Object.keys(out).length ? { type: 'paragraph', attrs: out } : { type: 'paragraph' });
      }
      case 'heading': {
        const lvl = Number(attrs.level);
        const level = lvl === 1 || lvl === 2 || lvl === 3 || lvl === 4 ? lvl : 2;
        const out: Record<string, unknown> = { level };
        if (typeof attrs.textAlign === 'string' && (ALLOWED_TEXT_ALIGNS as readonly string[]).includes(attrs.textAlign)) {
          out.textAlign = attrs.textAlign;
        }
        const lh = normalizeLineHeight(attrs.lineHeight);
        if (lh) out.lineHeight = lh;
        return withChildren({ type: 'heading', attrs: out });
      }
      case 'orderedList': {
        const startNum = Number(attrs.start);
        const start = Number.isInteger(startNum) && startNum >= 1 && startNum <= 9999 ? startNum : 1;
        return withChildren({ type: 'orderedList', attrs: { start } });
      }
      case 'taskItem':
        return withChildren({ type: 'taskItem', attrs: { checked: Boolean(attrs.checked) } });
      case 'blockquote': {
        const attr = typeof attrs.attribution === 'string' ? attrs.attribution.trim() : '';
        return withChildren(attr ? { type: 'blockquote', attrs: { attribution: attr } } : { type: 'blockquote' });
      }
      case 'codeBlock': {
        const lang = typeof attrs.language === 'string' ? attrs.language.toLowerCase() : 'plaintext';
        const safeLang = (ALLOWED_CODE_LANGUAGES as readonly string[]).includes(lang) ? lang : 'plaintext';
        return withChildren({ type: 'codeBlock', attrs: { language: safeLang } });
      }
      case 'tableHeader':
      case 'tableCell': {
        const out: Record<string, unknown> = {};
        if (typeof attrs.colspan === 'number' && attrs.colspan >= 1) out.colspan = Math.round(attrs.colspan);
        if (typeof attrs.rowspan === 'number' && attrs.rowspan >= 1) out.rowspan = Math.round(attrs.rowspan);
        if (Array.isArray(attrs.colwidth)) out.colwidth = attrs.colwidth;
        if (typeof attrs.backgroundColor === 'string') {
          const hex = rgbStringToHex(attrs.backgroundColor);
          if (hex) out.backgroundColor = hex;
        }
        return withChildren(Object.keys(out).length ? { type: node.type, attrs: out } : { type: node.type });
      }
      case 'image': {
        const src = typeof attrs.src === 'string' ? attrs.src.trim() : '';
        if (!src) return null;
        const rawW = Number(attrs.width);
        const width = Number.isFinite(rawW) && rawW >= 10 && rawW <= 100 ? Math.round(rawW) : 100;
        const align = (ALLOWED_IMAGE_ALIGNS as readonly string[]).includes(String(attrs.align))
          ? String(attrs.align)
          : 'full';
        return {
          type: 'image',
          attrs: {
            src,
            alt: String(attrs.alt ?? '').trim(),
            caption: String(attrs.caption ?? '').trim(),
            credit: String(attrs.credit ?? '').trim(),
            width,
            align,
          },
        };
      }
      case 'youtube': {
        const vid = extractYouTubeId(attrs.videoId ?? attrs.src);
        if (!vid) return null;
        const startNum = Number(attrs.start);
        return {
          type: 'youtube',
          attrs: {
            videoId: vid,
            src: `https://www.youtube.com/watch?v=${vid}`,
            start: Number.isFinite(startNum) && startNum > 0 ? Math.floor(startNum) : 0,
          },
        };
      }
      case 'readAlso':
        return {
          type: 'readAlso',
          attrs: {
            articleId: String(attrs.articleId ?? ''),
            slug: String(attrs.slug ?? ''),
            title: String(attrs.title ?? '').trim(),
            category: String(attrs.category ?? '').trim(),
          },
        };
      case 'callout': {
        const tone = (ALLOWED_CALLOUT_TONES as readonly string[]).includes(String(attrs.tone))
          ? String(attrs.tone)
          : 'info';
        return withChildren({
          type: 'callout',
          attrs: { tone, title: String(attrs.title ?? '').trim() },
        });
      }
      case 'pullQuote':
        return {
          type: 'pullQuote',
          attrs: {
            quote: String(attrs.quote ?? '').trim(),
            attribution: String(attrs.attribution ?? '').trim(),
          },
        };
      case 'fileAttachment':
        return {
          type: 'fileAttachment',
          attrs: {
            url: String(attrs.url ?? '').trim(),
            filename: String(attrs.filename ?? '').trim(),
            sizeBytes: Math.max(0, Number(attrs.sizeBytes) || 0),
            mimeType: String(attrs.mimeType ?? 'application/octet-stream'),
          },
        };
      case 'photoGallery': {
        const images = Array.isArray(attrs.images)
          ? (attrs.images as Array<{ src?: string; alt?: string; caption?: string }>)
              .slice(0, 4)
              .map((i) => ({
                src: String(i.src ?? '').trim(),
                alt: String(i.alt ?? '').trim(),
                caption: String(i.caption ?? '').trim(),
              }))
              .filter((i) => Boolean(i.src))
          : [];
        const cols = Number(attrs.columns);
        return {
          type: 'photoGallery',
          attrs: {
            images,
            columns: cols === 3 || cols === 4 ? cols : 2,
            caption: String(attrs.caption ?? '').trim(),
          },
        };
      }
      case 'bulletList':
      case 'taskList':
      case 'listItem':
      case 'horizontalRule':
      case 'hardBreak':
      case 'table':
      case 'tableRow':
        return withChildren({ type: node.type });
      default:
        return null;
    }
  };

  const content = Array.isArray(raw.content)
    ? raw.content.map(cleanNode).filter((n): n is TipTapNode => n !== null)
    : [];
  return {
    type: 'doc',
    content: content.length > 0 ? content : [{ type: 'paragraph' }],
  };
}

/**
 * Memindahkan blok tingkat atas (top-level block) tempat kursor berada ke atas atau ke bawah.
 */
export function moveTopLevelBlock(editor: Editor, direction: 'up' | 'down'): boolean {
  const { state, view } = editor;
  const { doc, selection } = state;
  const $from = selection.$from;
  if (doc.childCount < 2) return false;
  const index = $from.depth >= 1 ? $from.index(0) : -1;
  if (index < 0) return false;
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= doc.childCount) return false;

  const positions: number[] = [];
  let offset = 0;
  for (let i = 0; i < doc.childCount; i++) {
    positions.push(offset);
    offset += doc.child(i).nodeSize;
  }

  const firstIdx = Math.min(index, targetIndex);
  const secondIdx = Math.max(index, targetIndex);
  const firstNode = doc.child(firstIdx);
  const secondNode = doc.child(secondIdx);
  const startPos = positions[firstIdx];
  const endPos = positions[secondIdx] + secondNode.nodeSize;

  const tr = state.tr.replaceWith(startPos, endPos, [secondNode, firstNode]);
  const newBlockPos = direction === 'up' ? startPos + 1 : startPos + secondNode.nodeSize + 1;
  try {
    const resolved = tr.doc.resolve(Math.min(newBlockPos, tr.doc.content.size));
    tr.setSelection(selection.constructor === state.selection.constructor
      ? (state.selection.constructor as typeof import('@tiptap/pm/state').TextSelection).near(resolved)
      : state.selection);
  } catch {
    // Fallback aman bila node adalah atom
  }
  view.dispatch(tr.scrollIntoView());
  editor.commands.focus();
  return true;
}
