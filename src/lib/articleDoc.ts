import type {
  ArticleRecord,
  ContentBlock,
  PublicArticleSummary,
  TipTapDoc,
  TipTapMark,
  TipTapNode,
} from './types';

export const MAX_TIPTAP_DOC_BYTES = 500 * 1024;
export const MAX_TIPTAP_DOC_DEPTH = 24;

export interface FontFamilyOption {
  label: string;
  value: string;
  aliases: string[];
}

export const ALLOWED_FONT_FAMILIES: readonly FontFamilyOption[] = [
  {
    label: 'Newsreader (Editorial)',
    value: "'Newsreader', Georgia, serif",
    aliases: ['Newsreader', "'Newsreader'", '"Newsreader"', 'Newsreader, Georgia, serif'],
  },
  {
    label: 'Plus Jakarta Sans',
    value: "'Plus Jakarta Sans', sans-serif",
    aliases: [
      'Plus Jakarta Sans',
      "'Plus Jakarta Sans'",
      '"Plus Jakarta Sans"',
      'Plus Jakarta Sans, sans-serif',
    ],
  },
  {
    label: 'EB Garamond',
    value: "'EB Garamond', Georgia, serif",
    aliases: ['EB Garamond', "'EB Garamond'", '"EB Garamond"', 'EB Garamond, Georgia, serif'],
  },
  {
    label: 'IBM Plex Mono',
    value: "'IBM Plex Mono', monospace",
    aliases: ['IBM Plex Mono', "'IBM Plex Mono'", '"IBM Plex Mono"', 'IBM Plex Mono, monospace'],
  },
  {
    label: 'Georgia',
    value: 'Georgia, serif',
    aliases: ['Georgia', "'Georgia'", '"Georgia"'],
  },
  {
    label: 'Sistem (Sans)',
    value: 'system-ui, sans-serif',
    aliases: ['system-ui', 'sans-serif'],
  },
] as const;

export const ALLOWED_FONT_SIZES = [
  '12px',
  '14px',
  '16px',
  '18px',
  '20px',
  '24px',
  '28px',
  '32px',
  '40px',
  '48px',
] as const;

export const ALLOWED_LINE_HEIGHTS = ['1.2', '1.5', '1.75', '2'] as const;
export const ALLOWED_TEXT_ALIGNS = ['left', 'center', 'right', 'justify'] as const;
export const ALLOWED_IMAGE_ALIGNS = ['left', 'center', 'right', 'full'] as const;
export const ALLOWED_CALLOUT_TONES = ['info', 'warning', 'important'] as const;
export const ALLOWED_HIGHLIGHT_COLORS = [
  '#FEF08A',
  '#FDE68A',
  '#DBEAFE',
  '#DCFCE7',
  '#FCE7F3',
  '#E2E8F0',
] as const;

export const PRESET_TEXT_COLORS = [
  { label: 'Teks Standar', value: '#334155' },
  { label: 'Navy IX-H', value: '#17365D' },
  { label: 'Navy Gelap', value: '#0F2542' },
  { label: 'Biru Aksen', value: '#245A92' },
  { label: 'Hitam Slate', value: '#0F172A' },
  { label: 'Abu-abu Gelap', value: '#475569' },
  { label: 'Hijau Tua', value: '#166534' },
  { label: 'Merah Tua', value: '#991B1B' },
  { label: 'Cokelat Amber', value: '#78350F' },
  { label: 'Ungu Tua', value: '#6B21A8' },
] as const;

export const ALLOWED_CODE_LANGUAGES = [
  'plaintext',
  'javascript',
  'typescript',
  'html',
  'css',
  'python',
  'bash',
  'json',
  'sql',
  'markdown',
] as const;

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const FONT_SIZE_SET = new Set<string>(ALLOWED_FONT_SIZES);
const LINE_HEIGHT_SET = new Set<string>(ALLOWED_LINE_HEIGHTS);
const TEXT_ALIGN_SET = new Set<string>(ALLOWED_TEXT_ALIGNS);
const IMAGE_ALIGN_SET = new Set<string>(ALLOWED_IMAGE_ALIGNS);
const CALLOUT_TONE_SET = new Set<string>(ALLOWED_CALLOUT_TONES);
const CODE_LANG_SET = new Set<string>(ALLOWED_CODE_LANGUAGES);

const FONT_FAMILY_CANONICAL = new Map<string, string>();
for (const opt of ALLOWED_FONT_FAMILIES) {
  FONT_FAMILY_CANONICAL.set(opt.value.toLowerCase(), opt.value);
  for (const alias of opt.aliases) {
    FONT_FAMILY_CANONICAL.set(alias.toLowerCase(), opt.value);
  }
}

