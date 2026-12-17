import {
  ALLOWED_IMAGE_ALIGNS,
  ALLOWED_TEXT_ALIGNS,
  extractDocToc,
  extractYouTubeId,
  formatFileSize,
  formatIndonesianDateTimeWib,
  formatIndonesianShortDateTimeWib,
  getArticleTipTapDoc,
  getPrevNextArticles,
  isValidArticleLinkHref,
  isValidHexColor,
  isValidInternalFileUrl,
  isValidInternalImageUrl,
  normalizeFontFamily,
  normalizeFontSize,
  normalizeLineHeight,
  selectRelatedArticles,
} from './articleDoc';
import {
  escapeXml,
  formatIndonesianDate,
  getGalleryMediaType,
  getGalleryThumbnailUrl,
  isArticlePubliclyVisible,
  normalizePublicPath,
  VIDEO_CATEGORY_LABELS,
} from './cmsLogic';
import type {
  ArticleRecord,
  ClassOfficerRecord,
  EventRecord,
  GalleryItemRecord,
  GuestbookMessage,
  PublicArticleSummary,
  SiteSettings,
  StudentRecord,
  TipTapDoc,
  TipTapMark,
  TipTapNode,
} from './types';

function renderInlineStyle(styleObj: Record<string, string | undefined>): string {
  const entries = Object.entries(styleObj).filter(([, v]) => Boolean(v));
  if (entries.length === 0) return '';
  const css = entries.map(([k, v]) => `${k}: ${v}`).join('; ');
  return ` style="${escapeXml(css)}"`;
}

function getBlockTextStyleAttr(attrs?: Record<string, unknown>): string {
  if (!attrs) return '';
  const align =
    typeof attrs.textAlign === 'string' &&
    (ALLOWED_TEXT_ALIGNS as readonly string[]).includes(attrs.textAlign)
      ? attrs.textAlign
      : undefined;
  const lh = normalizeLineHeight(attrs.lineHeight) ?? undefined;
  return renderInlineStyle({
    'text-align': align,
    'line-height': lh,
  });
}

function getInlineTextStyleAttr(attrs?: Record<string, unknown>): string {
  if (!attrs) return '';
  const color = isValidHexColor(attrs.color) ? attrs.color : undefined;
  const bg = isValidHexColor(attrs.backgroundColor) ? attrs.backgroundColor : undefined;
  const ff = normalizeFontFamily(attrs.fontFamily) ?? undefined;
  const fs = normalizeFontSize(attrs.fontSize) ?? undefined;
  const lh = normalizeLineHeight(attrs.lineHeight) ?? undefined;
  return renderInlineStyle({
    color,
    'background-color': bg,
    padding: bg ? '0.05em 0.2em' : undefined,
    'border-radius': bg ? '3px' : undefined,
    'font-family': ff,
    'font-size': fs,
    'line-height': lh,
  });
}

function renderTextWithMarksHtml(text: string, marks?: TipTapMark[]): string {
  let out = escapeXml(text);
  if (!Array.isArray(marks) || marks.length === 0) return out;

  for (const mark of marks) {
    switch (mark.type) {
      case 'bold':
        out = `<strong>${out}</strong>`;
        break;
      case 'italic':
        out = `<em>${out}</em>`;
        break;
      case 'underline':
        out = `<u>${out}</u>`;
        break;
      case 'strike':
        out = `<s>${out}</s>`;
        break;
      case 'code':
        out = `<code>${out}</code>`;
        break;
      case 'subscript':
        out = `<sub>${out}</sub>`;
        break;
      case 'superscript':
        out = `<sup>${out}</sup>`;
        break;
      case 'highlight': {
        const bg = isValidHexColor(mark.attrs?.color) ? mark.attrs.color : '#FEF08A';
        out = `<mark style="background-color: ${escapeXml(bg)}">${out}</mark>`;
        break;
      }
      case 'textStyle': {
        const styleAttr = getInlineTextStyleAttr(mark.attrs);
        if (styleAttr) {
          out = `<span${styleAttr}>${out}</span>`;
        }
        break;
      }
      case 'link': {
        const rawHref = typeof mark.attrs?.href === 'string' ? mark.attrs.href.trim() : '';
        if (!isValidArticleLinkHref(rawHref)) break;
        const title =
          typeof mark.attrs?.title === 'string' && mark.attrs.title
            ? ` title="${escapeXml(mark.attrs.title)}"`
            : '';
        const isInternalPath = rawHref.startsWith('/') && !rawHref.startsWith('//');
        const isHash = rawHref.startsWith('#');
        const openBlank = mark.attrs?.target === '_blank' && !isHash;
        const targetAttr = openBlank ? ' target="_blank"' : '';
        const relAttr =
          openBlank || (!isInternalPath && !isHash) ? ' rel="noopener noreferrer"' : '';
        out = `<a href="${escapeXml(rawHref)}"${title}${targetAttr}${relAttr}>${out}</a>`;
        break;
      }
      default:
        break;
    }
  }

  return out;
}

