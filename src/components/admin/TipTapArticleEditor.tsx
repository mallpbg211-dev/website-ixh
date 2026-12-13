import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import type { SuggestionProps } from '@tiptap/suggestion';
import {
  AlertTriangle,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Bookmark,
  CheckSquare,
  ChevronDown,
  Code,
  FileCode2,
  FileUp,
  Highlighter,
  ImagePlus,
  Images,
  Info,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Palette,
  Plus,
  Quote,
  Redo2,
  RemoveFormatting,
  Slash,
  Strikethrough,
  Subscript as SubscriptIcon,
  Superscript as SuperscriptIcon,
  Table as TableIcon,
  TextQuote,
  Trash2,
  Type,
  Underline as UnderlineIcon,
  Undo2,
  Upload,
  X,
  Youtube,
} from 'lucide-react';
import {
  ALLOWED_CALLOUT_TONES,
  ALLOWED_CODE_LANGUAGES,
  ALLOWED_FONT_FAMILIES,
  ALLOWED_FONT_SIZES,
  ALLOWED_HIGHLIGHT_COLORS,
  ALLOWED_LINE_HEIGHTS,
  PRESET_TEXT_COLORS,
  computeReadingMinutes,
  countDocWords,
  docHasBodyH1,
  extractYouTubeId,
  formatFileSize,
  hexContrastRatio,
  isValidArticleLinkHref,
  isValidHexColor,
} from '../../lib/articleDoc';
import type { ArticleRecord, MediaAsset, TipTapDoc } from '../../lib/types';
import {
  SLASH_COMMAND_ITEMS,
  cleanPastedHtml,
  createArticleTipTapExtensions,
  moveTopLevelBlock,
  normalizeTipTapDocForSave,
  type CustomNodeEditRequest,
  type SlashCommandItem,
} from './tiptapExtensions';

type SheetKind =
  | null
  | 'heading'
  | 'font'
  | 'size'
  | 'lineHeight'
  | 'align'
  | 'color'
  | 'highlight'
  | 'orderedList'
  | 'blockquote'
  | 'codeBlock'
  | 'link'
  | 'table'
  | 'image'
  | 'photoGallery'
  | 'youtube'
  | 'readAlso'
  | 'callout'
  | 'pullQuote'
  | 'fileAttachment'
  | 'slash';

export interface TipTapArticleEditorProps {
  initialDoc: TipTapDoc;
  docRevisionKey: string;
  allArticles: ArticleRecord[];
  currentArticleId?: string;
  mediaLibrary: MediaAsset[];
  onUploadMedia: (file: File, altText: string, credit: string) => Promise<MediaAsset>;
  onUploadFile: (file: File) => Promise<MediaAsset>;
  onChange: (doc: TipTapDoc) => void;
}

interface SlashPopupState {
  items: SlashCommandItem[];
  selectedIndex: number;
  rect: DOMRect | null;
  command: (item: SlashCommandItem) => void;
}

function PickerContainer({
  title,
  isTouchMode,
  onClose,
  children,
}: {
  title: string;
  isTouchMode: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={`fixed inset-0 z-[70] bg-[#0F2542]/55 flex ${
        isTouchMode ? 'items-end justify-center' : 'items-center justify-center p-4'
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full bg-white text-[#17365D] flex flex-col ixh-shadow-card ${
          isTouchMode
            ? 'rounded-t-3xl max-h-[78dvh]'
            : 'max-w-lg rounded-3xl max-h-[82dvh] border border-slate-200'
        }`}
      >
        {isTouchMode && (
          <div className="pt-2.5 pb-1 flex justify-center shrink-0" aria-hidden="true">
            <span className="w-10 h-1.5 rounded-full bg-slate-300" />
          </div>
        )}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <h3 className="text-base font-extrabold text-[#17365D]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel"
            className="min-w-[40px] min-h-[40px] rounded-full bg-slate-100 hover:bg-slate-200 text-[#17365D] inline-flex items-center justify-center cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-5 overflow-y-auto space-y-4">{children}</div>
      </div>
    </div>
  );
}