export function normalizeFontFamily(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const key = raw.trim().replace(/\s+/g, ' ').toLowerCase();
  if (!key) return null;
  return FONT_FAMILY_CANONICAL.get(key) ?? null;
}

export function normalizeFontSize(raw: unknown): string | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const asPx = `${Math.round(raw)}px`;
    return FONT_SIZE_SET.has(asPx) ? asPx : null;
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  const withUnit = /^\d+$/.test(trimmed) ? `${trimmed}px` : trimmed;
  return FONT_SIZE_SET.has(withUnit) ? withUnit : null;
}

export function normalizeLineHeight(raw: unknown): string | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const str = String(raw);
    return LINE_HEIGHT_SET.has(str) ? str : null;
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return LINE_HEIGHT_SET.has(trimmed) ? trimmed : null;
}

export function isValidHexColor(raw: unknown): raw is string {
  return typeof raw === 'string' && HEX_COLOR_RE.test(raw.trim());
}

export function isValidInternalImageUrl(
  raw: unknown,
  options: { allowDemo?: boolean; allowAssets?: boolean } = {},
): boolean {
  if (typeof raw !== 'string') return false;
  const val = raw.trim();
  if (!val || val.length > 500) return false;
  if (/[\u0000-\u001F\u007F\\]/.test(val)) return false;
  if (val.includes('..') || val.startsWith('//')) return false;

  const { allowDemo = false, allowAssets = true } = options;
  if (val.startsWith('/uploads/')) return val.length > '/uploads/'.length;
  if (allowAssets && val.startsWith('/assets/')) return val.length > '/assets/'.length;
  if (allowDemo && val.startsWith('/demo/')) return val.length > '/demo/'.length;
  return false;
}

export function isValidInternalFileUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const val = raw.trim();
  if (!val || val.length > 500) return false;
  if (/[\u0000-\u001F\u007F\\]/.test(val)) return false;
  if (val.includes('..') || val.startsWith('//')) return false;
  return val.startsWith('/uploads/') && val.length > '/uploads/'.length;
}

export function isValidArticleLinkHref(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const val = raw.trim();
  if (!val || val.length > 2000) return false;
  if (/[\u0000-\u001F\u007F\\]/.test(val)) return false;
  if (val.startsWith('//')) return false;
  if (val.startsWith('#')) return val.length > 1;
  if (val.startsWith('/')) return !val.includes('..');

  try {
    const parsed = new URL(val);
    return (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'tel:'
    );
  } catch {
    return false;
  }
}

export function extractYouTubeId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (YOUTUBE_ID_RE.test(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    let candidate = '';
    if (host === 'youtu.be') {
      candidate = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname === '/watch') {
        candidate = parsed.searchParams.get('v') ?? '';
      } else {
        const parts = parsed.pathname.split('/').filter(Boolean);
        if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) {
          candidate = parts[1];
        }
      }
    }
    return YOUTUBE_ID_RE.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function createEmptyTipTapDoc(): TipTapDoc {
  return {
    type: 'doc',
    content: [{ type: 'paragraph' }],
  };
}

export function blocksToTipTapDoc(blocks: ContentBlock[] | undefined | null): TipTapDoc {
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return createEmptyTipTapDoc();
  }

  const content: TipTapNode[] = [];
  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue;
    if (block.type === 'paragraph') {
      const text = String(block.text ?? '');
      content.push(
        text
          ? { type: 'paragraph', content: [{ type: 'text', text }] }
          : { type: 'paragraph' },
      );
    } else if (block.type === 'heading') {
      const level = block.level === 3 ? 3 : 2;
      const text = String(block.text ?? '');
      content.push(
        text
          ? { type: 'heading', attrs: { level }, content: [{ type: 'text', text }] }
          : { type: 'heading', attrs: { level } },
      );
    } else if (block.type === 'list') {
      const items = Array.isArray(block.items) ? block.items : [];
      const listItems: TipTapNode[] = items
        .map((item) => String(item ?? ''))
        .filter((item) => item.trim().length > 0)
        .map((item) => ({
          type: 'listItem',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: item }] }],
        }));
      if (listItems.length > 0) {
        content.push({
          type: block.ordered ? 'orderedList' : 'bulletList',
          ...(block.ordered ? { attrs: { start: 1 } } : {}),
          content: listItems,
        });
      }
    } else if (block.type === 'blockquote') {
      const text = String(block.text ?? '');
      const attribution = block.attribution ? String(block.attribution).trim() : '';
      content.push({
        type: 'blockquote',
        ...(attribution ? { attrs: { attribution } } : {}),
        content: [
          text
            ? { type: 'paragraph', content: [{ type: 'text', text }] }
            : { type: 'paragraph' },
        ],
      });
    } else if (block.type === 'image') {
      const src = String(block.imageUrl ?? '').trim();
      if (!src) continue;
      content.push({
        type: 'image',
        attrs: {
          src,
          alt: String(block.imageAlt ?? '').trim(),
          caption: String(block.imageCaption ?? '').trim(),
          credit: String(block.imageCredit ?? '').trim(),
          width: 100,
          align: 'full',
        },
      });
    }
  }

  return content.length > 0 ? { type: 'doc', content } : createEmptyTipTapDoc();
}