function extractNodePlainText(node: TipTapNode): string {
  if (typeof node.text === 'string') return node.text;
  if (node.type === 'hardBreak') return '\n';
  if (!Array.isArray(node.content)) return '';
  return node.content.map(extractNodePlainText).join('');
}

export function renderTipTapDocToHtml(
  doc: TipTapDoc | undefined | null,
  options: { allowDemo?: boolean } = {},
): string {
  if (!doc || !Array.isArray(doc.content)) return '';
  const allowDemo = options.allowDemo ?? false;
  const toc = extractDocToc(doc);
  let headingCursor = 0;

  const renderNodes = (nodes: TipTapNode[] | undefined): string => {
    if (!Array.isArray(nodes) || nodes.length === 0) return '';
    return nodes.map(renderNode).join('');
  };

  const renderNode = (node: TipTapNode): string => {
    const attrs = node.attrs ?? {};
    switch (node.type) {
      case 'text':
        return renderTextWithMarksHtml(node.text ?? '', node.marks);

      case 'hardBreak':
        return '<br />';

      case 'paragraph': {
        const inner = renderNodes(node.content) || '<br />';
        const styleAttr = getBlockTextStyleAttr(attrs);
        return `<p${styleAttr}>${inner}</p>`;
      }

      case 'heading': {
        const plain = extractNodePlainText(node).replace(/\s+/g, ' ').trim();
        const tocEntry = plain ? toc[headingCursor++] : undefined;
        const idAttr = tocEntry?.id ? ` id="${escapeXml(tocEntry.id)}"` : '';
        const rawLevel = Number(attrs.level ?? 2);
        const tag = rawLevel <= 2 ? 'h2' : rawLevel === 3 ? 'h3' : 'h4';
        const styleAttr = getBlockTextStyleAttr(attrs);
        return `<${tag}${idAttr}${styleAttr}>${renderNodes(node.content)}</${tag}>`;
      }

      case 'bulletList':
        return `<ul>${renderNodes(node.content)}</ul>`;

      case 'orderedList': {
        const start =
          typeof attrs.start === 'number' && Number.isInteger(attrs.start) && attrs.start >= 1
            ? attrs.start
            : 1;
        return `<ol start="${start}">${renderNodes(node.content)}</ol>`;
      }

      case 'listItem':
        return `<li>${renderNodes(node.content)}</li>`;

      case 'taskList':
        return `<ul data-type="taskList">${renderNodes(node.content)}</ul>`;

      case 'taskItem': {
        const checked = Boolean(attrs.checked);
        return `<li data-checked="${checked ? 'true' : 'false'}">${checked ? '[x] ' : '[ ] '}${renderNodes(node.content)}</li>`;
      }

      case 'blockquote': {
        const attribution = typeof attrs.attribution === 'string' ? attrs.attribution.trim() : '';
        const footer = attribution
          ? `<footer>— ${escapeXml(attribution)}</footer>`
          : '';
        return `<blockquote>${renderNodes(node.content)}${footer}</blockquote>`;
      }

      case 'codeBlock': {
        const language = typeof attrs.language === 'string' ? attrs.language : 'plaintext';
        const code = escapeXml(extractNodePlainText(node));
        return `<pre data-language="${escapeXml(language)}"><code>${code}</code></pre>`;
      }

      case 'horizontalRule':
        return '<hr />';

      case 'table':
        return `<table><tbody>${renderNodes(node.content)}</tbody></table>`;

      case 'tableRow':
        return `<tr>${renderNodes(node.content)}</tr>`;

      case 'tableHeader':
      case 'tableCell': {
        const tag = node.type === 'tableHeader' ? 'th' : 'td';
        const colSpan =
          typeof attrs.colspan === 'number' && attrs.colspan > 1 ? ` colspan="${attrs.colspan}"` : '';
        const rowSpan =
          typeof attrs.rowspan === 'number' && attrs.rowspan > 1 ? ` rowspan="${attrs.rowspan}"` : '';
        const bg = isValidHexColor(attrs.backgroundColor)
          ? renderInlineStyle({ 'background-color': attrs.backgroundColor })
          : '';
        return `<${tag}${colSpan}${rowSpan}${bg}>${renderNodes(node.content)}</${tag}>`;
      }

      case 'image': {
        const src = typeof attrs.src === 'string' ? attrs.src.trim() : '';
        if (!isValidInternalImageUrl(src, { allowDemo, allowAssets: true })) return '';
        const alt = typeof attrs.alt === 'string' ? attrs.alt : '';
        const caption = typeof attrs.caption === 'string' ? attrs.caption.trim() : '';
        const credit = typeof attrs.credit === 'string' ? attrs.credit.trim() : '';
        const align = (ALLOWED_IMAGE_ALIGNS as readonly string[]).includes(String(attrs.align))
          ? String(attrs.align)
          : 'full';
        const captionParts = [caption, credit ? `Foto: ${credit}` : ''].filter(Boolean).join(' — ');
        const figCap = captionParts ? `<figcaption>${escapeXml(captionParts)}</figcaption>` : '';
        return `<figure data-align="${escapeXml(align)}"><img src="${escapeXml(src)}" alt="${escapeXml(alt)}" />${figCap}</figure>`;
      }

      case 'youtube': {
        const vid = extractYouTubeId(attrs.videoId ?? attrs.src);
        if (!vid) return '';
        const url = `https://www.youtube.com/watch?v=${vid}`;
        return `<p><a href="${escapeXml(url)}" rel="noopener noreferrer">Tonton Video YouTube (${escapeXml(vid)})</a></p>`;
      }

      case 'readAlso': {
        const slug = typeof attrs.slug === 'string' ? attrs.slug.trim() : '';
        const title = typeof attrs.title === 'string' ? attrs.title.trim() : '';
        const category = typeof attrs.category === 'string' ? attrs.category.trim() : '';
        if (!slug || !/^[a-z0-9-]+$/.test(slug) || !title) return '';
        return `<aside aria-label="Baca juga"><p>Baca juga${category ? ` · ${escapeXml(category)}` : ''}: <a href="/berita/${escapeXml(slug)}">${escapeXml(title)}</a></p></aside>`;
      }

      case 'callout': {
        const tone = typeof attrs.tone === 'string' ? attrs.tone : 'info';
        const title = typeof attrs.title === 'string' ? attrs.title.trim() : '';
        const heading = title
          ? `<p><strong>${escapeXml(title)}</strong></p>`
          : '';
        return `<aside data-tone="${escapeXml(tone)}">${heading}${renderNodes(node.content)}</aside>`;
      }

      case 'pullQuote': {
        const quote = typeof attrs.quote === 'string' ? attrs.quote.trim() : '';
        const attribution = typeof attrs.attribution === 'string' ? attrs.attribution.trim() : '';
        if (!quote) return '';
        const figCap = attribution ? `<figcaption>— ${escapeXml(attribution)}</figcaption>` : '';
        return `<figure><blockquote>“${escapeXml(quote)}”</blockquote>${figCap}</figure>`;
      }

      case 'fileAttachment': {
        const url = typeof attrs.url === 'string' ? attrs.url.trim() : '';
        const filename = typeof attrs.filename === 'string' ? attrs.filename.trim() : '';
        const sizeBytes = typeof attrs.sizeBytes === 'number' ? attrs.sizeBytes : undefined;
        if (!isValidInternalFileUrl(url) || !filename) return '';
        return `<p><a href="${escapeXml(url)}" download="${escapeXml(filename)}">${escapeXml(filename)} (${escapeXml(formatFileSize(sizeBytes))})</a></p>`;
      }

      case 'photoGallery': {
        const rawImages = Array.isArray(attrs.images)
          ? (attrs.images as Array<{ src?: string; alt?: string; caption?: string }>)
          : [];
        const validImages = rawImages.filter((img) =>
          isValidInternalImageUrl(img?.src, { allowDemo, allowAssets: true }),
        );
        if (validImages.length === 0) return '';
        const caption = typeof attrs.caption === 'string' ? attrs.caption.trim() : '';
        const imgsHtml = validImages
          .map((img) => {
            const cap = img.caption ? `<p>${escapeXml(img.caption)}</p>` : '';
            return `<div><img src="${escapeXml(img.src ?? '')}" alt="${escapeXml(img.alt ?? '')}" />${cap}</div>`;
          })
          .join('');
        const figCap = caption ? `<figcaption>${escapeXml(caption)}</figcaption>` : '';
        return `<figure>${imgsHtml}${figCap}</figure>`;
      }

      default:
        return '';
    }
  };

  return renderNodes(doc.content);
}