export default function TipTapArticleEditor({
  initialDoc,
  docRevisionKey,
  allArticles,
  currentArticleId,
  mediaLibrary,
  onUploadMedia,
  onUploadFile,
  onChange,
}: TipTapArticleEditorProps) {
  const [isTouchMode, setIsTouchMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(pointer: coarse)').matches ||
      window.matchMedia('(max-width: 767px)').matches
    );
  });
  const [viewportBottomOffset, setViewportBottomOffset] = useState(0);
  const [activeSheet, setActiveSheet] = useState<SheetKind>(null);
  const [editingPos, setEditingPos] = useState<number | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [slashState, setSlashState] = useState<SlashPopupState | null>(null);
  const [, setSelectionTick] = useState(0);

  // Picker form states
  const [customHex, setCustomHex] = useState('#17365D');
  const [listStart, setListStart] = useState('1');
  const [quoteAttr, setQuoteAttr] = useState('');
  const [codeLang, setCodeLang] = useState<string>('plaintext');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkText, setLinkText] = useState('');
  const [linkBlank, setLinkBlank] = useState(true);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);

  const [imgSrc, setImgSrc] = useState('');
  const [imgAlt, setImgAlt] = useState('');
  const [imgCaption, setImgCaption] = useState('');
  const [imgCredit, setImgCredit] = useState('');
  const [imgWidth, setImgWidth] = useState(100);
  const [imgAlign, setImgAlign] = useState<'left' | 'center' | 'right' | 'full'>('full');

  const [galleryImages, setGalleryImages] = useState<Array<{ src: string; alt: string; caption: string }>>([]);
  const [galleryColumns, setGalleryColumns] = useState<2 | 3 | 4>(2);
  const [galleryCaption, setGalleryCaption] = useState('');

  const [ytUrl, setYtUrl] = useState('');
  const [ytStart, setYtStart] = useState('0');
  const [readAlsoSearch, setReadAlsoSearch] = useState('');
  const [calloutTone, setCalloutTone] = useState<'info' | 'warning' | 'important'>('info');
  const [calloutTitle, setCalloutTitle] = useState('');
  const [pqQuote, setPqQuote] = useState('');
  const [pqAttr, setPqAttr] = useState('');
  const [slashFilter, setSlashFilter] = useState('');

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const slashStateRef = useRef<SlashPopupState | null>(null);
  slashStateRef.current = slashState;
  const editorRef = useRef<Editor | null>(null);

  const imageAssets = useMemo(
    () => mediaLibrary.filter((m) => m.kind !== 'file'),
    [mediaLibrary],
  );
  const fileAssets = useMemo(
    () => mediaLibrary.filter((m) => m.kind === 'file'),
    [mediaLibrary],
  );

  // Deteksi perangkat sentuh / layar sempit
  useEffect(() => {
    const mqCoarse = window.matchMedia('(pointer: coarse)');
    const mqNarrow = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsTouchMode(mqCoarse.matches || mqNarrow.matches);
    sync();
    mqCoarse.addEventListener('change', sync);
    mqNarrow.addEventListener('change', sync);
    return () => {
      mqCoarse.removeEventListener('change', sync);
      mqNarrow.removeEventListener('change', sync);
    };
  }, []);

  // Tempelkan toolbar seluler di atas keyboard virtual via visualViewport
  useEffect(() => {
    if (!isTouchMode || typeof window === 'undefined' || !window.visualViewport) {
      setViewportBottomOffset(0);
      return;
    }
    const vv = window.visualViewport;
    const sync = () => {
      const offset = Math.max(0, window.innerHeight - (vv.height + vv.offsetTop));
      setViewportBottomOffset(Math.round(offset));
    };
    sync();
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    return () => {
      vv.removeEventListener('resize', sync);
      vv.removeEventListener('scroll', sync);
    };
  }, [isTouchMode]);

  const openSheet = useCallback((kind: SheetKind, pos: number | null = null) => {
    setSheetError(null);
    setEditingPos(pos);
    setActiveSheet(kind);
  }, []);

  const handleEditNode = useCallback((req: CustomNodeEditRequest) => {
    setSheetError(null);
    setEditingPos(req.pos);
    if (req.type === 'image') {
      setImgSrc(String(req.attrs.src ?? ''));
      setImgAlt(String(req.attrs.alt ?? ''));
      setImgCaption(String(req.attrs.caption ?? ''));
      setImgCredit(String(req.attrs.credit ?? ''));
      const w = Number(req.attrs.width);
      setImgWidth(Number.isFinite(w) && w >= 10 && w <= 100 ? Math.round(w) : 100);
      const al = String(req.attrs.align ?? 'full');
      setImgAlign(al === 'left' || al === 'center' || al === 'right' ? al : 'full');
      setActiveSheet('image');
    } else if (req.type === 'youtube') {
      setYtUrl(String(req.attrs.src || req.attrs.videoId || ''));
      setYtStart(String(req.attrs.start ?? 0));
      setActiveSheet('youtube');
    } else if (req.type === 'readAlso') {
      setReadAlsoSearch('');
      setActiveSheet('readAlso');
    } else if (req.type === 'callout') {
      const t = String(req.attrs.tone ?? 'info');
      setCalloutTone(t === 'warning' || t === 'important' ? t : 'info');
      setCalloutTitle(String(req.attrs.title ?? ''));
      setActiveSheet('callout');
    } else if (req.type === 'pullQuote') {
      setPqQuote(String(req.attrs.quote ?? ''));
      setPqAttr(String(req.attrs.attribution ?? ''));
      setActiveSheet('pullQuote');
    } else if (req.type === 'photoGallery') {
      const imgs = Array.isArray(req.attrs.images)
        ? (req.attrs.images as Array<{ src?: string; alt?: string; caption?: string }>).map((i) => ({
            src: String(i.src ?? ''),
            alt: String(i.alt ?? ''),
            caption: String(i.caption ?? ''),
          }))
        : [];
      setGalleryImages(imgs);
      const cols = Number(req.attrs.columns);
      setGalleryColumns(cols === 3 || cols === 4 ? cols : 2);
      setGalleryCaption(String(req.attrs.caption ?? ''));
      setActiveSheet('photoGallery');
    }
  }, []);

  const executeSlashItem = useCallback(
    (ed: Editor, item: SlashCommandItem) => {
      switch (item.id) {
        case 'paragraph':
          ed.chain().focus().setParagraph().run();
          break;
        case 'h2':
          ed.chain().focus().setHeading({ level: 2 }).run();
          break;
        case 'h3':
          ed.chain().focus().setHeading({ level: 3 }).run();
          break;
        case 'h4':
          ed.chain().focus().setHeading({ level: 4 }).run();
          break;
        case 'bulletList':
          ed.chain().focus().toggleBulletList().run();
          break;
        case 'orderedList':
          ed.chain().focus().toggleOrderedList().run();
          break;
        case 'taskList':
          ed.chain().focus().toggleTaskList().run();
          break;
        case 'blockquote':
          ed.chain().focus().toggleBlockquote().run();
          break;
        case 'pullQuote':
          setPqQuote('');
          setPqAttr('');
          openSheet('pullQuote', null);
          break;
        case 'callout':
          setCalloutTone('info');
          setCalloutTitle('');
          openSheet('callout', null);
          break;
        case 'readAlso':
          setReadAlsoSearch('');
          openSheet('readAlso', null);
          break;
        case 'image':
          setImgSrc('');
          setImgAlt('');
          setImgCaption('');
          setImgCredit('Dokumentasi IX-H');
          setImgWidth(100);
          setImgAlign('full');
          openSheet('image', null);
          break;
        case 'photoGallery':
          setGalleryImages([]);
          setGalleryColumns(2);
          setGalleryCaption('');
          openSheet('photoGallery', null);
          break;
        case 'youtube':
          setYtUrl('');
          setYtStart('0');
          openSheet('youtube', null);
          break;
        case 'fileAttachment':
          openSheet('fileAttachment', null);
          break;
        case 'table':
          ed.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
          break;
        case 'codeBlock':
          ed.chain().focus().toggleCodeBlock().run();
          break;
        case 'horizontalRule':
          ed.chain().focus().setHorizontalRule().run();
          break;
      }
    },
    [openSheet],
  );

  const extensions = useMemo(
    () =>
      createArticleTipTapExtensions({
        placeholder: 'Mulai menulis isi artikel di sini… Ketik / untuk menyisipkan blok cepat.',
        onEditNode: (req) => handleEditNode(req),
        onSlashSelect: (ed, item) => executeSlashItem(ed, item),
        slashRender: () => ({
          onStart: (props: SuggestionProps<SlashCommandItem>) => {
            setSlashState({
              items: props.items,
              selectedIndex: 0,
              rect: props.clientRect?.() ?? null,
              command: (item) => props.command(item),
            });
          },
          onUpdate: (props: SuggestionProps<SlashCommandItem>) => {
            setSlashState((prev) => ({
              items: props.items,
              selectedIndex: Math.min(prev?.selectedIndex ?? 0, Math.max(0, props.items.length - 1)),
              rect: props.clientRect?.() ?? null,
              command: (item) => props.command(item),
            }));
          },
          onKeyDown: ({ event }: { event: KeyboardEvent }) => {
            const cur = slashStateRef.current;
            if (!cur || cur.items.length === 0) return false;
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setSlashState({ ...cur, selectedIndex: (cur.selectedIndex + 1) % cur.items.length });
              return true;
            }
            if (event.key === 'ArrowUp') {
              event.preventDefault();
              setSlashState({
                ...cur,
                selectedIndex: (cur.selectedIndex - 1 + cur.items.length) % cur.items.length,
              });
              return true;
            }
            if (event.key === 'Enter') {
              event.preventDefault();
              const chosen = cur.items[cur.selectedIndex];
              if (chosen) cur.command(chosen);
              return true;
            }
            if (event.key === 'Escape') {
              event.preventDefault();
              setSlashState(null);
              return true;
            }
            return false;
          },
          onExit: () => setSlashState(null),
        }),
      }),
    [handleEditNode, executeSlashItem],
  );

  const editor = useEditor({
    extensions,
    content: initialDoc,
    immediatelyRender: true,
    editorProps: {
      attributes: {
        class: 'ixh-prose min-h-[340px] sm:min-h-[420px] px-4 sm:px-7 py-6 max-w-none focus:outline-none',
        spellcheck: 'true',
        'aria-label': 'Editor isi artikel',
      },
      transformPastedHTML: (html) => cleanPastedHtml(html),
    },
    onUpdate: ({ editor: ed }) => {
      const normalized = normalizeTipTapDocForSave(ed.getJSON() as TipTapDoc);
      onChangeRef.current(normalized);
    },
    onSelectionUpdate: () => {
      setSelectionTick((t) => t + 1);
    },
    onTransaction: () => {
      setSelectionTick((t) => t + 1);
    },
  });

  editorRef.current = editor;

  // Sinkronkan dokumen ketika pengguna memulihkan draf
  const lastRevRef = useRef(docRevisionKey);
  useEffect(() => {
    if (!editor || lastRevRef.current === docRevisionKey) return;
    lastRevRef.current = docRevisionKey;
    editor.commands.setContent(initialDoc, { emitUpdate: false });
  }, [editor, docRevisionKey, initialDoc]);

  const currentJson = editor ? (editor.getJSON() as TipTapDoc) : initialDoc;
  const wordCount = countDocWords(currentJson);
  const charCount = editor?.storage.characterCount?.characters?.() ?? 0;
  const readingMinutes = computeReadingMinutes(wordCount);
  const hasH1 = docHasBodyH1(currentJson);

  const activeTextStyle = editor?.getAttributes('textStyle') ?? {};
  const activeColor = typeof activeTextStyle.color === 'string' ? activeTextStyle.color : '#334155';
  const activeFont = typeof activeTextStyle.fontFamily === 'string' ? activeTextStyle.fontFamily : '';
  const activeSize = typeof activeTextStyle.fontSize === 'string' ? activeTextStyle.fontSize : '';
  const activeLineHeight = typeof activeTextStyle.lineHeight === 'string' ? activeTextStyle.lineHeight : '';

  const activeHeadingLabel = editor?.isActive('heading', { level: 1 })
    ? 'H1'
    : editor?.isActive('heading', { level: 2 })
      ? 'H2'
      : editor?.isActive('heading', { level: 3 })
        ? 'H3'
        : editor?.isActive('heading', { level: 4 })
          ? 'H4'
          : 'Teks';

  const openLinkPicker = () => {
    if (!editor) return;
    const prev = editor.getAttributes('link');
    const { from, to } = editor.state.selection;
    setLinkUrl(String(prev.href ?? ''));
    setLinkText(editor.state.doc.textBetween(from, to, ' '));
    setLinkBlank(prev.target ? prev.target === '_blank' : true);
    openSheet('link');
  };

  const openColorPicker = () => {
    setCustomHex(isValidHexColor(activeColor) ? activeColor : '#17365D');
    openSheet('color');
  };

  const openOrderedListPicker = () => {
    if (!editor) return;
    const attrs = editor.getAttributes('orderedList');
    setListStart(String(attrs.start ?? 1));
    openSheet('orderedList');
  };

  const openBlockquotePicker = () => {
    if (!editor) return;
    const attrs = editor.getAttributes('blockquote');
    setQuoteAttr(String(attrs.attribution ?? ''));
    openSheet('blockquote');
  };

  const openCodeBlockPicker = () => {
    if (!editor) return;
    const attrs = editor.getAttributes('codeBlock');
    setCodeLang(String(attrs.language ?? 'plaintext'));
    openSheet('codeBlock');
  };

  const openNewImagePicker = () => {
    setImgSrc('');
    setImgAlt('');
    setImgCaption('');
    setImgCredit('Dokumentasi IX-H');
    setImgWidth(100);
    setImgAlign('full');
    openSheet('image', null);
  };

  const openNewGalleryPicker = () => {
    setGalleryImages([]);
    setGalleryColumns(2);
    setGalleryCaption('');
    openSheet('photoGallery', null);
  };

  const handleSaveLink = () => {
    if (!editor) return;
    const clean = linkUrl.trim();
    if (!clean) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      setActiveSheet(null);
      return;
    }
    const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:|^\/|^#/.test(clean) ? clean : `https://${clean}`;
    if (!isValidArticleLinkHref(candidate)) {
      setSheetError('URL tautan tidak valid. Gunakan https://, http://, mailto:, tel:, atau path internal /...');
      return;
    }
    const { empty } = editor.state.selection;
    const linkAttrs = {
      href: candidate,
      target: linkBlank ? '_blank' : '_self',
      rel: linkBlank ? 'noopener noreferrer' : '',
    };
    if (empty && linkText.trim()) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'text',
          text: linkText.trim(),
          marks: [{ type: 'link', attrs: linkAttrs }],
        })
        .run();
    } else {
      editor.chain().focus().extendMarkRange('link').setLink(linkAttrs).run();
    }
    setActiveSheet(null);
  };

  const handleSaveImage = () => {
    if (!editor) return;
    if (!imgSrc.trim()) {
      setSheetError('Unggah gambar atau pilih dari pustaka media terlebih dahulu.');
      return;
    }
    if (!imgAlt.trim()) {
      setSheetError('Teks alternatif (alt text) wajib diisi untuk aksesibilitas pembaca.');
      return;
    }
    const clampedW = Math.min(100, Math.max(10, Math.round(Number(imgWidth) || 100)));
    const attrs = {
      src: imgSrc.trim(),
      alt: imgAlt.trim(),
      caption: imgCaption.trim(),
      credit: imgCredit.trim(),
      width: imgAlign === 'full' ? 100 : clampedW,
      align: imgAlign,
    };
    if (editingPos !== null) {
      const tr = editor.state.tr.setNodeMarkup(editingPos, undefined, attrs);
      editor.view.dispatch(tr);
      editor.commands.focus();
    } else {
      editor.chain().focus().setImage(attrs as Parameters<typeof editor.commands.setImage>[0]).run();
    }
    setActiveSheet(null);
  };

  const handleSaveGallery = () => {
    if (!editor) return;
    if (galleryImages.length < 2 || galleryImages.length > 4) {
      setSheetError('Pilih antara 2 sampai 4 foto untuk blok galeri.');
      return;
    }
    const attrs = {
      images: galleryImages.map((i) => ({
        src: i.src.trim(),
        alt: i.alt.trim(),
        caption: i.caption.trim(),
      })),
      columns: galleryColumns,
      caption: galleryCaption.trim(),
    };
    if (editingPos !== null) {
      const tr = editor.state.tr.setNodeMarkup(editingPos, undefined, attrs);
      editor.view.dispatch(tr);
    } else {
      editor.chain().focus().insertContent({ type: 'photoGallery', attrs }).run();
    }
    setActiveSheet(null);
  };

  const handleSaveYouTube = () => {
    if (!editor) return;
    const vid = extractYouTubeId(ytUrl);
    if (!vid) {
      setSheetError('Tautan atau ID video YouTube tidak valid.');
      return;
    }
    const startSec = Math.max(0, Math.floor(Number(ytStart) || 0));
    const attrs = {
      videoId: vid,
      src: `https://www.youtube.com/watch?v=${vid}`,
      start: startSec,
    };
    if (editingPos !== null) {
      const tr = editor.state.tr.setNodeMarkup(editingPos, undefined, attrs);
      editor.view.dispatch(tr);
    } else {
      editor.chain().focus().insertContent({ type: 'youtube', attrs }).run();
    }
    setActiveSheet(null);
  };

  const handleSelectReadAlso = (art: ArticleRecord) => {
    if (!editor) return;
    const attrs = {
      articleId: art.id,
      slug: art.slug,
      title: art.title,
      category: art.category,
    };
    if (editingPos !== null) {
      const tr = editor.state.tr.setNodeMarkup(editingPos, undefined, attrs);
      editor.view.dispatch(tr);
    } else {
      editor.chain().focus().insertContent({ type: 'readAlso', attrs }).run();
    }
    setActiveSheet(null);
  };

  const handleSaveCallout = () => {
    if (!editor) return;
    const attrs = { tone: calloutTone, title: calloutTitle.trim() };
    if (editingPos !== null) {
      const tr = editor.state.tr.setNodeMarkup(editingPos, undefined, attrs);
      editor.view.dispatch(tr);
    } else {
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'callout',
          attrs,
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tulis isi catatan di sini...' }] }],
        })
        .run();
    }
    setActiveSheet(null);
  };

  const handleSavePullQuote = () => {
    if (!editor) return;
    if (!pqQuote.trim()) {
      setSheetError('Teks kutipan wajib diisi.');
      return;
    }
    const attrs = { quote: pqQuote.trim(), attribution: pqAttr.trim() };
    if (editingPos !== null) {
      const tr = editor.state.tr.setNodeMarkup(editingPos, undefined, attrs);
      editor.view.dispatch(tr);
    } else {
      editor.chain().focus().insertContent({ type: 'pullQuote', attrs }).run();
    }
    setActiveSheet(null);
  };

  const handleInsertFileAsset = (asset: MediaAsset) => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'fileAttachment',
        attrs: {
          url: asset.url,
          filename: asset.filename,
          sizeBytes: asset.sizeBytes,
          mimeType: asset.mimeType,
        },
      })
      .run();
    setActiveSheet(null);
  };

  const btnCls = (active = false, disabled = false) =>
    `shrink-0 inline-flex items-center justify-center gap-1 rounded-xl border text-xs font-bold transition-colors ${
      isTouchMode ? 'min-w-[44px] min-h-[44px] px-2.5' : 'min-w-[34px] min-h-[36px] px-2'
    } ${
      disabled
        ? 'opacity-35 cursor-not-allowed border-transparent text-slate-400'
        : active
          ? 'bg-[#17365D] text-[#F5A31A] border-[#17365D] cursor-pointer'
          : 'bg-white text-[#17365D] border-slate-200/80 hover:bg-[#EAF1F8] cursor-pointer'
    }`;

  const sep = <span aria-hidden="true" className="shrink-0 w-px h-6 bg-slate-200 mx-0.5 self-center" />;

  const renderToolbarButtons = () => {
    if (!editor) return null;
    const inTable = editor.isActive('table');
    return (
      <>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          aria-label="Urungkan (Undo)"
          title="Urungkan"
          className={btnCls(false, !editor.can().undo())}
        >
          <Undo2 size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          aria-label="Ulangi (Redo)"
          title="Ulangi"
          className={btnCls(false, !editor.can().redo())}
        >
          <Redo2 size={16} />
        </button>

        {sep}

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setSlashFilter('');
            openSheet('slash');
          }}
          aria-label="Sisipkan blok cepat (/)"
          title="Sisipkan blok (/)"
          className={btnCls(activeSheet === 'slash')}
        >
          <Slash size={15} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => openSheet('heading')}
          aria-label="Pilih gaya paragraf atau heading"
          title="Paragraf / Heading"
          className={btnCls(editor.isActive('heading'))}
        >
          <span>{activeHeadingLabel}</span>
          <ChevronDown size={13} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => openSheet('font')}
          aria-label="Pilih jenis huruf"
          title="Jenis huruf"
          className={btnCls(Boolean(activeFont))}
        >
          <Type size={15} />
          <ChevronDown size={12} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => openSheet('size')}
          aria-label="Pilih ukuran huruf"
          title="Ukuran huruf"
          className={btnCls(Boolean(activeSize))}
        >
          <span className="tabular-nums">{activeSize ? activeSize.replace('px', '') : '18'}</span>
          <ChevronDown size={12} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => openSheet('lineHeight')}
          aria-label="Pilih spasi baris"
          title="Spasi baris"
          className={btnCls(Boolean(activeLineHeight))}
        >
          <span className="tabular-nums">↕{activeLineHeight || ''}</span>
        </button>

        {sep}

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleBold().run()}
          aria-pressed={editor.isActive('bold')}
          aria-label="Tebal (Bold)"
          title="Tebal"
          className={btnCls(editor.isActive('bold'))}
        >
          <Bold size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          aria-pressed={editor.isActive('italic')}
          aria-label="Miring (Italic)"
          title="Miring"
          className={btnCls(editor.isActive('italic'))}
        >
          <Italic size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          aria-pressed={editor.isActive('underline')}
          aria-label="Garis bawah (Underline)"
          title="Garis bawah"
          className={btnCls(editor.isActive('underline'))}
        >
          <UnderlineIcon size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleStrike().run()}
          aria-pressed={editor.isActive('strike')}
          aria-label="Coret (Strikethrough)"
          title="Coret"
          className={btnCls(editor.isActive('strike'))}
        >
          <Strikethrough size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleCode().run()}
          aria-pressed={editor.isActive('code')}
          aria-label="Kode sebaris"
          title="Kode sebaris"
          className={btnCls(editor.isActive('code'))}
        >
          <Code size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleSubscript().run()}
          aria-pressed={editor.isActive('subscript')}
          aria-label="Subscript"
          title="Subscript"
          className={btnCls(editor.isActive('subscript'))}
        >
          <SubscriptIcon size={15} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleSuperscript().run()}
          aria-pressed={editor.isActive('superscript')}
          aria-label="Superscript"
          title="Superscript"
          className={btnCls(editor.isActive('superscript'))}
        >
          <SuperscriptIcon size={15} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={openColorPicker}
          aria-label="Warna teks"
          title="Warna teks"
          className={btnCls(Boolean(activeTextStyle.color))}
        >
          <Palette size={15} />
          <span
            aria-hidden="true"
            className="w-3 h-3 rounded-full border border-slate-300"
            style={{ backgroundColor: isValidHexColor(activeColor) ? activeColor : '#334155' }}
          />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => openSheet('highlight')}
          aria-pressed={editor.isActive('highlight')}
          aria-label="Sorotan teks (Highlight)"
          title="Sorotan teks"
          className={btnCls(editor.isActive('highlight'))}
        >
          <Highlighter size={15} />
        </button>

        {sep}

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => openSheet('align')}
          aria-label="Perataan teks"
          title="Perataan teks"
          className={btnCls(
            editor.isActive({ textAlign: 'center' }) ||
              editor.isActive({ textAlign: 'right' }) ||
              editor.isActive({ textAlign: 'justify' }),
          )}
        >
          {editor.isActive({ textAlign: 'center' }) ? (
            <AlignCenter size={16} />
          ) : editor.isActive({ textAlign: 'right' }) ? (
            <AlignRight size={16} />
          ) : editor.isActive({ textAlign: 'justify' }) ? (
            <AlignJustify size={16} />
          ) : (
            <AlignLeft size={16} />
          )}
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          aria-pressed={editor.isActive('bulletList')}
          aria-label="Daftar poin"
          title="Daftar poin"
          className={btnCls(editor.isActive('bulletList'))}
        >
          <List size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={openOrderedListPicker}
          aria-pressed={editor.isActive('orderedList')}
          aria-label="Daftar bernomor"
          title="Daftar bernomor & nomor awal"
          className={btnCls(editor.isActive('orderedList'))}
        >
          <ListOrdered size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
          aria-pressed={editor.isActive('taskList')}
          aria-label="Daftar centang"
          title="Daftar centang"
          className={btnCls(editor.isActive('taskList'))}
        >
          <CheckSquare size={16} />
        </button>

        {sep}

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={openLinkPicker}
          aria-pressed={editor.isActive('link')}
          aria-label="Sisipkan atau ubah tautan"
          title="Tautan"
          className={btnCls(editor.isActive('link'))}
        >
          <Link2 size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={openNewImagePicker}
          aria-label="Sisipkan gambar"
          title="Sisipkan gambar"
          className={btnCls(false)}
        >
          <ImagePlus size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={openNewGalleryPicker}
          aria-label="Sisipkan galeri 2–4 foto"
          title="Galeri foto"
          className={btnCls(false)}
        >
          <Images size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setYtUrl('');
            setYtStart('0');
            openSheet('youtube', null);
          }}
          aria-label="Sematkan video YouTube"
          title="Video YouTube"
          className={btnCls(false)}
        >
          <Youtube size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => openSheet('fileAttachment')}
          aria-label="Lampirkan file dokumen"
          title="Lampiran file"
          className={btnCls(false)}
        >
          <FileUp size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => openSheet('table')}
          aria-pressed={inTable}
          aria-label="Kelola tabel"
          title="Tabel"
          className={btnCls(inTable)}
        >
          <TableIcon size={16} />
        </button>

        {sep}

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={openBlockquotePicker}
          aria-pressed={editor.isActive('blockquote')}
          aria-label="Kutipan dan sumber"
          title="Kutipan"
          className={btnCls(editor.isActive('blockquote'))}
        >
          <Quote size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setPqQuote('');
            setPqAttr('');
            openSheet('pullQuote', null);
          }}
          aria-label="Kutipan besar (Pull Quote)"
          title="Kutipan besar"
          className={btnCls(false)}
        >
          <TextQuote size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setCalloutTone('info');
            setCalloutTitle('');
            openSheet('callout', null);
          }}
          aria-label="Kotak catatan (Callout)"
          title="Kotak catatan"
          className={btnCls(false)}
        >
          <Info size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setReadAlsoSearch('');
            openSheet('readAlso', null);
          }}
          aria-label="Sisipkan blok Baca juga"
          title="Baca juga"
          className={btnCls(false)}
        >
          <Bookmark size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={openCodeBlockPicker}
          aria-pressed={editor.isActive('codeBlock')}
          aria-label="Blok kode"
          title="Blok kode"
          className={btnCls(editor.isActive('codeBlock'))}
        >
          <FileCode2 size={16} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
          aria-label="Garis pemisah"
          title="Garis pemisah"
          className={btnCls(false)}
        >
          <Minus size={16} />
        </button>

        {sep}

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => moveTopLevelBlock(editor, 'up')}
          aria-label="Pindahkan blok ke atas"
          title="Naikkan blok"
          className={btnCls(false)}
        >
          <ArrowUp size={15} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => moveTopLevelBlock(editor, 'down')}
          aria-label="Pindahkan blok ke bawah"
          title="Turunkan blok"
          className={btnCls(false)}
        >
          <ArrowDown size={15} />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
          aria-label="Bersihkan format teks"
          title="Bersihkan format"
          className={btnCls(false)}
        >
          <RemoveFormatting size={15} />
        </button>
      </>
    );
  };

  const contrastRatio = isValidHexColor(customHex) ? hexContrastRatio(customHex, '#FFFFFF') : 21;
  const selectableArticles = useMemo(() => {
    const q = readAlsoSearch.trim().toLowerCase();
    return allArticles
      .filter((a) => a.id !== currentArticleId && Boolean(a.slug))
      .filter(
        (a) =>
          !q ||
          a.title.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q),
      );
  }, [allArticles, currentArticleId, readAlsoSearch]);

  const filteredSlashItems = useMemo(() => {
    const q = slashFilter.trim().toLowerCase();
    if (!q) return SLASH_COMMAND_ITEMS;
    return SLASH_COMMAND_ITEMS.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        i.keywords.some((k) => k.includes(q)),
    );
  }, [slashFilter]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-visible">
      {/* Toolbar Desktop (sticky di atas kanvas) */}
      {!isTouchMode && (
        <div
          role="toolbar"
          aria-label="Toolbar pemformatan artikel"
          className="sticky top-0 z-20 bg-[#EAF1F8] border-b border-slate-200 px-3 py-2 rounded-t-2xl flex flex-wrap items-center gap-1"
        >
          {renderToolbarButtons()}
        </div>
      )}

      {/* Peringatan H1 non-blocking */}
      {hasH1 && (
        <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 flex items-center gap-2">
          <AlertTriangle size={15} className="text-amber-700 shrink-0" aria-hidden="true" />
          <span>
            Heading 1 (H1) terdeteksi di dalam isi. Judul artikel sudah memakai H1; saat terbit publik H1 di badan artikel akan dirender sebagai H2. Disarankan memakai H2–H4.
          </span>
        </div>
      )}

      {/* BubbleMenu khusus desktop (pointer fine >= 768px) — TIDAK dirender di perangkat sentuh */}
      {editor && !isTouchMode && (
        <BubbleMenu
          editor={editor}
          shouldShow={({ editor: ed, state }) =>
            !state.selection.empty &&
            !ed.isActive('image') &&
            !ed.isActive('codeBlock') &&
            !ed.isActive('youtube')
          }
          className="flex items-center gap-1 rounded-2xl bg-[#0F2542] p-1.5 border border-white/15 ixh-shadow-card"
        >
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBold().run()}
            aria-label="Tebal"
            className={`w-9 h-9 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              editor.isActive('bold') ? 'bg-[#F5A31A] text-[#17365D]' : 'text-white hover:bg-white/15'
            }`}
          >
            <Bold size={15} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            aria-label="Miring"
            className={`w-9 h-9 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              editor.isActive('italic') ? 'bg-[#F5A31A] text-[#17365D]' : 'text-white hover:bg-white/15'
            }`}
          >
            <Italic size={15} />
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            aria-label="Garis bawah"
            className={`w-9 h-9 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              editor.isActive('underline') ? 'bg-[#F5A31A] text-[#17365D]' : 'text-white hover:bg-white/15'
            }`}
          >
            <UnderlineIcon size={15} />
          </button>
          <button
            type="button"
            onClick={openLinkPicker}
            aria-label="Tautan"
            className={`w-9 h-9 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              editor.isActive('link') ? 'bg-[#F5A31A] text-[#17365D]' : 'text-white hover:bg-white/15'
            }`}
          >
            <Link2 size={15} />
          </button>
          <button
            type="button"
            onClick={() => openSheet('highlight')}
            aria-label="Sorotan"
            className={`w-9 h-9 rounded-lg inline-flex items-center justify-center cursor-pointer ${
              editor.isActive('highlight') ? 'bg-[#F5A31A] text-[#17365D]' : 'text-white hover:bg-white/15'
            }`}
          >
            <Highlighter size={15} />
          </button>
          <button
            type="button"
            onClick={openColorPicker}
            aria-label="Warna teks"
            className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-white hover:bg-white/15 cursor-pointer"
          >
            <Palette size={15} />
          </button>
        </BubbleMenu>
      )}

      {/* Kanvas editor */}
      <div className={isTouchMode ? 'pb-16' : ''}>
        <EditorContent editor={editor} />
      </div>

      {/* Status bar kata / karakter / waktu baca */}
      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 rounded-b-2xl flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
        <span>
          <strong className="text-[#17365D]">{wordCount}</strong> kata ·{' '}
          <strong className="text-[#17365D]">{charCount}</strong> karakter · estimasi{' '}
          <strong className="text-[#17365D]">{readingMinutes} menit baca</strong>
        </span>
        <span className="text-slate-500">
          {isTouchMode ? 'Geser toolbar di bawah untuk semua alat format' : 'Ketik / untuk sisipkan blok'}
        </span>
      </div>

      {/* Toolbar Seluler (lengkap, geser horizontal, menempel di atas keyboard via visualViewport) */}
      {isTouchMode && (
        <div
          role="toolbar"
          aria-label="Toolbar pemformatan artikel seluler"
          style={{ bottom: `${viewportBottomOffset}px` }}
          className="fixed left-0 right-0 z-[60] bg-[#EAF1F8] border-t-2 border-[#17365D]/15 px-2 py-2 flex items-center gap-1.5 overflow-x-auto ixh-no-scrollbar"
        >
          {renderToolbarButtons()}
        </div>
      )}

      {/* Popup inline saat mengetik / */}
      {slashState && slashState.items.length > 0 && (
        <div
          role="listbox"
          aria-label="Perintah sisip blok"
          style={
            isTouchMode || !slashState.rect
              ? { left: '12px', right: '12px', bottom: `${viewportBottomOffset + 66}px` }
              : {
                  left: `${Math.min(Math.max(12, slashState.rect.left), window.innerWidth - 310)}px`,
                  top: `${Math.min(slashState.rect.bottom + 6, window.innerHeight - 280)}px`,
                  width: '296px',
                }
          }
          className="fixed z-[65] rounded-2xl bg-white border border-slate-200 ixh-shadow-card max-h-64 overflow-y-auto p-1.5"
        >
          {slashState.items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={idx === slashState.selectedIndex}
              onMouseDown={(e) => {
                e.preventDefault();
                slashState.command(item);
              }}
              className={`w-full text-left px-3 py-2 rounded-xl transition-colors cursor-pointer ${
                idx === slashState.selectedIndex
                  ? 'bg-[#17365D] text-white'
                  : 'text-[#17365D] hover:bg-[#EAF1F8]'
              }`}
            >
              <p className="text-xs font-bold">{item.label}</p>
              <p
                className={`text-xs ${
                  idx === slashState.selectedIndex ? 'text-white/80' : 'text-slate-500'
                }`}
              >
                {item.description}
              </p>
            </button>
          ))}
        </div>
      )}

      {/* === PICKERS (Bottom Sheet di seluler, Modal ringkas di desktop) === */}

      {activeSheet === 'slash' && editor && (
        <PickerContainer title="Sisipkan Blok" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <input
            type="search"
            value={slashFilter}
            onChange={(e) => setSlashFilter(e.target.value)}
            placeholder="Cari blok (gambar, tabel, youtube, kutipan...)"
            className="w-full rounded-xl border border-slate-200 px-3.5 min-h-[44px] text-sm"
          />
          <div className="space-y-1.5">
            {filteredSlashItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveSheet(null);
                  executeSlashItem(editor, item);
                }}
                className="w-full text-left rounded-xl border border-slate-200 hover:border-[#245A92] hover:bg-[#EAF1F8]/60 px-4 py-3 min-h-[44px] cursor-pointer"
              >
                <p className="text-sm font-bold text-[#17365D]">{item.label}</p>
                <p className="text-xs text-slate-600">{item.description}</p>
              </button>
            ))}
          </div>
        </PickerContainer>
      )}

      {activeSheet === 'heading' && editor && (
        <PickerContainer title="Paragraf & Heading" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <div className="space-y-2">
            {[
              { label: 'Paragraf standar', active: editor.isActive('paragraph'), run: () => editor.chain().focus().setParagraph().run(), cls: 'text-base font-normal' },
              { label: 'Heading 2 — Subjudul utama (disarankan)', active: editor.isActive('heading', { level: 2 }), run: () => editor.chain().focus().setHeading({ level: 2 }).run(), cls: 'text-xl font-extrabold' },
              { label: 'Heading 3 — Sub-bagian', active: editor.isActive('heading', { level: 3 }), run: () => editor.chain().focus().setHeading({ level: 3 }).run(), cls: 'text-lg font-bold' },
              { label: 'Heading 4 — Rincian kecil', active: editor.isActive('heading', { level: 4 }), run: () => editor.chain().focus().setHeading({ level: 4 }).run(), cls: 'text-base font-bold' },
              { label: 'Heading 1 — Besar (dirender H2 di publik)', active: editor.isActive('heading', { level: 1 }), run: () => editor.chain().focus().setHeading({ level: 1 }).run(), cls: 'text-2xl font-extrabold' },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => {
                  opt.run();
                  setActiveSheet(null);
                }}
                className={`w-full text-left px-4 py-3 min-h-[44px] rounded-xl border cursor-pointer ${opt.cls} ${
                  opt.active
                    ? 'bg-[#17365D] text-white border-[#17365D]'
                    : 'bg-white text-[#17365D] border-slate-200 hover:bg-[#EAF1F8]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </PickerContainer>
      )}

      {activeSheet === 'font' && editor && (
        <PickerContainer title="Jenis Huruf" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().unsetFontFamily().run();
                setActiveSheet(null);
              }}
              className={`w-full text-left px-4 py-3 min-h-[44px] rounded-xl border text-sm font-semibold cursor-pointer ${
                !activeFont ? 'bg-[#17365D] text-white border-[#17365D]' : 'border-slate-200 hover:bg-[#EAF1F8]'
              }`}
            >
              Default Editorial (Newsreader)
            </button>
            {ALLOWED_FONT_FAMILIES.map((font) => (
              <button
                key={font.value}
                type="button"
                style={{ fontFamily: font.value }}
                onClick={() => {
                  editor.chain().focus().setFontFamily(font.value).run();
                  setActiveSheet(null);
                }}
                className={`w-full text-left px-4 py-3 min-h-[44px] rounded-xl border text-base cursor-pointer ${
                  activeFont === font.value
                    ? 'bg-[#17365D] text-white border-[#17365D]'
                    : 'border-slate-200 hover:bg-[#EAF1F8]'
                }`}
              >
                {font.label}
              </button>
            ))}
          </div>
        </PickerContainer>
      )}

      {activeSheet === 'size' && editor && (
        <PickerContainer title="Ukuran Huruf" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {ALLOWED_FONT_SIZES.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => {
                  editor.chain().focus().setFontSize(sz).run();
                  setActiveSheet(null);
                }}
                className={`min-h-[44px] rounded-xl border text-sm font-bold tabular-nums cursor-pointer ${
                  activeSize === sz
                    ? 'bg-[#17365D] text-[#F5A31A] border-[#17365D]'
                    : 'border-slate-200 text-[#17365D] hover:bg-[#EAF1F8]'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              editor.chain().focus().unsetFontSize().run();
              setActiveSheet(null);
            }}
            className="w-full min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#17365D] cursor-pointer"
          >
            Kembalikan ukuran default
          </button>
        </PickerContainer>
      )}

      {activeSheet === 'lineHeight' && editor && (
        <PickerContainer title="Spasi Baris" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <div className="grid grid-cols-2 gap-2.5">
            {ALLOWED_LINE_HEIGHTS.map((lh) => (
              <button
                key={lh}
                type="button"
                onClick={() => {
                  editor.chain().focus().setLineHeight(lh).run();
                  setActiveSheet(null);
                }}
                className={`min-h-[48px] rounded-xl border text-sm font-bold tabular-nums cursor-pointer ${
                  activeLineHeight === lh
                    ? 'bg-[#17365D] text-[#F5A31A] border-[#17365D]'
                    : 'border-slate-200 text-[#17365D] hover:bg-[#EAF1F8]'
                }`}
              >
                Spasi {lh}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              editor.chain().focus().unsetLineHeight().run();
              setActiveSheet(null);
            }}
            className="w-full min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#17365D] cursor-pointer"
          >
            Kembalikan spasi default (1.75)
          </button>
        </PickerContainer>
      )}

      {activeSheet === 'align' && editor && (
        <PickerContainer title="Perataan Teks" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <div className="grid grid-cols-2 gap-2.5">
            {([
              { id: 'left', label: 'Rata kiri', icon: <AlignLeft size={18} /> },
              { id: 'center', label: 'Rata tengah', icon: <AlignCenter size={18} /> },
              { id: 'right', label: 'Rata kanan', icon: <AlignRight size={18} /> },
              { id: 'justify', label: 'Rata kiri-kanan', icon: <AlignJustify size={18} /> },
            ] as const).map((al) => (
              <button
                key={al.id}
                type="button"
                onClick={() => {
                  editor.chain().focus().setTextAlign(al.id).run();
                  setActiveSheet(null);
                }}
                className={`min-h-[48px] rounded-xl border px-4 inline-flex items-center justify-center gap-2 text-sm font-bold cursor-pointer ${
                  editor.isActive({ textAlign: al.id })
                    ? 'bg-[#17365D] text-[#F5A31A] border-[#17365D]'
                    : 'border-slate-200 text-[#17365D] hover:bg-[#EAF1F8]'
                }`}
              >
                {al.icon}
                <span>{al.label}</span>
              </button>
            ))}
          </div>
        </PickerContainer>
      )}

      {activeSheet === 'color' && editor && (
        <PickerContainer title="Warna Teks" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {PRESET_TEXT_COLORS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => {
                  editor.chain().focus().setColor(preset.value).run();
                  setActiveSheet(null);
                }}
                className="flex items-center gap-2 min-h-[44px] px-2.5 rounded-xl border border-slate-200 hover:border-[#245A92] cursor-pointer text-left"
              >
                <span
                  className="w-5 h-5 rounded-full border border-slate-300 shrink-0"
                  style={{ backgroundColor: preset.value }}
                />
                <span className="text-xs font-semibold truncate">{preset.label}</span>
              </button>
            ))}
          </div>
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <label className="block text-xs font-bold text-[#17365D]">Kode warna hex khusus</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={isValidHexColor(customHex) ? customHex : '#17365D'}
                onChange={(e) => setCustomHex(e.target.value.toUpperCase())}
                aria-label="Pemilih warna"
                className="w-12 h-11 rounded-xl border border-slate-200 cursor-pointer"
              />
              <input
                type="text"
                value={customHex}
                onChange={(e) => setCustomHex(e.target.value.toUpperCase())}
                placeholder="#17365D"
                className="flex-1 rounded-xl border border-slate-200 px-3 min-h-[44px] text-sm font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  if (!isValidHexColor(customHex)) {
                    setSheetError('Gunakan kode hex 6 digit yang valid (mis. #17365D).');
                    return;
                  }
                  editor.chain().focus().setColor(customHex.trim().toUpperCase()).run();
                  setActiveSheet(null);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#17365D] text-white text-xs font-bold cursor-pointer"
              >
                Terapkan
              </button>
            </div>
            {isValidHexColor(customHex) && contrastRatio < 4.5 && (
              <p className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                Peringatan keterbacaan: rasio kontras terhadap latar putih adalah <strong>{contrastRatio}:1</strong> (disarankan minimal 4.5:1). Anda tetap dapat menerapkannya bila diperlukan.
              </p>
            )}
            {sheetError && <p className="text-xs font-semibold text-red-700">{sheetError}</p>}
          </div>
          <button
            type="button"
            onClick={() => {
              editor.chain().focus().unsetColor().run();
              setActiveSheet(null);
            }}
            className="w-full min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#17365D] cursor-pointer"
          >
            Reset ke warna teks default
          </button>
        </PickerContainer>
      )}

      {activeSheet === 'highlight' && editor && (
        <PickerContainer title="Sorotan Teks (Highlight)" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <div className="grid grid-cols-3 gap-2.5">
            {ALLOWED_HIGHLIGHT_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => {
                  editor.chain().focus().setHighlight({ color: hex }).run();
                  setActiveSheet(null);
                }}
                style={{ backgroundColor: hex }}
                className="min-h-[48px] rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900 cursor-pointer"
              >
                {hex}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              editor.chain().focus().unsetHighlight().run();
              setActiveSheet(null);
            }}
            className="w-full min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#17365D] cursor-pointer"
          >
            Hapus sorotan
          </button>
        </PickerContainer>
      )}

      {activeSheet === 'orderedList' && editor && (
        <PickerContainer title="Daftar Bernomor" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <button
            type="button"
            onClick={() => {
              editor.chain().focus().toggleOrderedList().run();
              setActiveSheet(null);
            }}
            className="w-full min-h-[44px] rounded-xl bg-[#EAF1F8] hover:bg-[#17365D] text-[#17365D] hover:text-white text-sm font-bold cursor-pointer"
          >
            {editor.isActive('orderedList') ? 'Nonaktifkan daftar bernomor' : 'Aktifkan daftar bernomor'}
          </button>
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="block text-xs font-bold text-[#17365D]">Mulai dari nomor</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={9999}
                value={listStart}
                onChange={(e) => setListStart(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 px-3 min-h-[44px] text-sm font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  const n = Math.min(9999, Math.max(1, Math.floor(Number(listStart) || 1)));
                  if (!editor.isActive('orderedList')) {
                    editor.chain().focus().toggleOrderedList().updateAttributes('orderedList', { start: n }).run();
                  } else {
                    editor.chain().focus().updateAttributes('orderedList', { start: n }).run();
                  }
                  setActiveSheet(null);
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#17365D] text-white text-xs font-bold cursor-pointer"
              >
                Terapkan
              </button>
            </div>
          </div>
        </PickerContainer>
      )}

      {activeSheet === 'blockquote' && editor && (
        <PickerContainer title="Kutipan & Sumber" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <button
            type="button"
            onClick={() => {
              editor.chain().focus().toggleBlockquote().run();
              setActiveSheet(null);
            }}
            className="w-full min-h-[44px] rounded-xl bg-[#EAF1F8] hover:bg-[#17365D] text-[#17365D] hover:text-white text-sm font-bold cursor-pointer"
          >
            {editor.isActive('blockquote') ? 'Keluarkan dari kutipan' : 'Jadikan blok kutipan'}
          </button>
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="block text-xs font-bold text-[#17365D]">Sumber kutipan (opsional)</label>
            <input
              type="text"
              value={quoteAttr}
              onChange={(e) => setQuoteAttr(e.target.value)}
              placeholder="Contoh: Wali Kelas IX-H"
              className="w-full rounded-xl border border-slate-200 px-3.5 min-h-[44px] text-sm"
            />
            <button
              type="button"
              onClick={() => {
                if (!editor.isActive('blockquote')) {
                  editor.chain().focus().toggleBlockquote().updateAttributes('blockquote', { attribution: quoteAttr.trim() || null }).run();
                } else {
                  editor.chain().focus().updateAttributes('blockquote', { attribution: quoteAttr.trim() || null }).run();
                }
                setActiveSheet(null);
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#17365D] text-white text-xs font-bold cursor-pointer"
            >
              Simpan kutipan
            </button>
          </div>
        </PickerContainer>
      )}

      {activeSheet === 'codeBlock' && editor && (
        <PickerContainer title="Blok Kode" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <button
            type="button"
            onClick={() => {
              editor.chain().focus().toggleCodeBlock({ language: codeLang }).run();
              setActiveSheet(null);
            }}
            className="w-full min-h-[44px] rounded-xl bg-[#EAF1F8] hover:bg-[#17365D] text-[#17365D] hover:text-white text-sm font-bold cursor-pointer"
          >
            {editor.isActive('codeBlock') ? 'Keluarkan dari blok kode' : 'Sisipkan blok kode'}
          </button>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
            {ALLOWED_CODE_LANGUAGES.map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => {
                  setCodeLang(lang);
                  if (editor.isActive('codeBlock')) {
                    editor.chain().focus().updateAttributes('codeBlock', { language: lang }).run();
                  } else {
                    editor.chain().focus().toggleCodeBlock({ language: lang }).run();
                  }
                  setActiveSheet(null);
                }}
                className={`min-h-[42px] rounded-xl border font-mono text-xs font-bold cursor-pointer ${
                  codeLang === lang
                    ? 'bg-[#17365D] text-[#F5A31A] border-[#17365D]'
                    : 'border-slate-200 hover:bg-[#EAF1F8]'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
        </PickerContainer>
      )}

      {activeSheet === 'link' && editor && (
        <PickerContainer title="Atur Tautan" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <div>
            <label className="block text-xs font-bold text-[#17365D] mb-1">URL Tujuan</label>
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://... atau /berita/judul-artikel"
              className="w-full rounded-xl border border-slate-200 px-3.5 min-h-[44px] text-sm"
            />
          </div>
          {editor.state.selection.empty && (
            <div>
              <label className="block text-xs font-bold text-[#17365D] mb-1">Teks Tautan</label>
              <input
                type="text"
                value={linkText}
                onChange={(e) => setLinkText(e.target.value)}
                placeholder="Lihat jadwal selengkapnya"
                className="w-full rounded-xl border border-slate-200 px-3.5 min-h-[44px] text-sm"
              />
            </div>
          )}
          <label className="inline-flex items-center gap-2.5 text-sm font-medium text-[#334155]">
            <input
              type="checkbox"
              checked={linkBlank}
              onChange={(e) => setLinkBlank(e.target.checked)}
              className="w-4 h-4 accent-[#17365D]"
            />
            <span>Buka di tab baru</span>
          </label>
          {sheetError && <p className="text-xs font-semibold text-red-700">{sheetError}</p>}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={handleSaveLink}
              className="flex-1 min-h-[44px] rounded-xl bg-[#17365D] text-white text-sm font-bold cursor-pointer"
            >
              Simpan tautan
            </button>
            {editor.isActive('link') && (
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().extendMarkRange('link').unsetLink().run();
                  setActiveSheet(null);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-red-50 text-red-700 text-xs font-bold cursor-pointer"
              >
                Hapus
              </button>
            )}
          </div>
        </PickerContainer>
      )}

      {activeSheet === 'table' && editor && (
        <PickerContainer title="Kelola Tabel" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          {!editor.isActive('table') ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Jumlah baris</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={tableRows}
                    onChange={(e) => setTableRows(Math.min(20, Math.max(1, Number(e.target.value) || 3)))}
                    className="w-full rounded-xl border border-slate-200 px-3 min-h-[44px] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Jumlah kolom</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={tableCols}
                    onChange={(e) => setTableCols(Math.min(10, Math.max(1, Number(e.target.value) || 3)))}
                    className="w-full rounded-xl border border-slate-200 px-3 min-h-[44px] text-sm font-mono"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().insertTable({ rows: tableRows, cols: tableCols, withHeaderRow: true }).run();
                  setActiveSheet(null);
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#17365D] text-white text-sm font-bold cursor-pointer"
              >
                Sisipkan tabel {tableRows}×{tableCols}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: '+ Baris di atas', run: () => editor.chain().focus().addRowBefore().run() },
                { label: '+ Baris di bawah', run: () => editor.chain().focus().addRowAfter().run() },
                { label: '+ Kolom di kiri', run: () => editor.chain().focus().addColumnBefore().run() },
                { label: '+ Kolom di kanan', run: () => editor.chain().focus().addColumnAfter().run() },
                { label: 'Hapus baris', run: () => editor.chain().focus().deleteRow().run() },
                { label: 'Hapus kolom', run: () => editor.chain().focus().deleteColumn().run() },
                { label: 'Toggle baris header', run: () => editor.chain().focus().toggleHeaderRow().run() },
                { label: 'Toggle kolom header', run: () => editor.chain().focus().toggleHeaderColumn().run() },
                { label: 'Gabung sel', run: () => editor.chain().focus().mergeCells().run() },
                { label: 'Pisah sel', run: () => editor.chain().focus().splitCell().run() },
              ].map((op) => (
                <button
                  key={op.label}
                  type="button"
                  onClick={() => {
                    op.run();
                    setActiveSheet(null);
                  }}
                  className="min-h-[44px] rounded-xl border border-slate-200 hover:bg-[#EAF1F8] text-xs font-bold text-[#17365D] px-3 cursor-pointer"
                >
                  {op.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().deleteTable().run();
                  setActiveSheet(null);
                }}
                className="col-span-2 min-h-[44px] rounded-xl bg-red-50 text-red-700 hover:bg-red-100 text-xs font-bold cursor-pointer"
              >
                Hapus seluruh tabel
              </button>
            </div>
          )}
        </PickerContainer>
      )}

      {activeSheet === 'image' && (
        <PickerContainer
          title={editingPos !== null ? 'Atur Gambar' : 'Sisipkan Gambar'}
          isTouchMode={isTouchMode}
          onClose={() => setActiveSheet(null)}
        >
          {imgSrc && (
            <div className="rounded-2xl overflow-hidden border border-slate-200 bg-[#EAF1F8]">
              <img src={imgSrc} alt={imgAlt} className="w-full max-h-44 object-contain" />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#17365D] text-white text-xs font-bold cursor-pointer">
              <Upload size={14} />
              <span>{uploading ? 'Mengunggah...' : 'Unggah JPG/PNG/WebP'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={uploading}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setSheetError(null);
                  setUploading(true);
                  try {
                    const fallbackAlt = imgAlt.trim() || file.name.replace(/\.[^.]+$/, '');
                    const asset = await onUploadMedia(file, fallbackAlt, imgCredit.trim() || 'Dokumentasi IX-H');
                    setImgSrc(asset.largeUrl || asset.url);
                    if (!imgAlt.trim()) setImgAlt(asset.altText);
                  } catch (err) {
                    setSheetError(err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
                  } finally {
                    setUploading(false);
                    e.target.value = '';
                  }
                }}
              />
            </label>
          </div>

          {imageAssets.length > 0 && (
            <div>
              <p className="text-xs font-bold text-slate-600 mb-1.5">Atau pilih dari pustaka media:</p>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-36 overflow-y-auto">
                {imageAssets.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setImgSrc(m.largeUrl || m.url);
                      if (!imgAlt.trim()) setImgAlt(m.altText);
                      if (!imgCredit.trim() && m.credit) setImgCredit(m.credit);
                    }}
                    className={`rounded-xl overflow-hidden border-2 cursor-pointer ${
                      imgSrc === m.url || imgSrc === m.largeUrl ? 'border-[#F5A31A]' : 'border-slate-200'
                    }`}
                  >
                    <img src={m.thumbUrl || m.url} alt={m.altText} className="w-full h-16 object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold mb-1">Teks alternatif (Alt text) *</label>
            <input
              type="text"
              value={imgAlt}
              onChange={(e) => setImgAlt(e.target.value)}
              placeholder="Deskripsikan isi foto secara ringkas"
              className="w-full rounded-xl border border-slate-200 px-3.5 min-h-[44px] text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">Keterangan (Caption)</label>
              <input
                type="text"
                value={imgCaption}
                onChange={(e) => setImgCaption(e.target.value)}
                placeholder="Opsional"
                className="w-full rounded-xl border border-slate-200 px-3 min-h-[44px] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Kredit Foto</label>
              <input
                type="text"
                value={imgCredit}
                onChange={(e) => setImgCredit(e.target.value)}
                placeholder="Dokumentasi IX-H"
                className="w-full rounded-xl border border-slate-200 px-3 min-h-[44px] text-sm"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-bold mb-1.5">Posisi gambar</p>
            <div className="grid grid-cols-4 gap-2">
              {([
                { id: 'left', label: 'Kiri' },
                { id: 'center', label: 'Tengah' },
                { id: 'right', label: 'Kanan' },
                { id: 'full', label: 'Penuh' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setImgAlign(opt.id);
                    if (opt.id === 'full') setImgWidth(100);
                    else if (imgWidth === 100) setImgWidth(60);
                  }}
                  className={`min-h-[42px] rounded-xl border text-xs font-bold cursor-pointer ${
                    imgAlign === opt.id
                      ? 'bg-[#17365D] text-[#F5A31A] border-[#17365D]'
                      : 'border-slate-200 hover:bg-[#EAF1F8]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-bold mb-1.5">Ukuran lebar ({imgWidth}%)</p>
            <div className="grid grid-cols-4 gap-2 mb-2">
              {[
                { label: 'Kecil 35%', val: 35 },
                { label: 'Sedang 60%', val: 60 },
                { label: 'Besar 80%', val: 80 },
                { label: 'Penuh 100%', val: 100 },
              ].map((p) => (
                <button
                  key={p.val}
                  type="button"
                  onClick={() => {
                    setImgWidth(p.val);
                    if (p.val === 100) setImgAlign('full');
                    else if (imgAlign === 'full') setImgAlign('center');
                  }}
                  className={`min-h-[40px] rounded-xl border text-xs font-semibold cursor-pointer ${
                    imgWidth === p.val
                      ? 'bg-[#F5A31A] text-[#17365D] border-[#F5A31A]'
                      : 'border-slate-200 hover:bg-[#EAF1F8]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <input
              type="range"
              min={10}
              max={100}
              value={imgWidth}
              onChange={(e) => setImgWidth(Number(e.target.value))}
              className="w-full accent-[#17365D]"
            />
          </div>

          {sheetError && <p className="text-xs font-semibold text-red-700">{sheetError}</p>}
          <button
            type="button"
            onClick={handleSaveImage}
            className="w-full min-h-[44px] rounded-xl bg-[#F5A31A] hover:bg-[#e5940d] text-[#17365D] text-sm font-bold cursor-pointer"
          >
            {editingPos !== null ? 'Simpan perubahan gambar' : 'Sisipkan gambar'}
          </button>
        </PickerContainer>
      )}

      {activeSheet === 'photoGallery' && (
        <PickerContainer title="Galeri 2–4 Foto" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold">Jumlah kolom:</span>
            <div className="flex gap-1.5">
              {([2, 3, 4] as const).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setGalleryColumns(col)}
                  className={`min-w-[44px] min-h-[38px] rounded-xl border text-xs font-bold cursor-pointer ${
                    galleryColumns === col
                      ? 'bg-[#17365D] text-[#F5A31A] border-[#17365D]'
                      : 'border-slate-200'
                  }`}
                >
                  {col}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {galleryImages.map((img, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 p-2.5 flex items-start gap-2.5">
                <img src={img.src} alt={img.alt} className="w-16 h-16 rounded-lg object-cover shrink-0" />
                <div className="flex-1 space-y-1.5 min-w-0">
                  <input
                    type="text"
                    value={img.alt}
                    onChange={(e) => {
                      const next = [...galleryImages];
                      next[idx] = { ...img, alt: e.target.value };
                      setGalleryImages(next);
                    }}
                    placeholder="Alt text foto"
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={img.caption}
                    onChange={(e) => {
                      const next = [...galleryImages];
                      next[idx] = { ...img, caption: e.target.value };
                      setGalleryImages(next);
                    }}
                    placeholder="Keterangan opsional"
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setGalleryImages((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Hapus foto dari galeri"
                  className="min-w-[36px] min-h-[36px] rounded-lg bg-red-50 text-red-700 inline-flex items-center justify-center cursor-pointer"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          {galleryImages.length < 4 && (
            <div className="space-y-2">
              <label className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[#17365D] text-white text-xs font-bold cursor-pointer">
                <Plus size={14} />
                <span>{uploading ? 'Mengunggah...' : 'Unggah foto tambahan'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={uploading}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setUploading(true);
                    try {
                      const asset = await onUploadMedia(file, file.name.replace(/\.[^.]+$/, ''), 'Dokumentasi IX-H');
                      setGalleryImages((prev) => [
                        ...prev.slice(0, 3),
                        { src: asset.largeUrl || asset.url, alt: asset.altText, caption: '' },
                      ]);
                    } catch (err) {
                      setSheetError(err instanceof Error ? err.message : 'Gagal mengunggah foto.');
                    } finally {
                      setUploading(false);
                      e.target.value = '';
                    }
                  }}
                />
              </label>

              {imageAssets.length > 0 && (
                <div className="grid grid-cols-4 gap-2 max-h-28 overflow-y-auto">
                  {imageAssets.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setGalleryImages((prev) =>
                          prev.length >= 4
                            ? prev
                            : [...prev, { src: m.largeUrl || m.url, alt: m.altText, caption: '' }],
                        )
                      }
                      className="rounded-lg overflow-hidden border border-slate-200 hover:border-[#F5A31A] cursor-pointer"
                    >
                      <img src={m.thumbUrl || m.url} alt={m.altText} className="w-full h-14 object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold mb-1">Keterangan galeri (opsional)</label>
            <input
              type="text"
              value={galleryCaption}
              onChange={(e) => setGalleryCaption(e.target.value)}
              placeholder="Rangkaian kegiatan kelas IX-H"
              className="w-full rounded-xl border border-slate-200 px-3 min-h-[44px] text-sm"
            />
          </div>

          {sheetError && <p className="text-xs font-semibold text-red-700">{sheetError}</p>}
          <button
            type="button"
            onClick={handleSaveGallery}
            className="w-full min-h-[44px] rounded-xl bg-[#F5A31A] text-[#17365D] text-sm font-bold cursor-pointer"
          >
            Simpan galeri ({galleryImages.length}/4 foto)
          </button>
        </PickerContainer>
      )}

      {activeSheet === 'youtube' && (
        <PickerContainer title="Sematkan Video YouTube" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <div>
            <label className="block text-xs font-bold mb-1">Tautan atau ID YouTube</label>
            <input
              type="text"
              value={ytUrl}
              onChange={(e) => setYtUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full rounded-xl border border-slate-200 px-3.5 min-h-[44px] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Mulai pada detik ke- (opsional)</label>
            <input
              type="number"
              min={0}
              value={ytStart}
              onChange={(e) => setYtStart(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 min-h-[44px] text-sm font-mono"
            />
          </div>
          <p className="text-xs text-slate-600">
            Video ditampilkan sebagai gambar pratinjau ringan dan baru dimuat dari <code>youtube-nocookie.com</code> saat pembaca menekan tombol putar.
          </p>
          {sheetError && <p className="text-xs font-semibold text-red-700">{sheetError}</p>}
          <button
            type="button"
            onClick={handleSaveYouTube}
            className="w-full min-h-[44px] rounded-xl bg-[#17365D] text-white text-sm font-bold cursor-pointer"
          >
            Sematkan video
          </button>
        </PickerContainer>
      )}

      {activeSheet === 'readAlso' && (
        <PickerContainer title="Sisipkan Blok Baca Juga" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <input
            type="search"
            value={readAlsoSearch}
            onChange={(e) => setReadAlsoSearch(e.target.value)}
            placeholder="Cari judul artikel IX-H..."
            className="w-full rounded-xl border border-slate-200 px-3.5 min-h-[44px] text-sm"
          />
          {selectableArticles.length === 0 ? (
            <p className="text-sm text-slate-600 py-4 text-center">
              Belum ada artikel lain yang dapat ditautkan.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {selectableArticles.map((art) => (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => handleSelectReadAlso(art)}
                  className="w-full text-left rounded-xl border border-slate-200 hover:border-[#245A92] hover:bg-[#EAF1F8]/60 p-3 cursor-pointer"
                >
                  <p className="text-xs font-semibold text-[#245A92]">
                    {art.category} · {art.status}
                  </p>
                  <p className="text-sm font-bold text-[#17365D] leading-snug mt-0.5">{art.title}</p>
                </button>
              ))}
            </div>
          )}
        </PickerContainer>
      )}

      {activeSheet === 'callout' && (
        <PickerContainer title="Kotak Catatan (Callout)" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <div className="grid grid-cols-3 gap-2">
            {ALLOWED_CALLOUT_TONES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setCalloutTone(t)}
                className={`min-h-[44px] rounded-xl border text-xs font-bold cursor-pointer ${
                  calloutTone === t
                    ? 'bg-[#17365D] text-[#F5A31A] border-[#17365D]'
                    : 'border-slate-200 hover:bg-[#EAF1F8]'
                }`}
              >
                {t === 'info' ? 'Info' : t === 'warning' ? 'Peringatan' : 'Penting'}
              </button>
            ))}
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Judul catatan (opsional)</label>
            <input
              type="text"
              value={calloutTitle}
              onChange={(e) => setCalloutTitle(e.target.value)}
              placeholder="Contoh: Jadwal pengumpulan tugas"
              className="w-full rounded-xl border border-slate-200 px-3.5 min-h-[44px] text-sm"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveCallout}
            className="w-full min-h-[44px] rounded-xl bg-[#17365D] text-white text-sm font-bold cursor-pointer"
          >
            {editingPos !== null ? 'Perbarui catatan' : 'Sisipkan kotak catatan'}
          </button>
        </PickerContainer>
      )}

      {activeSheet === 'pullQuote' && (
        <PickerContainer title="Kutipan Besar (Pull Quote)" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <div>
            <label className="block text-xs font-bold mb-1">Teks kutipan *</label>
            <textarea
              rows={3}
              value={pqQuote}
              onChange={(e) => setPqQuote(e.target.value)}
              placeholder="Tulis kalimat sorotan utama dari narasumber..."
              className="w-full rounded-xl border border-slate-200 p-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Narasumber / Sumber (opsional)</label>
            <input
              type="text"
              value={pqAttr}
              onChange={(e) => setPqAttr(e.target.value)}
              placeholder="Contoh: Ketua Kelas IX-H"
              className="w-full rounded-xl border border-slate-200 px-3.5 min-h-[44px] text-sm"
            />
          </div>
          {sheetError && <p className="text-xs font-semibold text-red-700">{sheetError}</p>}
          <button
            type="button"
            onClick={handleSavePullQuote}
            className="w-full min-h-[44px] rounded-xl bg-[#F5A31A] text-[#17365D] text-sm font-bold cursor-pointer"
          >
            Simpan kutipan besar
          </button>
        </PickerContainer>
      )}

      {activeSheet === 'fileAttachment' && (
        <PickerContainer title="Lampirkan Berkas Dokumen" isTouchMode={isTouchMode} onClose={() => setActiveSheet(null)}>
          <p className="text-xs text-slate-600">
            Mendukung PDF, DOC/DOCX, XLS/XLSX, dan PPT/PPTX (maksimal 10 MB).
          </p>
          <label className="inline-flex items-center justify-center gap-2 w-full min-h-[46px] rounded-xl bg-[#17365D] text-white text-xs font-bold cursor-pointer">
            <FileUp size={15} />
            <span>{uploading ? 'Mengunggah dokumen...' : 'Unggah Dokumen Baru'}</span>
            <input
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
              className="sr-only"
              disabled={uploading}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setSheetError(null);
                setUploading(true);
                try {
                  const asset = await onUploadFile(file);
                  handleInsertFileAsset(asset);
                } catch (err) {
                  setSheetError(err instanceof Error ? err.message : 'Gagal mengunggah berkas.');
                } finally {
                  setUploading(false);
                  e.target.value = '';
                }
              }}
            />
          </label>
          {sheetError && <p className="text-xs font-semibold text-red-700">{sheetError}</p>}
          {fileAssets.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <p className="text-xs font-bold text-slate-600">Atau pilih dokumen yang sudah diunggah:</p>
              {fileAssets.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => handleInsertFileAsset(f)}
                  className="w-full text-left rounded-xl border border-slate-200 hover:border-[#245A92] px-3.5 py-2.5 cursor-pointer"
                >
                  <p className="text-xs font-bold text-[#17365D] truncate">{f.filename}</p>
                  <p className="text-xs text-slate-500">{formatFileSize(f.sizeBytes)}</p>
                </button>
              ))}
            </div>
          )}
        </PickerContainer>
      )}
    </div>
  );
}