export function getArticleTipTapDoc(
  article: Pick<Partial<ArticleRecord>, 'body' | 'blocks'>,
): TipTapDoc {
  if (article.body && article.body.type === 'doc' && Array.isArray(article.body.content)) {
    return article.body;
  }
  return blocksToTipTapDoc(article.blocks ?? []);
}

const ALLOWED_MARKS = new Set([
  'bold',
  'italic',
  'underline',
  'strike',
  'code',
  'highlight',
  'subscript',
  'superscript',
  'link',
  'textStyle',
]);

const ALLOWED_NODES = new Set([
  'doc',
  'paragraph',
  'text',
  'heading',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'blockquote',
  'codeBlock',
  'horizontalRule',
  'hardBreak',
  'table',
  'tableRow',
  'tableHeader',
  'tableCell',
  'image',
  'youtube',
  'readAlso',
  'callout',
  'pullQuote',
  'fileAttachment',
  'photoGallery',
]);

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function checkAllowedKeys(
  attrs: Record<string, unknown>,
  allowed: string[],
  context: string,
): string | null {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(attrs)) {
    if (!allowedSet.has(key)) {
      return `Atribut "${key}" tidak diizinkan pada ${context}.`;
    }
  }
  return null;
}

function validateMark(mark: unknown): string | null {
  if (!isPlainObject(mark)) return 'Format penanda teks (mark) tidak valid.';
  if (typeof mark.type !== 'string' || !ALLOWED_MARKS.has(mark.type)) {
    return `Jenis format teks "${String(mark.type)}" tidak diizinkan.`;
  }
  const attrs = mark.attrs === undefined || mark.attrs === null ? {} : mark.attrs;
  if (!isPlainObject(attrs)) return `Atribut pada format "${mark.type}" tidak valid.`;

  switch (mark.type) {
    case 'bold':
    case 'italic':
    case 'underline':
    case 'strike':
    case 'code':
    case 'subscript':
    case 'superscript':
      return checkAllowedKeys(attrs, [], `format ${mark.type}`);

    case 'highlight': {
      const keyErr = checkAllowedKeys(attrs, ['color'], 'highlight');
      if (keyErr) return keyErr;
      if (attrs.color !== undefined && attrs.color !== null && attrs.color !== '') {
        if (!isValidHexColor(attrs.color)) {
          return 'Warna sorotan (highlight) harus berupa kode hex 6 digit yang valid.';
        }
      }
      return null;
    }

    case 'link': {
      const keyErr = checkAllowedKeys(attrs, ['href', 'target', 'rel', 'class', 'title'], 'tautan');
      if (keyErr) return keyErr;
      if (!isValidArticleLinkHref(attrs.href)) {
        return `URL tautan tidak aman atau tidak valid: "${String(attrs.href ?? '')}".`;
      }
      if (
        attrs.target !== undefined &&
        attrs.target !== null &&
        attrs.target !== '' &&
        attrs.target !== '_blank' &&
        attrs.target !== '_self'
      ) {
        return 'Atribut target tautan tidak valid.';
      }
      if (attrs.rel !== undefined && attrs.rel !== null && typeof attrs.rel !== 'string') {
        return 'Atribut rel tautan tidak valid.';
      }
      if (attrs.class !== undefined && attrs.class !== null && typeof attrs.class !== 'string') {
        return 'Atribut class tautan tidak valid.';
      }
      if (attrs.title !== undefined && attrs.title !== null && typeof attrs.title !== 'string') {
        return 'Atribut title tautan tidak valid.';
      }
      return null;
    }

    case 'textStyle': {
      const keyErr = checkAllowedKeys(
        attrs,
        ['color', 'fontFamily', 'fontSize', 'lineHeight', 'backgroundColor'],
        'gaya teks',
      );
      if (keyErr) return keyErr;
      if (attrs.color !== undefined && attrs.color !== null && attrs.color !== '') {
        if (!isValidHexColor(attrs.color)) {
          return 'Warna teks harus berupa kode hex 6 digit yang valid (contoh: #17365D).';
        }
      }
      if (
        attrs.backgroundColor !== undefined &&
        attrs.backgroundColor !== null &&
        attrs.backgroundColor !== ''
      ) {
        if (!isValidHexColor(attrs.backgroundColor)) {
          return 'Warna latar teks harus berupa kode hex 6 digit yang valid.';
        }
      }
      if (attrs.fontFamily !== undefined && attrs.fontFamily !== null && attrs.fontFamily !== '') {
        if (!normalizeFontFamily(attrs.fontFamily)) {
          return `Jenis huruf "${String(attrs.fontFamily)}" tidak termasuk daftar huruf yang diizinkan.`;
        }
      }
      if (attrs.fontSize !== undefined && attrs.fontSize !== null && attrs.fontSize !== '') {
        if (!normalizeFontSize(attrs.fontSize)) {
          return `Ukuran huruf "${String(attrs.fontSize)}" tidak termasuk daftar ukuran yang diizinkan.`;
        }
      }
      if (attrs.lineHeight !== undefined && attrs.lineHeight !== null && attrs.lineHeight !== '') {
        if (!normalizeLineHeight(attrs.lineHeight)) {
          return `Spasi baris "${String(attrs.lineHeight)}" tidak valid.`;
        }
      }
      return null;
    }

    default:
      return `Jenis format teks "${mark.type}" tidak diizinkan.`;
  }
}