export interface FullPublicRenderPayload {
  settings: SiteSettings;
  articles: Array<ArticleRecord | PublicArticleSummary>;
  events: EventRecord[];
  students: StudentRecord[];
  structure: ClassOfficerRecord[];
  gallery: GalleryItemRecord[];
  guestbook: GuestbookMessage[];
}

function renderSiteChrome(settings: SiteSettings, mainHtml: string): string {
  const navLinks = [
    { href: '/', label: 'Beranda' },
    { href: '/tentang-kami', label: 'Tentang Kami' },
    { href: '/anggota', label: 'Anggota' },
    { href: '/struktur', label: 'Struktur' },
    { href: '/galeri', label: 'Galeri' },
    { href: '/berita', label: 'Berita' },
    { href: '/agenda', label: 'Agenda' },
    { href: '/buku-tamu', label: 'Buku Tamu' },
  ]
    .map((item) => `<a href="${item.href}">${escapeXml(item.label)}</a>`)
    .join(' · ');

  const mapsAnchor = settings.mapsUrl
    ? ` · <a href="${escapeXml(settings.mapsUrl)}" target="_blank" rel="noopener noreferrer">Buka di Google Maps</a>`
    : '';

  return [
    '<div class="ixh-ssr-fallback" style="max-width:860px;margin:0 auto;padding:24px;font-family:system-ui,sans-serif;color:#1e293b">',
    `<header><p><strong>${escapeXml(settings.className)} ${escapeXml(settings.schoolName)}</strong> — ${escapeXml(settings.tagline)}</p><nav aria-label="Navigasi utama">${navLinks}</nav></header>`,
    `<main>${mainHtml}</main>`,
    `<footer><p>${escapeXml(settings.className)} ${escapeXml(settings.schoolName)} (${escapeXml(settings.schoolShortName)}) · ${escapeXml(settings.schoolAddress)}${mapsAnchor}</p></footer>`,
    '</div>',
  ].join('\n');
}

