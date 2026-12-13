import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  Copy,
  FileDown,
  Hash,
  Info,
  Play,
  Sparkles,
} from 'lucide-react';
import {
  ALLOWED_IMAGE_ALIGNS,
  ALLOWED_TEXT_ALIGNS,
  extractDocToc,
  extractYouTubeId,
  formatFileSize,
  getArticleTipTapDoc,
  isValidArticleLinkHref,
  isValidHexColor,
  isValidInternalFileUrl,
  isValidInternalImageUrl,
  normalizeFontFamily,
  normalizeFontSize,
  normalizeLineHeight,
} from '../../lib/articleDoc';
import { AppLink } from '../../lib/router';
import type { ArticleRecord, TipTapMark, TipTapNode } from '../../lib/types';

function getBlockTextStyle(attrs?: Record<string, unknown>): React.CSSProperties | undefined {
  if (!attrs) return undefined;
  const style: React.CSSProperties = {};
  if (typeof attrs.textAlign === 'string' && (ALLOWED_TEXT_ALIGNS as readonly string[]).includes(attrs.textAlign)) {
    style.textAlign = attrs.textAlign as React.CSSProperties['textAlign'];
  }
  const lh = normalizeLineHeight(attrs.lineHeight);
  if (lh) {
    style.lineHeight = lh;
  }
  return Object.keys(style).length > 0 ? style : undefined;
}

function getInlineTextStyle(attrs?: Record<string, unknown>): React.CSSProperties | undefined {
  if (!attrs) return undefined;
  const style: React.CSSProperties = {};
  if (isValidHexColor(attrs.color)) style.color = attrs.color;
  if (isValidHexColor(attrs.backgroundColor)) {
    style.backgroundColor = attrs.backgroundColor;
    style.padding = '0.05em 0.2em';
    style.borderRadius = '3px';
  }
  const ff = normalizeFontFamily(attrs.fontFamily);
  if (ff) style.fontFamily = ff;
  const fs = normalizeFontSize(attrs.fontSize);
  if (fs) style.fontSize = fs;
  const lh = normalizeLineHeight(attrs.lineHeight);
  if (lh) style.lineHeight = lh;
  return Object.keys(style).length > 0 ? style : undefined;
}

function renderTextWithMarks(text: string, marks: TipTapMark[] | undefined, key: string): React.ReactNode {
  let out: React.ReactNode = text;
  if (!Array.isArray(marks) || marks.length === 0) return out;

  marks.forEach((mark, idx) => {
    const mk = `${key}-m${idx}`;
    switch (mark.type) {
      case 'bold':
        out = <strong key={mk}>{out}</strong>;
        break;
      case 'italic':
        out = <em key={mk}>{out}</em>;
        break;
      case 'underline':
        out = <u key={mk}>{out}</u>;
        break;
      case 'strike':
        out = <s key={mk}>{out}</s>;
        break;
      case 'code':
        out = <code key={mk}>{out}</code>;
        break;
      case 'subscript':
        out = <sub key={mk}>{out}</sub>;
        break;
      case 'superscript':
        out = <sup key={mk}>{out}</sup>;
        break;
      case 'highlight': {
        const bg = isValidHexColor(mark.attrs?.color) ? mark.attrs.color : '#FEF08A';
        out = (
          <mark key={mk} style={{ backgroundColor: bg }}>
            {out}
          </mark>
        );
        break;
      }
      case 'textStyle': {
        const st = getInlineTextStyle(mark.attrs);
        out = st ? (
          <span key={mk} style={st}>
            {out}
          </span>
        ) : (
          <React.Fragment key={mk}>{out}</React.Fragment>
        );
        break;
      }
      case 'link': {
        const rawHref = typeof mark.attrs?.href === 'string' ? mark.attrs.href.trim() : '';
        if (!isValidArticleLinkHref(rawHref)) break;
        const title = typeof mark.attrs?.title === 'string' ? mark.attrs.title : undefined;
        const isInternalPath = rawHref.startsWith('/') && !rawHref.startsWith('//');
        const isHash = rawHref.startsWith('#');
        const openBlank = mark.attrs?.target === '_blank' && !isHash;

        if (isInternalPath && !openBlank) {
          out = (
            <AppLink key={mk} href={rawHref} title={title}>
              {out}
            </AppLink>
          );
        } else {
          out = (
            <a
              key={mk}
              href={rawHref}
              title={title}
              target={openBlank ? '_blank' : undefined}
              rel={openBlank || (!isInternalPath && !isHash) ? 'noopener noreferrer' : undefined}
            >
              {out}
            </a>
          );
        }
        break;
      }
      default:
        break;
    }
  });

  return out;
}