export interface ValidateDocOptions {
  allowDemo?: boolean;
  allowAssets?: boolean;
}

function validateNode(node: unknown, depth: number, options: ValidateDocOptions): string | null {
  if (depth > MAX_TIPTAP_DOC_DEPTH) {
    return 'Struktur dokumen terlalu dalam untuk disimpan.';
  }
  if (!isPlainObject(node)) return 'Format node dokumen tidak valid.';
  if (typeof node.type !== 'string' || !ALLOWED_NODES.has(node.type)) {
    return `Jenis blok "${String(node.type)}" tidak diizinkan dalam artikel.`;
  }

  const attrs = node.attrs === undefined || node.attrs === null ? {} : node.attrs;
  if (!isPlainObject(attrs)) return `Atribut pada blok "${node.type}" tidak valid.`;

  switch (node.type) {
    case 'doc': {
      if (depth !== 0) return 'Node "doc" hanya boleh berada di akar dokumen.';
      const keyErr = checkAllowedKeys(attrs, [], 'doc');
      if (keyErr) return keyErr;
      if (!Array.isArray(node.content)) return 'Isi dokumen harus berupa daftar blok.';
      break;
    }

    case 'text': {
      const keyErr = checkAllowedKeys(attrs, [], 'teks');
      if (keyErr) return keyErr;
      if (typeof node.text !== 'string') return 'Node teks harus berupa string.';
      if (node.marks !== undefined) {
        if (!Array.isArray(node.marks)) return 'Format marks harus berupa array.';
        for (const m of node.marks) {
          const mErr = validateMark(m);
          if (mErr) return mErr;
        }
      }
      return null;
    }

    case 'paragraph': {
      const keyErr = checkAllowedKeys(attrs, ['textAlign', 'lineHeight', 'dir'], 'paragraf');
      if (keyErr) return keyErr;
      if (attrs.textAlign != null && attrs.textAlign !== '' && !TEXT_ALIGN_SET.has(String(attrs.textAlign))) {
        return 'Perataan teks paragraf tidak valid.';
      }
      if (attrs.lineHeight != null && attrs.lineHeight !== '' && !normalizeLineHeight(attrs.lineHeight)) {
        return 'Spasi baris paragraf tidak valid.';
      }
      break;
    }

    case 'heading': {
      const keyErr = checkAllowedKeys(attrs, ['level', 'textAlign', 'lineHeight', 'id', 'dir'], 'judul');
      if (keyErr) return keyErr;
      if (attrs.level !== 1 && attrs.level !== 2 && attrs.level !== 3 && attrs.level !== 4) {
        return 'Level heading hanya boleh 1 sampai 4.';
      }
      if (attrs.textAlign != null && attrs.textAlign !== '' && !TEXT_ALIGN_SET.has(String(attrs.textAlign))) {
        return 'Perataan teks heading tidak valid.';
      }
      if (attrs.lineHeight != null && attrs.lineHeight !== '' && !normalizeLineHeight(attrs.lineHeight)) {
        return 'Spasi baris heading tidak valid.';
      }
      if (attrs.id != null && typeof attrs.id !== 'string') {
        return 'ID heading tidak valid.';
      }
      break;
    }

    case 'bulletList':
    case 'taskList':
    case 'listItem':
    case 'horizontalRule':
    case 'hardBreak':
    case 'table':
    case 'tableRow': {
      const keyErr = checkAllowedKeys(attrs, [], node.type);
      if (keyErr) return keyErr;
      break;
    }

    case 'orderedList': {
      const keyErr = checkAllowedKeys(attrs, ['start', 'type'], 'daftar bernomor');
      if (keyErr) return keyErr;
      if (attrs.start !== undefined && attrs.start !== null) {
        if (typeof attrs.start !== 'number' || !Number.isInteger(attrs.start) || attrs.start < 1 || attrs.start > 9999) {
          return 'Nomor awal daftar harus bilangan bulat antara 1 dan 9999.';
        }
      }
      break;
    }

    case 'taskItem': {
      const keyErr = checkAllowedKeys(attrs, ['checked'], 'item daftar centang');
      if (keyErr) return keyErr;
      if (attrs.checked !== undefined && typeof attrs.checked !== 'boolean') {
        return 'Status centang daftar harus berupa boolean.';
      }
      break;
    }

    case 'blockquote': {
      const keyErr = checkAllowedKeys(attrs, ['attribution'], 'kutipan');
      if (keyErr) return keyErr;
      if (attrs.attribution != null && (typeof attrs.attribution !== 'string' || attrs.attribution.length > 300)) {
        return 'Sumber kutipan tidak valid atau terlalu panjang.';
      }
      break;
    }

    case 'codeBlock': {
      const keyErr = checkAllowedKeys(attrs, ['language'], 'blok kode');
      if (keyErr) return keyErr;
      if (attrs.language != null && attrs.language !== '') {
        const lang = String(attrs.language).toLowerCase();
        if (!CODE_LANG_SET.has(lang)) {
          return `Bahasa blok kode "${String(attrs.language)}" tidak didukung.`;
        }
      }
      break;
    }

    case 'tableHeader':
    case 'tableCell': {
      const keyErr = checkAllowedKeys(attrs, ['colspan', 'rowspan', 'colwidth', 'backgroundColor'], 'sel tabel');
      if (keyErr) return keyErr;
      if (attrs.colspan != null && (typeof attrs.colspan !== 'number' || !Number.isInteger(attrs.colspan) || attrs.colspan < 1 || attrs.colspan > 20)) {
        return 'Nilai colspan tabel tidak valid.';
      }
      if (attrs.rowspan != null && (typeof attrs.rowspan !== 'number' || !Number.isInteger(attrs.rowspan) || attrs.rowspan < 1 || attrs.rowspan > 50)) {
        return 'Nilai rowspan tabel tidak valid.';
      }
      if (attrs.colwidth != null) {
        if (
          !Array.isArray(attrs.colwidth) ||
          attrs.colwidth.some((w) => w !== null && (typeof w !== 'number' || !Number.isFinite(w) || w < 20 || w > 2000))
        ) {
          return 'Nilai lebar kolom tabel tidak valid.';
        }
      }
      if (attrs.backgroundColor != null && attrs.backgroundColor !== '' && !isValidHexColor(attrs.backgroundColor)) {
        return 'Warna latar sel tabel tidak valid.';
      }
      break;
    }

    case 'image': {
      const keyErr = checkAllowedKeys(
        attrs,
        ['src', 'alt', 'title', 'caption', 'credit', 'width', 'height', 'align'],
        'gambar',
      );
      if (keyErr) return keyErr;
      if (!isValidInternalImageUrl(attrs.src, options)) {
        return 'URL gambar artikel hanya diperbolehkan dari unggahan atau pustaka media internal.';
      }
      if (attrs.alt != null && (typeof attrs.alt !== 'string' || attrs.alt.length > 400)) {
        return 'Teks alternatif gambar tidak valid.';
      }
      if (attrs.caption != null && (typeof attrs.caption !== 'string' || attrs.caption.length > 500)) {
        return 'Keterangan gambar terlalu panjang.';
      }
      if (attrs.credit != null && (typeof attrs.credit !== 'string' || attrs.credit.length > 200)) {
        return 'Kredit foto terlalu panjang.';
      }
      if (attrs.title != null && typeof attrs.title !== 'string') {
        return 'Judul gambar tidak valid.';
      }
      if (attrs.width != null && attrs.width !== '') {
        const w = typeof attrs.width === 'string' ? Number(attrs.width.replace('%', '')) : attrs.width;
        if (typeof w !== 'number' || !Number.isFinite(w) || w < 10 || w > 100) {
          return 'Lebar gambar harus antara 10% dan 100%.';
        }
      }
      if (attrs.align != null && attrs.align !== '' && !IMAGE_ALIGN_SET.has(String(attrs.align))) {
        return 'Perataan gambar hanya boleh left, center, right, atau full.';
      }
      break;
    }

    case 'youtube': {
      const keyErr = checkAllowedKeys(attrs, ['src', 'videoId', 'start', 'width', 'height'], 'embed YouTube');
      if (keyErr) return keyErr;
      const vid = extractYouTubeId(attrs.videoId ?? attrs.src);
      if (!vid) {
        return 'Tautan atau ID video YouTube tidak valid.';
      }
      if (attrs.start != null && (typeof attrs.start !== 'number' || !Number.isFinite(attrs.start) || attrs.start < 0)) {
        return 'Waktu mulai video YouTube tidak valid.';
      }
      break;
    }

    case 'readAlso': {
      const keyErr = checkAllowedKeys(attrs, ['articleId', 'slug', 'title', 'category'], 'blok Baca juga');
      if (keyErr) return keyErr;
      if (typeof attrs.slug !== 'string' || !/^[a-z0-9-]+$/.test(attrs.slug)) {
        return 'Slug artikel pada blok Baca juga tidak valid.';
      }
      if (typeof attrs.title !== 'string' || !attrs.title.trim() || attrs.title.length > 240) {
        return 'Judul artikel pada blok Baca juga wajib diisi.';
      }
      if (attrs.articleId != null && typeof attrs.articleId !== 'string') {
        return 'ID artikel pada blok Baca juga tidak valid.';
      }
      if (attrs.category != null && typeof attrs.category !== 'string') {
        return 'Kategori pada blok Baca juga tidak valid.';
      }
      break;
    }

    case 'callout': {
      const keyErr = checkAllowedKeys(attrs, ['tone', 'title'], 'kotak catatan');
      if (keyErr) return keyErr;
      if (!CALLOUT_TONE_SET.has(String(attrs.tone ?? 'info'))) {
        return 'Tipe kotak catatan hanya boleh info, warning, atau important.';
      }
      if (attrs.title != null && (typeof attrs.title !== 'string' || attrs.title.length > 200)) {
        return 'Judul kotak catatan terlalu panjang.';
      }
      break;
    }

    case 'pullQuote': {
      const keyErr = checkAllowedKeys(attrs, ['quote', 'attribution'], 'kutipan besar');
      if (keyErr) return keyErr;
      if (typeof attrs.quote !== 'string' || !attrs.quote.trim() || attrs.quote.length > 1000) {
        return 'Teks kutipan besar wajib diisi (maksimal 1000 karakter).';
      }
      if (attrs.attribution != null && (typeof attrs.attribution !== 'string' || attrs.attribution.length > 240)) {
        return 'Sumber kutipan besar terlalu panjang.';
      }
      break;
    }

    case 'fileAttachment': {
      const keyErr = checkAllowedKeys(attrs, ['url', 'filename', 'sizeBytes', 'mimeType'], 'lampiran file');
      if (keyErr) return keyErr;
      if (!isValidInternalFileUrl(attrs.url)) {
        return 'URL lampiran file harus berasal dari folder unggahan internal (/uploads/).';
      }
      if (typeof attrs.filename !== 'string' || !attrs.filename.trim() || attrs.filename.length > 240) {
        return 'Nama berkas lampiran wajib diisi.';
      }
      if (attrs.sizeBytes != null && (typeof attrs.sizeBytes !== 'number' || !Number.isFinite(attrs.sizeBytes) || attrs.sizeBytes < 0)) {
        return 'Ukuran berkas lampiran tidak valid.';
      }
      if (attrs.mimeType != null && typeof attrs.mimeType !== 'string') {
        return 'Tipe MIME lampiran tidak valid.';
      }
      break;
    }

    case 'photoGallery': {
      const keyErr = checkAllowedKeys(attrs, ['images', 'columns', 'caption'], 'galeri foto');
      if (keyErr) return keyErr;
      if (!Array.isArray(attrs.images) || attrs.images.length < 2 || attrs.images.length > 4) {
        return 'Blok galeri foto harus berisi 2 sampai 4 foto.';
      }
      for (let i = 0; i < attrs.images.length; i++) {
        const img = attrs.images[i];
        if (!isPlainObject(img)) return `Foto galeri #${i + 1} tidak valid.`;
        const imgKeyErr = checkAllowedKeys(img, ['src', 'alt', 'caption'], `foto galeri #${i + 1}`);
        if (imgKeyErr) return imgKeyErr;
        if (!isValidInternalImageUrl(img.src, options)) {
          return `URL foto galeri #${i + 1} harus berasal dari unggahan atau pustaka media internal.`;
        }
        if (img.alt != null && typeof img.alt !== 'string') {
          return `Alt text foto galeri #${i + 1} tidak valid.`;
        }
        if (img.caption != null && typeof img.caption !== 'string') {
          return `Keterangan foto galeri #${i + 1} tidak valid.`;
        }
      }
      if (attrs.columns != null && attrs.columns !== 2 && attrs.columns !== 3 && attrs.columns !== 4) {
        return 'Jumlah kolom galeri foto hanya boleh 2, 3, atau 4.';
      }
      if (attrs.caption != null && typeof attrs.caption !== 'string') {
        return 'Keterangan galeri foto tidak valid.';
      }
      break;
    }

    default:
      return `Jenis blok "${node.type}" tidak diizinkan.`;
  }

  if (node.content !== undefined) {
    if (!Array.isArray(node.content)) {
      return `Konten pada blok "${node.type}" harus berupa array.`;
    }
    for (const child of node.content) {
      const err = validateNode(child, depth + 1, options);
      if (err) return err;
    }
  }

  return null;
}