export function renderRouteBodyHtml(
  rawPathname: string,
  payload: FullPublicRenderPayload,
  options: { allowDemo?: boolean } = {},
): string {
  const pathname = normalizePublicPath(rawPathname);
  const { settings, articles, events, students, structure, gallery, guestbook } = payload;
  const allowDemo = options.allowDemo ?? false;
  const now = new Date();
  const visibleArticles = articles.filter((a) => isArticlePubliclyVisible(a, now));

  if (pathname === '/admin') {
    return '<main><h1>Panel Admin CMS IX-H</h1><p>Memuat panel administrasi kelas IX-H...</p></main>';
  }

  if (pathname.startsWith('/berita/')) {
    const slug = pathname.slice('/berita/'.length);
    const article =
      slug && !slug.includes('/') ? visibleArticles.find((a) => a.slug === slug) : undefined;
    if (!article) {
      return renderSiteChrome(
        settings,
        '<section><h1>404: Berita Tidak Tersedia</h1><p>Artikel yang Anda cari belum dipublikasikan atau tautannya berubah.</p><p><a href="/berita">Kembali ke Arsip Berita</a></p></section>',
      );
    }

    const authorDisplay = (article.authorName || article.author || 'Tim Redaksi IX-H').trim();
    const editorDisplay = (article.editorName || '').trim();
    const photographerDisplay = (article.photographer || '').trim();
    const readingMinutes = article.readingMinutes ?? 1;
    const doc = getArticleTipTapDoc(article);
    const bodyHtml = renderTipTapDocToHtml(doc, { allowDemo });
    const tags = (article.tags ?? []).map((t) => t.trim()).filter(Boolean);
    const related = selectRelatedArticles(article, visibleArticles, 3);
    const { prev, next } = getPrevNextArticles(article, visibleArticles);

    const featuredFigure = article.featuredImage
      ? `<figure><img src="${escapeXml(article.featuredImage)}" alt="${escapeXml(article.featuredImageAlt || article.title)}" />${
          article.featuredImageCaption || article.featuredImageCredit
            ? `<figcaption>${escapeXml(
                [
                  article.featuredImageCaption || '',
                  article.featuredImageCredit ? `Foto: ${article.featuredImageCredit}` : '',
                ]
                  .filter(Boolean)
                  .join(' — '),
              )}</figcaption>`
            : ''
        }</figure>`
      : '';

    const tagsHtml =
      tags.length > 0
        ? `<p>Topik: ${tags
            .map(
              (tag) =>
                `<a href="/berita?tag=${encodeURIComponent(tag)}">#${escapeXml(tag)}</a>`,
            )
            .join(', ')}</p>`
        : '';

    const navHtml =
      prev || next
        ? `<nav aria-label="Navigasi antarartikel">${
            prev
              ? `<p>Artikel sebelumnya: <a href="/berita/${escapeXml(prev.slug)}">${escapeXml(prev.title)}</a></p>`
              : ''
          }${
            next
              ? `<p>Artikel berikutnya: <a href="/berita/${escapeXml(next.slug)}">${escapeXml(next.title)}</a></p>`
              : ''
          }</nav>`
        : '';

    const relatedHtml =
      related.length > 0
        ? `<section><h2>Artikel Terkait</h2><ul>${related
            .map(
              (item) =>
                `<li><a href="/berita/${escapeXml(item.slug)}">${escapeXml(item.title)}</a> (${escapeXml(item.category)})</li>`,
            )
            .join('')}</ul></section>`
        : '';

    const articleHtml = [
      '<article>',
      `<p><a href="/">Beranda</a> › <a href="/berita">Berita</a> › <span>${escapeXml(article.category)}</span></p>`,
      `<h1>${escapeXml(article.title)}</h1>`,
      article.excerpt.trim() ? `<p>${escapeXml(article.excerpt)}</p>` : '',
      `<p>Penulis: <strong>${escapeXml(authorDisplay)}</strong>${
        editorDisplay ? ` · Editor: <strong>${escapeXml(editorDisplay)}</strong>` : ''
      }${photographerDisplay ? ` · Foto: <strong>${escapeXml(photographerDisplay)}</strong>` : ''}</p>`,
      `<p><time datetime="${escapeXml(article.publishedAt)}">${escapeXml(
        formatIndonesianDateTimeWib(article.publishedAt),
      )}</time> · ${readingMinutes} menit baca</p>`,
      featuredFigure,
      `<div class="ixh-prose">${bodyHtml}</div>`,
      tagsHtml,
      navHtml,
      '</article>',
      relatedHtml,
    ].join('\n');

    return renderSiteChrome(settings, articleHtml);
  }

  if (pathname === '/berita') {
    const listHtml =
      visibleArticles.length === 0
        ? '<p>Belum ada berita atau pengumuman yang diterbitkan.</p>'
        : visibleArticles
            .map(
              (art) =>
                `<article><h2><a href="/berita/${escapeXml(art.slug)}">${escapeXml(art.title)}</a></h2><p>${escapeXml(
                  formatIndonesianShortDateTimeWib(art.publishedAt),
                )} · ${escapeXml(art.category)} · ${escapeXml(art.authorName || art.author)}</p><p>${escapeXml(
                  art.excerpt,
                )}</p></article>`,
            )
            .join('\n');
    return renderSiteChrome(
      settings,
      `<section><h1>Berita &amp; Pengumuman ${escapeXml(settings.className)}</h1>${listHtml}</section>`,
    );
  }

  if (pathname === '/') {
    const latestHtml =
      visibleArticles.length > 0
        ? `<section><h2>Berita &amp; Pengumuman Terbaru</h2>${visibleArticles
            .slice(0, 3)
            .map(
              (art) =>
                `<article><h3><a href="/berita/${escapeXml(art.slug)}">${escapeXml(art.title)}</a></h3><p>${escapeXml(
                  art.excerpt,
                )}</p></article>`,
            )
            .join('')}</section>`
        : '';
    const eventsHtml =
      events.length > 0
        ? `<section><h2>Agenda Kelas</h2><ul>${events
            .slice(0, 3)
            .map(
              (ev) =>
                `<li><strong>${escapeXml(ev.title)}</strong> — ${escapeXml(
                  formatIndonesianDate(ev.startDate),
                )} di ${escapeXml(ev.venue)}</li>`,
            )
            .join('')}</ul></section>`
        : '';

    return renderSiteChrome(
      settings,
      [
        `<section><h1>${escapeXml(settings.heroTitleLine1)} ${escapeXml(settings.heroTitleLine2)}</h1><p>${escapeXml(settings.heroIntro)}</p></section>`,
        `<section><h2>Tentang Kelas ${escapeXml(settings.className)}</h2><p>${escapeXml(settings.aboutIntro)}</p><p><strong>Visi:</strong> ${escapeXml(settings.vision)}</p></section>`,
        latestHtml,
        eventsHtml,
      ].join('\n'),
    );
  }

  if (pathname === '/tentang-kami') {
    const missions = settings.mission
      .map((m) => `<li>${escapeXml(m)}</li>`)
      .join('');
    return renderSiteChrome(
      settings,
      `<section><h1>Tentang Kelas ${escapeXml(settings.className)}</h1><p>${escapeXml(
        settings.aboutIntro,
      )}</p><h2>Visi Kelas</h2><p>${escapeXml(settings.vision)}</p><h2>Misi Kelas</h2><ol>${missions}</ol></section>`,
    );
  }

  if (pathname === '/anggota') {
    const items = students
      .filter((s) => s.published && s.name.trim())
      .map(
        (s) =>
          `<li><strong>#${String(s.number).padStart(2, '0')} ${escapeXml(s.name)}</strong>${
            s.roleLabel ? ` — ${escapeXml(s.roleLabel)}` : ''
          }${s.bio ? `<p>${escapeXml(s.bio)}</p>` : ''}</li>`,
      )
      .join('');
    return renderSiteChrome(
      settings,
      `<section><h1>Anggota Kelas ${escapeXml(settings.className)}</h1><ul>${items}</ul></section>`,
    );
  }

  if (pathname === '/struktur') {
    const items = structure
      .filter((o) => o.published && o.name.trim())
      .map(
        (o) =>
          `<li><strong>${escapeXml(o.name)}</strong> — ${escapeXml(o.role)}${
            o.note ? `<p>${escapeXml(o.note)}</p>` : ''
          }</li>`,
      )
      .join('');
    return renderSiteChrome(
      settings,
      `<section><h1>Struktur Kelas ${escapeXml(settings.className)}</h1><p>Wali Kelas: ${escapeXml(
        settings.homeroomTeacher,
      )}</p><ul>${items}</ul></section>`,
    );
  }

  if (pathname === '/galeri') {
    const items = gallery
      .filter((g) => g.published)
      .map((g) => {
        const isVideo = getGalleryMediaType(g) === 'video';
        const thumb = getGalleryThumbnailUrl(g);
        const badge = isVideo
          ? ` [Video${g.videoCategory ? ` · ${VIDEO_CATEGORY_LABELS[g.videoCategory]}` : ''}]`
          : '';
        const imgTag = thumb
          ? `<img src="${escapeXml(thumb)}" alt="${escapeXml(g.imageAlt || g.title)}" />`
          : `<p>${escapeXml(g.title || 'Video Kelas IX-H')}</p>`;
        return `<figure>${imgTag}<figcaption>${escapeXml((g.title || g.caption) + badge)}</figcaption></figure>`;
      })
      .join('');
    return renderSiteChrome(
      settings,
      `<section><h1>Galeri &amp; Dokumentasi Kelas ${escapeXml(settings.className)}</h1>${items || '<p>Belum ada foto atau video galeri.</p>'}</section>`,
    );
  }

  if (pathname === '/agenda') {
    const items = events
      .filter((e) => e.publishStatus === 'published')
      .map(
        (e) =>
          `<article><h2>${escapeXml(e.title)}</h2><p>${escapeXml(
            formatIndonesianDate(e.startDate),
          )} · ${escapeXml(e.venue)}</p><p>${escapeXml(e.description)}</p></article>`,
      )
      .join('');
    return renderSiteChrome(
      settings,
      `<section><h1>Agenda &amp; Acara ${escapeXml(settings.className)}</h1>${items || '<p>Belum ada agenda terjadwal.</p>'}</section>`,
    );
  }

  if (pathname === '/buku-tamu') {
    const items = guestbook
      .filter((m) => m.status === 'approved')
      .map(
        (m) =>
          `<article><p>“${escapeXml(m.message)}”</p><p><strong>${escapeXml(
            m.senderName,
          )}</strong> (${escapeXml(m.senderRole || 'Pengunjung')})</p></article>`,
      )
      .join('');
    return renderSiteChrome(
      settings,
      `<section><h1>Buku Tamu ${escapeXml(settings.className)}</h1>${items || '<p>Belum ada pesan buku tamu.</p>'}</section>`,
    );
  }

  return renderSiteChrome(
    settings,
    '<section><h1>404: Halaman Tidak Ditemukan</h1><p>Tautan yang Anda tuju tidak ditemukan pada situs resmi kelas IX-H SMPN 1 Bojongsari.</p><p><a href="/">Kembali ke Beranda</a></p></section>',
  );
}