function CodeBlockFigure({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard mungkin diblokir di konteks non-HTTPS
    }
  };

  return (
    <div className="my-6 rounded-2xl overflow-hidden bg-[#0F2542] border border-[#17365D]/30 clear-both">
      <div className="flex items-center justify-between px-4 py-2 bg-[#09182D] border-b border-white/10 text-xs font-sans">
        <span className="font-mono font-semibold text-[#F5A31A]">{language || 'plaintext'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors cursor-pointer print:hidden"
        >
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
          <span>{copied ? 'Tersalin' : 'Salin kode'}</span>
        </button>
      </div>
      <pre className="!my-0 !rounded-none">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function YouTubeFacade({ videoId, start = 0 }: { videoId: string; start?: number }) {
  const [active, setActive] = useState(false);
  const startParam = Number.isFinite(start) && start > 0 ? `&start=${Math.floor(start)}` : '';
  const embedSrc = `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&autoplay=1${startParam}`;

  return (
    <figure className="my-6 clear-both">
      <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-[#0F2542] border border-slate-200">
        {active ? (
          <iframe
            src={embedSrc}
            title="Video YouTube"
            className="absolute inset-0 w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button
            type="button"
            onClick={() => setActive(true)}
            aria-label="Putar video YouTube"
            className="group relative w-full h-full flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F5A31A]"
          >
            <img
              src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
              alt="Pratinjau video YouTube"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-85 group-hover:opacity-100 group-hover:scale-[1.02] transition-all duration-300"
            />
            <span className="absolute inset-0 bg-[#0F2542]/30 group-hover:bg-[#0F2542]/15 transition-colors" />
            <span className="relative z-10 w-16 h-16 rounded-full bg-[#F5A31A] text-[#17365D] inline-flex items-center justify-center transition-transform group-hover:scale-105">
              <Play size={28} className="ml-1" aria-hidden="true" />
            </span>
            <span className="absolute bottom-3 left-3 rounded-full bg-[#0F2542]/90 text-white px-3 py-1 font-sans text-xs font-semibold">
              Klik untuk memutar video (YouTube)
            </span>
          </button>
        )}
      </div>
    </figure>
  );
}

interface ArticleBodyRendererProps {
  article: Pick<ArticleRecord, 'body' | 'blocks'>;
  allowDemo?: boolean;
}

export function ArticleBodyRenderer({ article, allowDemo = true }: ArticleBodyRendererProps) {
  const doc = useMemo(() => getArticleTipTapDoc(article), [article]);
  const toc = useMemo(() => extractDocToc(doc), [doc]);

  let headingCursor = 0;

  const extractPlain = (node: TipTapNode): string => {
    if (typeof node.text === 'string') return node.text;
    if (node.type === 'hardBreak') return '\n';
    if (!Array.isArray(node.content)) return '';
    return node.content.map(extractPlain).join('');
  };

  const renderNodes = (nodes: TipTapNode[] | undefined, prefix: string): React.ReactNode => {
    if (!Array.isArray(nodes) || nodes.length === 0) return null;
    return nodes.map((node, idx) => renderNode(node, `${prefix}-${idx}`));
  };

  const renderNode = (node: TipTapNode, key: string): React.ReactNode => {
    const attrs = node.attrs ?? {};

    switch (node.type) {
      case 'text':
        return (
          <React.Fragment key={key}>
            {renderTextWithMarks(node.text ?? '', node.marks, key)}
          </React.Fragment>
        );

      case 'hardBreak':
        return <br key={key} />;

      case 'paragraph': {
        const children = renderNodes(node.content, key);
        const style = getBlockTextStyle(attrs);
        return (
          <p key={key} style={style}>
            {children ?? <br />}
          </p>
        );
      }

      case 'heading': {
        const plain = extractPlain(node).replace(/\s+/g, ' ').trim();
        const tocEntry = plain ? toc[headingCursor++] : undefined;
        const headingId = tocEntry?.id;
        const rawLevel = Number(attrs.level ?? 2);
        const style = getBlockTextStyle(attrs);
        const inner = (
          <>
            {renderNodes(node.content, key)}
            {headingId && (
              <a
                href={`#${headingId}`}
                aria-label={`Tautan langsung ke bagian ${plain}`}
                className="ml-2 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity inline-flex items-center text-slate-400 hover:text-[#245A92] !no-underline align-middle print:hidden"
              >
                <Hash size={15} aria-hidden="true" />
              </a>
            )}
          </>
        );

        // H1 di dalam isi artikel dirender sebagai <h2> (tetap tampil besar) agar halaman hanya memiliki satu <h1>
        if (rawLevel <= 1) {
          return (
            <h2 key={key} id={headingId} style={style} className="group text-[1.65rem] sm:text-[1.85rem]">
              {inner}
            </h2>
          );
        }
        if (rawLevel === 2) {
          return (
            <h2 key={key} id={headingId} style={style} className="group">
              {inner}
            </h2>
          );
        }
        if (rawLevel === 3) {
          return (
            <h3 key={key} id={headingId} style={style} className="group">
              {inner}
            </h3>
          );
        }
        return (
          <h4 key={key} id={headingId} style={style} className="group">
            {inner}
          </h4>
        );
      }

      case 'bulletList':
        return <ul key={key}>{renderNodes(node.content, key)}</ul>;

      case 'orderedList': {
        const start =
          typeof attrs.start === 'number' && Number.isInteger(attrs.start) && attrs.start >= 1
            ? attrs.start
            : 1;
        return (
          <ol key={key} start={start}>
            {renderNodes(node.content, key)}
          </ol>
        );
      }

      case 'listItem':
        return <li key={key}>{renderNodes(node.content, key)}</li>;

      case 'taskList':
        return (
          <ul key={key} data-type="taskList">
            {renderNodes(node.content, key)}
          </ul>
        );

      case 'taskItem': {
        const checked = Boolean(attrs.checked);
        return (
          <li key={key} data-checked={checked ? 'true' : 'false'}>
            <label>
              <input type="checkbox" checked={checked} readOnly tabIndex={-1} aria-hidden="true" />
            </label>
            <div className={checked ? 'line-through text-slate-500' : undefined}>
              {renderNodes(node.content, key)}
            </div>
          </li>
        );
      }

      case 'blockquote': {
        const attribution = typeof attrs.attribution === 'string' ? attrs.attribution.trim() : '';
        return (
          <blockquote key={key}>
            {renderNodes(node.content, key)}
            {attribution && (
              <footer className="mt-2 font-sans not-italic text-xs sm:text-sm font-semibold text-[#245A92]">
                — {attribution}
              </footer>
            )}
          </blockquote>
        );
      }

      case 'codeBlock': {
        const language = typeof attrs.language === 'string' ? attrs.language : 'plaintext';
        const codeText = extractPlain(node);
        return <CodeBlockFigure key={key} code={codeText} language={language} />;
      }

      case 'horizontalRule':
        return <hr key={key} />;

      case 'table':
        return (
          <div key={key} className="ixh-table-wrap">
            <table>
              <tbody>{renderNodes(node.content, key)}</tbody>
            </table>
          </div>
        );

      case 'tableRow':
        return <tr key={key}>{renderNodes(node.content, key)}</tr>;

      case 'tableHeader': {
        const colSpan = typeof attrs.colspan === 'number' && attrs.colspan > 1 ? attrs.colspan : undefined;
        const rowSpan = typeof attrs.rowspan === 'number' && attrs.rowspan > 1 ? attrs.rowspan : undefined;
        const bg = isValidHexColor(attrs.backgroundColor) ? attrs.backgroundColor : undefined;
        return (
          <th
            key={key}
            colSpan={colSpan}
            rowSpan={rowSpan}
            style={bg ? { backgroundColor: bg } : undefined}
          >
            {renderNodes(node.content, key)}
          </th>
        );
      }

      case 'tableCell': {
        const colSpan = typeof attrs.colspan === 'number' && attrs.colspan > 1 ? attrs.colspan : undefined;
        const rowSpan = typeof attrs.rowspan === 'number' && attrs.rowspan > 1 ? attrs.rowspan : undefined;
        const bg = isValidHexColor(attrs.backgroundColor) ? attrs.backgroundColor : undefined;
        return (
          <td
            key={key}
            colSpan={colSpan}
            rowSpan={rowSpan}
            style={bg ? { backgroundColor: bg } : undefined}
          >
            {renderNodes(node.content, key)}
          </td>
        );
      }

      case 'image': {
        const src = typeof attrs.src === 'string' ? attrs.src.trim() : '';
        if (!isValidInternalImageUrl(src, { allowDemo, allowAssets: true })) return null;
        const alt = typeof attrs.alt === 'string' ? attrs.alt : '';
        const caption = typeof attrs.caption === 'string' ? attrs.caption.trim() : '';
        const credit = typeof attrs.credit === 'string' ? attrs.credit.trim() : '';
        const align = (ALLOWED_IMAGE_ALIGNS as readonly string[]).includes(String(attrs.align))
          ? String(attrs.align)
          : 'full';
        const rawW = Number(attrs.width);
        const width = Number.isFinite(rawW) && rawW >= 10 && rawW <= 100 ? Math.round(rawW) : 100;

        return (
          <figure
            key={key}
            className={`ixh-figure ixh-figure-${align}`}
            style={align === 'full' ? undefined : ({ '--ixh-fig-width': `${width}%` } as React.CSSProperties)}
          >
            <img
              src={src}
              alt={alt}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-auto rounded-2xl border border-slate-200/80 block"
            />
            {(caption || credit) && (
              <figcaption className="mt-2 font-sans text-[13px] text-slate-600 leading-snug">
                {caption}
                {caption && credit ? ' — ' : ''}
                {credit && <span className="text-slate-500">Foto: {credit}</span>}
              </figcaption>
            )}
          </figure>
        );
      }

      case 'youtube': {
        const vid = extractYouTubeId(attrs.videoId ?? attrs.src);
        if (!vid) return null;
        const start = typeof attrs.start === 'number' ? attrs.start : 0;
        return <YouTubeFacade key={key} videoId={vid} start={start} />;
      }

      case 'readAlso': {
        const slug = typeof attrs.slug === 'string' ? attrs.slug.trim() : '';
        const title = typeof attrs.title === 'string' ? attrs.title.trim() : '';
        const category = typeof attrs.category === 'string' ? attrs.category.trim() : '';
        if (!slug || !/^[a-z0-9-]+$/.test(slug) || !title) return null;
        return (
          <aside
            key={key}
            aria-label="Baca juga"
            className="my-6 clear-both rounded-2xl border-l-4 border-l-[#245A92] border border-slate-200 bg-[#EAF1F8]/70 px-5 py-4 font-sans"
          >
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#245A92] !mb-1">
              <Bookmark size={13} aria-hidden="true" />
              <span>Baca juga{category ? ` · ${category}` : ''}</span>
            </p>
            <p className="!mb-0">
              <AppLink
                href={`/berita/${slug}`}
                className="font-newsreader text-lg sm:text-xl font-bold text-[#17365D] hover:text-[#245A92] !no-underline hover:!underline"
              >
                {title}
              </AppLink>
            </p>
          </aside>
        );
      }

      case 'callout': {
        const tone = String(attrs.tone ?? 'info');
        const title = typeof attrs.title === 'string' ? attrs.title.trim() : '';
        const cfg =
          tone === 'warning'
            ? {
                wrap: 'bg-amber-50 border-l-amber-500 border-amber-200',
                head: 'text-amber-900',
                icon: <AlertTriangle size={17} className="text-amber-700 shrink-0" aria-hidden="true" />,
                fallbackTitle: 'Perhatian',
              }
            : tone === 'important'
              ? {
                  wrap: 'bg-[#17365D]/[0.06] border-l-[#17365D] border-[#17365D]/20',
                  head: 'text-[#17365D]',
                  icon: <Sparkles size={17} className="text-[#17365D] shrink-0" aria-hidden="true" />,
                  fallbackTitle: 'Penting',
                }
              : {
                  wrap: 'bg-[#EAF1F8] border-l-[#245A92] border-[#245A92]/20',
                  head: 'text-[#17365D]',
                  icon: <Info size={17} className="text-[#245A92] shrink-0" aria-hidden="true" />,
                  fallbackTitle: 'Informasi',
                };
        return (
          <aside
            key={key}
            className={`my-6 clear-both rounded-2xl border border-l-4 px-5 py-4 font-sans ${cfg.wrap}`}
          >
            <p className={`inline-flex items-center gap-2 text-sm font-extrabold !mb-2 ${cfg.head}`}>
              {cfg.icon}
              <span>{title || cfg.fallbackTitle}</span>
            </p>
            <div className="text-[15px] leading-relaxed text-[#334155] [&>p:last-child]:mb-0">
              {renderNodes(node.content, key)}
            </div>
          </aside>
        );
      }

      case 'pullQuote': {
        const quote = typeof attrs.quote === 'string' ? attrs.quote.trim() : '';
        const attribution = typeof attrs.attribution === 'string' ? attrs.attribution.trim() : '';
        if (!quote) return null;
        return (
          <figure
            key={key}
            className="my-8 clear-both border-l-4 border-[#F5A31A] pl-6 py-2"
          >
            <p className="font-newsreader italic text-2xl sm:text-[1.65rem] leading-[1.38] text-[#17365D] !mb-0">
              &ldquo;{quote}&rdquo;
            </p>
            {attribution && (
              <figcaption className="mt-2.5 font-sans text-sm font-semibold text-[#245A92]">
                — {attribution}
              </figcaption>
            )}
          </figure>
        );
      }

      case 'fileAttachment': {
        const url = typeof attrs.url === 'string' ? attrs.url.trim() : '';
        const filename = typeof attrs.filename === 'string' ? attrs.filename.trim() : '';
        const sizeBytes = typeof attrs.sizeBytes === 'number' ? attrs.sizeBytes : undefined;
        if (!isValidInternalFileUrl(url) || !filename) return null;
        return (
          <div key={key} className="my-5 clear-both font-sans">
            <a
              href={url}
              download={filename}
              className="group flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white hover:border-[#245A92] hover:bg-[#EAF1F8]/50 px-5 py-4 !no-underline transition-colors min-h-[44px]"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-11 h-11 rounded-xl bg-[#EAF1F8] text-[#17365D] group-hover:bg-[#17365D] group-hover:text-white inline-flex items-center justify-center shrink-0 transition-colors">
                  <FileDown size={20} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#17365D] truncate !mb-0">{filename}</p>
                  <p className="text-xs text-slate-600 !mb-0">
                    {formatFileSize(sizeBytes)} · Unduh dokumen lampiran
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-[#17365D] text-white px-4 py-1.5 text-xs font-semibold">
                Unduh
              </span>
            </a>
          </div>
        );
      }

      case 'photoGallery': {
        const rawImages = Array.isArray(attrs.images)
          ? (attrs.images as Array<{ src?: string; alt?: string; caption?: string }>)
          : [];
        const validImages = rawImages.filter((img) =>
          isValidInternalImageUrl(img?.src, { allowDemo, allowAssets: true }),
        );
        if (validImages.length === 0) return null;
        const columns = Number(attrs.columns) === 4 ? 4 : Number(attrs.columns) === 3 ? 3 : 2;
        const caption = typeof attrs.caption === 'string' ? attrs.caption.trim() : '';
        const gridClass =
          columns === 4
            ? 'grid-cols-2 sm:grid-cols-4'
            : columns === 3
              ? 'grid-cols-1 sm:grid-cols-3'
              : 'grid-cols-1 sm:grid-cols-2';
        return (
          <figure key={key} className="my-7 clear-both">
            <div className={`grid ${gridClass} gap-3`}>
              {validImages.map((img, i) => (
                <div key={i} className="rounded-2xl overflow-hidden bg-[#EAF1F8] border border-slate-200/80">
                  <img
                    src={img.src}
                    alt={img.alt || ''}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full aspect-[4/3] object-cover block"
                  />
                  {img.caption && (
                    <p className="px-3 py-1.5 font-sans text-xs text-slate-600 bg-white !mb-0">
                      {img.caption}
                    </p>
                  )}
                </div>
              ))}
            </div>
            {caption && (
              <figcaption className="mt-2 font-sans text-[13px] text-slate-600 text-center">
                {caption}
              </figcaption>
            )}
          </figure>
        );
      }

      default:
        return null;
    }
  };

  return <>{renderNodes(doc.content, 'n')}</>;
}