export function validateTipTapDoc(
  doc: unknown,
  options: ValidateDocOptions = {},
): { valid: true } | { valid: false; error: string } {
  if (!isPlainObject(doc) || doc.type !== 'doc') {
    return { valid: false, error: 'Dokumen artikel harus berupa objek JSON TipTap bertipe "doc".' };
  }

  let serialized = '';
  try {
    serialized = JSON.stringify(doc);
  } catch {
    return { valid: false, error: 'Dokumen artikel tidak dapat diserialisasi ke JSON.' };
  }

  const byteSize = new TextEncoder().encode(serialized).length;
  if (byteSize > MAX_TIPTAP_DOC_BYTES) {
    return {
      valid: false,
      error: `Ukuran dokumen artikel melebihi batas maksimal 500 KB (${Math.ceil(byteSize / 1024)} KB).`,
    };
  }

  const err = validateNode(doc, 0, options);
  if (err) return { valid: false, error: err };
  return { valid: true };
}

function collectNodeText(node: TipTapNode | undefined, parts: string[]): void {
  if (!node) return;
  if (typeof node.text === 'string') {
    parts.push(node.text);
  }
  if (node.type === 'pullQuote' && typeof node.attrs?.quote === 'string') {
    parts.push(node.attrs.quote);
  }
  if (node.type === 'callout' && typeof node.attrs?.title === 'string') {
    parts.push(node.attrs.title);
  }
  if (node.type === 'hardBreak') {
    parts.push(' ');
  }
  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      collectNodeText(child, parts);
    }
    if (
      node.type === 'paragraph' ||
      node.type === 'heading' ||
      node.type === 'listItem' ||
      node.type === 'taskItem' ||
      node.type === 'tableCell' ||
      node.type === 'tableHeader' ||
      node.type === 'blockquote'
    ) {
      parts.push(' ');
    }
  }
}

export function extractPlainTextFromDoc(doc: TipTapDoc | undefined | null): string {
  if (!doc) return '';
  const parts: string[] = [];
  collectNodeText(doc, parts);
  return parts.join('').replace(/\s+/g, ' ').trim();
}

export function countDocWords(doc: TipTapDoc | undefined | null): number {
  const plain = extractPlainTextFromDoc(doc);
  if (!plain) return 0;
  return plain.split(/\s+/).filter(Boolean).length;
}

export function computeReadingMinutes(wordCount: number): number {
  if (!Number.isFinite(wordCount) || wordCount <= 0) return 1;
  return Math.max(1, Math.ceil(wordCount / 200));
}

export interface DocTocItem {
  id: string;
  text: string;
  level: 2 | 3 | 4;
}

function slugifyHeading(raw: string): string {
  return (
    raw
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-') || 'bagian'
  );
}

export function extractDocToc(doc: TipTapDoc | undefined | null): DocTocItem[] {
  if (!doc || !Array.isArray(doc.content)) return [];
  const items: DocTocItem[] = [];
  const used = new Map<string, number>();

  const walk = (nodes: TipTapNode[]) => {
    for (const node of nodes) {
      if (node.type === 'heading') {
        const textParts: string[] = [];
        collectNodeText(node, textParts);
        const text = textParts.join('').replace(/\s+/g, ' ').trim();
        if (text) {
          const rawLevel = Number(node.attrs?.level ?? 2);
          const level: 2 | 3 | 4 = rawLevel <= 2 ? 2 : rawLevel === 3 ? 3 : 4;
          const base = slugifyHeading(text);
          const count = used.get(base) ?? 0;
          used.set(base, count + 1);
          const id = count === 0 ? base : `${base}-${count + 1}`;
          items.push({ id, text, level });
        }
      }
      if (Array.isArray(node.content)) {
        walk(node.content);
      }
    }
  };

  walk(doc.content);
  return items;
}

export function docHasBodyH1(doc: TipTapDoc | undefined | null): boolean {
  if (!doc || !Array.isArray(doc.content)) return false;
  const check = (nodes: TipTapNode[]): boolean =>
    nodes.some(
      (n) =>
        (n.type === 'heading' && Number(n.attrs?.level) === 1) ||
        (Array.isArray(n.content) && check(n.content)),
    );
  return check(doc.content);
}

export function collectDocImages(
  doc: TipTapDoc | undefined | null,
): Array<{ src: string; alt: string }> {
  if (!doc || !Array.isArray(doc.content)) return [];
  const images: Array<{ src: string; alt: string }> = [];
  const walk = (nodes: TipTapNode[]) => {
    for (const node of nodes) {
      if (node.type === 'image' && typeof node.attrs?.src === 'string') {
        images.push({
          src: node.attrs.src,
          alt: String(node.attrs.alt ?? '').trim(),
        });
      } else if (node.type === 'photoGallery' && Array.isArray(node.attrs?.images)) {
        for (const img of node.attrs.images as Array<{ src?: string; alt?: string }>) {
          if (typeof img?.src === 'string') {
            images.push({ src: img.src, alt: String(img.alt ?? '').trim() });
          }
        }
      }
      if (Array.isArray(node.content)) walk(node.content);
    }
  };
  walk(doc.content);
  return images;
}

export function collectDocLinks(doc: TipTapDoc | undefined | null): string[] {
  if (!doc || !Array.isArray(doc.content)) return [];
  const links: string[] = [];
  const walk = (nodes: TipTapNode[]) => {
    for (const node of nodes) {
      if (Array.isArray(node.marks)) {
        for (const mark of node.marks as TipTapMark[]) {
          if (mark.type === 'link' && typeof mark.attrs?.href === 'string') {
            links.push(mark.attrs.href);
          }
        }
      }
      if (Array.isArray(node.content)) walk(node.content);
    }
  };
  walk(doc.content);
  return links;
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function hexContrastRatio(fgHex: string, bgHex = '#FFFFFF'): number {
  if (!isValidHexColor(fgHex) || !isValidHexColor(bgHex)) return 21;
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function selectRelatedArticles<T extends PublicArticleSummary>(
  current: Pick<PublicArticleSummary, 'id' | 'slug' | 'category' | 'tags'>,
  all: T[],
  limit = 3,
): T[] {
  const currentTags = new Set((current.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean));
  const currentCat = (current.category ?? '').trim().toLowerCase();

  const candidates = all.filter((a) => a.id !== current.id && a.slug !== current.slug);
  const scored = candidates.map((art) => {
    let score = 0;
    if (currentCat && (art.category ?? '').trim().toLowerCase() === currentCat) {
      score += 3;
    }
    for (const tag of art.tags ?? []) {
      if (currentTags.has(tag.trim().toLowerCase())) {
        score += 2;
      }
    }
    const ts = new Date(art.publishedAt).getTime() || 0;
    return { art, score, ts };
  });

  scored.sort((a, b) => b.score - a.score || b.ts - a.ts);
  return scored.slice(0, limit).map((s) => s.art);
}

export function getPrevNextArticles<T extends PublicArticleSummary>(
  current: Pick<PublicArticleSummary, 'id' | 'slug'>,
  all: T[],
): { prev: T | null; next: T | null } {
  const sorted = [...all].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );
  const idx = sorted.findIndex((a) => a.id === current.id || a.slug === current.slug);
  if (idx === -1) return { prev: null, next: null };
  // next = newer article (idx - 1), prev = older article (idx + 1)
  return {
    next: idx > 0 ? sorted[idx - 1] : null,
    prev: idx < sorted.length - 1 ? sorted[idx + 1] : null,
  };
}

export function formatIndonesianDateTimeWib(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  const datePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);
  const timePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(d)
    .replace(':', '.');
  return `${datePart} ${timePart} WIB`;
}

export function formatIndonesianShortDateTimeWib(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  const datePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
  const timePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(d)
    .replace(':', '.');
  return `${datePart}, ${timePart} WIB`;
}

export function isoToWibInputValue(isoDate: string | undefined): string {
  const d = isoDate ? new Date(isoDate) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(safe);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

export function toWibIsoString(localDateTimeValue: string): string {
  const clean = localDateTimeValue.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(clean)) {
    return new Date().toISOString();
  }
  const withSec = clean.length === 16 ? `${clean}:00` : clean;
  return `${withSec}+07:00`;
}

const HONORIFIC_PREFIXES = new Set([
  'ibu',
  'bu',
  'bapak',
  'pak',
  'bpk',
  'drs',
  'dra',
  'dr',
  'ir',
  'h',
  'hj',
  'ust',
  'ustadz',
  'ustadzah',
  'prof',
]);

export function getAvatarInitials(name: string): string {
  const beforeComma = name.split(',')[0] ?? '';
  const tokens = beforeComma
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/\.+$/g, ''))
    .filter((t) => t.length > 0);
  const meaningful = tokens.filter((t) => !HONORIFIC_PREFIXES.has(t.toLowerCase()));
  const pool = meaningful.length > 0 ? meaningful : tokens;
  if (pool.length === 0) return 'IX';
  if (pool.length === 1) return pool[0].slice(0, 2).toUpperCase();
  return `${pool[0][0] ?? ''}${pool[pool.length - 1][0] ?? ''}`.toUpperCase();
}

export function formatFileSize(bytes: number | undefined): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
