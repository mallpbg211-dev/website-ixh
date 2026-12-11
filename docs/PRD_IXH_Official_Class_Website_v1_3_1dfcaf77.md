# IX-H Official Class Website

## Product Requirements Document (PRD) --- v1.3

**Status:** Baseline specification (v1.3: reference-driven redesign)\
**Product:** IX-H Official Class Website\
**Tagline:** Together We Learn, Together We Grow.\
**Class:** IX-H --- 32 students\
**Primary language:** Bahasa Indonesia\
**Deployment target:** Linux VPS with Nginx\
**Document purpose:** Product, design, architecture, CMS, SEO, security,
and implementation requirements.


**Changes from v1.2 to v1.3**

-   Added the supplied design reference as the visual source of truth (Section 2.1) and the IX-H logo as the official identity (2.2, 2.5).
-   Replaced the v1.2 anti-card rules with a reference-driven component language (2.4, 2.7). Fake content, emoji icons, and copied assets remain prohibited.
-   Redesigned global shell, homepage (15 ordered sections mapped from the reference), and inner-page compositions (4.1, 4.2, 4.9).
-   Typography roles adjusted for the reference's bold sans look; palette extended with an amber accent.
-   Photographic hero slider replaces the Three.js hero. Three.js is **deferred** and not part of the initial release.
-   Owner decisions recorded (Section 13.1): Palette A, school photos only for now, logo adapted and made transparent, draft class copy provided (Appendix A), guestbook approach selected (4.8).
-   Photography policy, phases, and acceptance criteria updated (2.6, Sections 7 to 13).

------------------------------------------------------------------------

## 1. Product Overview

IX-H Official Class Website is a public-facing class website that
documents the identity, members, activities, announcements, and memories
of class IX-H. It must feel like a carefully art-directed website for an
educational institution: modern, professional, human, and distinctive,
following the layout language of the supplied design reference (Section 2).

The website is static-first. Public pages are generated as static HTML
and deployed to a Linux VPS behind Nginx. Content is maintained through
a private, single-administrator editorial CMS backed by Git. The public
website must be crawlable and indexable by search engines.

The admin panel is private and must never be treated as a public page.
Search engine directives such as `robots.txt` are not access control.

### 1.1 Product goals

1.  Present IX-H with a credible, polished, memorable digital identity.
2.  Publish authentic class news, event reports, announcements, and
    agendas.
3.  Make public articles discoverable through Google Search when Google
    determines they meet its requirements.
4.  Provide a useful directory for all 32 students, class structure,
    gallery, and guestbook.
5.  Allow one authorized administrator to manage content without editing
    source code manually.
6.  Keep the site fast, responsive, accessible, secure, and
    maintainable.

### 1.2 Non-goals

-   Do not build a social network, chat system, or student login system.
-   Do not introduce an application database without a documented need.
-   Do not promise guaranteed Google indexing, ranking, or Google News
    inclusion.
-   Do not generate fabricated class news or synthetic student
    information.
-   Do not expose private admin routes or credentials.
-   Do not load Three.js on every page.

------------------------------------------------------------------------

## 2. Product Identity and Visual Direction

### 2.1 Design direction and visual source of truth

**Reference-Driven Modern Education Website.**

The file `Design_sites___Desain_ux__Unique_website_design__Landing_page_design.jpeg` (an education-website template, referred to as **"the Reference"**) is the **visual source of truth** for page structure, section order, component shapes, spacing rhythm, and overall mood. The IX-H website must be recognizably from the same layout family: utility top bar, clean white header with a pill CTA, full-bleed photographic hero with feature cards overlapping its bottom edge, photo-collage About section, photographic statistics band, rounded card sections, gallery mosaic, CTA banner, dark testimonial band, and a dark multi-column footer.

**Target fidelity:** layout, proportions, and component language should match the Reference closely, so that a side-by-side comparison at 1440 px, 768 px, and 390 px reads as "the same design family". Fidelity does **not** extend to branding or assets:

-   Colors are adapted to the IX-H logo (see 2.2); the Reference's teal becomes IX-H navy.
-   Do **not** copy the Reference's text, photographs, icon artwork, "eduka" logo, or the watermark "www.DownloadNewThemes.com". Reproduce the design language, not the assets.
-   All content is IX-H content (see the section-by-section mapping in 4.2).

**Precedence:** where this section conflicts with any other statement in this document, including the former anti-card rules of v1.2, this section wins.

### 2.2 Brand and palette

Logo source: the supplied IX-H logo (open book, four-point compass star, four spires, "IX-H" wordmark, navy and blue on white).

| Token | Value | Role |
|---|---|---|
| `navy-900` | `#17365D` | Dominant dark: top bar, statistics overlay, testimonial band, footer, headings on light backgrounds |
| `blue-600` | `#3978B9` | Secondary: icon circles, links, hover, focus ring, secondary buttons |
| `amber-500` | `#F5A31A` | Accent (the Reference's orange): primary CTA buttons, highlighted heading words, eyebrow labels, badges, top-bar social block, ring around the circular collage photo |
| `blue-50` | `#EAF1F8` | Alternating section backgrounds, quote box |
| `white` | `#FFFFFF` | Base surface |
| `slate-700` | `#334155` | Body text |
| `cream-50` | `#FBF7EF` | Optional, sparing warm background |

-   Text on amber must be navy (`#17365D`, contrast about 5.9:1), not white.
-   Photo overlay for hero and stats band: `linear-gradient(90deg, rgba(23,54,93,.92) 0%, rgba(23,54,93,.65) 55%, rgba(23,54,93,.25) 100%)`.
-   Alternate section backgrounds white / `blue-50` to create the same vertical rhythm as the Reference.
-   Palette A (navy + amber) is confirmed by the owner.

### 2.3 Typography

Required four-family system, with roles adjusted to match the Reference's bold sans-serif look:

-   **Plus Jakarta Sans** (400 to 800) — the dominant family. Hero H1 (800), all section headings (700/800), navigation, buttons (700, small uppercase with letter-spacing, as in "ABOUT MORE"), card titles, statistic numbers, eyebrow labels, body text.
-   **EB Garamond** — quote box text, class motto, pull-quotes. Sparingly.
-   **Newsreader** — article detail headline and long-form article body, and the featured headline on the news archive. Not used in generic cards.
-   **IBM Plex Mono** — dates, category codes, archive identifiers, other metadata. Small and sparing.

Heading pattern (Reference signature): a small **eyebrow label** (amber, uppercase, tracking, preceded by a small icon) above a bold heading in which one or two key words are highlighted in amber.

Centralized typography tokens are required (family, weight, size, line-height, letter-spacing, responsive scale). Suggested scale: H1 `clamp(2.5rem, 5vw, 4rem)` / 1.1; H2 `clamp(2rem, 3.5vw, 2.75rem)` / 1.15; H3 1.25 to 1.5rem; body 1rem / 1.7. Use `next/font`, load only the needed weights, and provide fallback stacks.

### 2.4 Shape and component language

Tokens that reproduce the Reference's look:

-   **Container:** max width 1280 px, horizontal padding 24 px (mobile) to 48 px (desktop).
-   **Section spacing:** 96 to 120 px vertical on desktop, 64 px on mobile.
-   **Buttons:** fully rounded pills (`radius 999px`), height 48 to 52 px, uppercase label with a trailing arrow icon. Variants: *primary* (amber fill, navy text), *light* (white fill, navy text), *ghost/outline*. Hover: slight lift and arrow nudge.
-   **Cards:** radius 24 to 32 px, white surface, soft shadow `0 12px 40px rgba(23,54,93,.12)`. Hover: lift 4 to 6 px and slightly stronger shadow.
-   **Feature cards (hero overlap):** radius 28 px with an asymmetric corner (one corner noticeably larger or notched, as in the Reference), circular icon badge, large faded numeral (`01` to `04`, Plus Jakarta Sans 800, about 64 px, navy at 10 to 12% opacity) in the top-right corner.
-   **Icon circles:** 56 to 64 px, navy or amber fill, white or navy Lucide icon.
-   **Image shapes:** large radii (32 to 48 px); collage mixes a tall rounded rectangle, a circle with a 6 px amber ring, and a rounded rectangle; badge overlapping the collage.
-   **Category tags:** small pills on the top-right of card photos.
-   **Statistics icons:** amber leaf/shield-shaped blob behind a white Lucide icon.
-   **Decorative geometry:** very restrained CSS shapes only (faint dot grids, thin rings, small circles) behind sections, as in the Reference.

### 2.5 Icons and graphic assets

-   Lucide (consistent stroke width) for all interface icons. No emoji as icons.
-   Use the supplied IX-H logo as the official mark. The supplied file is a JPEG with a white background: produce an optimized transparent PNG/SVG variant and a one-color white variant for dark backgrounds (footer, top bar), and derive the favicon/app icon from the compass star. Owner decision: the logo is color-adjusted to match the website palette (navy `#17365D` and blue `#3978B9`) and delivered as a transparent PNG/SVG plus a white variant, as part of Phase 1. Do not redraw or alter the logo's design (shapes, composition); if a vector trace is made, it must be a faithful trace approved by the owner.
-   Social icons: only for accounts that actually exist in site settings; hide the rest.

### 2.6 Photography policy

The Reference is photo-driven; IX-H must be too, but only with real, approved photographs.

-   Owner status: for now only **school photographs** are available, to be supplied later. School photos may be used for the hero, inner-page banners, About collage, and statistics band background. Class photos (gallery, students, officers, homeroom teacher) come later.
-   Needed: hero (at least 1 landscape photo, minimum 1920×1080; up to 3 for the slider), About collage (3 photos), statistics band background (1), later gallery, officers/homeroom teacher portraits, and student portraits.
-   Never use stock photos, AI-generated people, or photos from the Reference.
-   During development, missing photos render a neutral **placeholder component** (navy tint, faint logo watermark, label "Foto kelas belum tersedia"). It must be visually obvious in development and **any placeholder on a public page is a launch blocker**.
-   Photo treatment: consistent crops, `object-fit: cover`, reserved aspect ratios (no layout shift), meaningful alt text, photo credit/consent metadata preserved.

### 2.7 Guardrails (what stays prohibited, what is now allowed)

Still prohibited:

1.  Emoji as interface icons.
2.  Fabricated statistics, testimonials, news, names, photos, or class facts.
3.  AI-generated abstract illustrations, random blobs, or 3D shapes used only to fill whitespace.
4.  Glassmorphism, neon glow, heavy gradients, or decorative clutter not present in the Reference.
5.  Copying the Reference's brand assets, text, or watermark.
6.  Sections that show empty or fake content to look complete.

Now allowed because the Reference uses them: rounded cards, pill buttons and tags, soft shadows, and repeated card grids **when the content is genuinely a collection** (news, agenda, albums, officers, students).

Still required: every inner page keeps its own composition (see 4.9) while sharing one design language; each homepage section must be skipped gracefully when real content is not available (see 4.2).

### 2.8 Motion

Subtle and purposeful, in the spirit of the Reference: fade-up on scroll for sections, hover lift on cards, count-up for statistics (once, when in view), hero slide cross-fade, arrow nudge on buttons. Respect `prefers-reduced-motion` (disable count-up, parallax, and auto-advance). No animation may block text rendering or cause layout shift.

------------------------------------------------------------------------

## 3. Users and Roles

### 3.1 Public visitor

Can: - View all published public pages. - Browse students, class
structure, gallery, news, and agendas. - Search or filter public content
where provided. - Submit a guestbook message through the configured
submission workflow.

Cannot: - Access admin routes or CMS content. - Publish or edit
content. - View private student information or unpublished material.

### 3.2 Single administrator

One explicitly authorized account can: - Create, edit, preview, publish,
schedule, unpublish, and archive content. - Manage student profiles and
class structure. - Manage gallery media. - Moderate guestbook
submissions. - Manage SEO fields and inspect publication health. -
Update public website settings.

There must be no public self-registration. Enforce a server-side
allowlist for the authorized administrator. Hiding the admin link is not
authentication.

------------------------------------------------------------------------

## 4. Information Architecture and Public Pages

### 4.1 Global shell and navigation

Replicates the Reference's header structure.

**Top bar (desktop, 1024 px and up; hidden below that, contact details move to the mobile drawer and footer)**

-   Navy background, 40 to 48 px high.
-   Left block in amber: label "Ikuti Kami" with circular social icons (only real accounts).
-   Right side, with small Lucide icons: school/class address, email, phone. Show only details the owner has approved for public display. Never show students' personal numbers.

**Main header**

-   White, sticky; shrinks slightly and gains a shadow after scrolling.
-   Left: IX-H logo (mark plus wordmark).
-   Navigation (Bahasa Indonesia): Beranda, Tentang Kami, Anggota, Struktur Kelas, Galeri, Berita & Acara, Buku Tamu. "Berita & Acara" may open a small dropdown (Berita, Agenda, Pengumuman); chevron indicator as in the Reference.
-   Search icon opens a search overlay over a static, build-time index (for example Pagefind), with no server required.
-   Right: amber pill CTA "Buku Tamu" with arrow (replaces "Apply Now").
-   Mobile and tablet: hamburger opens a full-height drawer with navigation, contact details, and the CTA; accessible focus trap and close on Escape.

**Inner-page banner (all pages except the homepage):** a 240 to 320 px photo banner with navy overlay, page title (Plus Jakarta Sans 800, white), and breadcrumb. Banner photos come from real class photos or a navy pattern fallback.

**Footer (dark navy, as in the Reference)**

-   Columns: logo with a one-line description and social icons; Tautan Cepat; Berita Terbaru (2 latest real articles); Kontak.
-   No newsletter form unless a real subscription service is chosen. Use a "Tinggalkan pesan di Buku Tamu" link instead.
-   Bottom bar with copyright and attribution.

### 4.2 Homepage `/`

Purpose: introduce IX-H and direct visitors to important content. Sections follow the Reference's order. Each section lists the Reference element it replicates and its IX-H content source. **If a section's real content does not exist, the section is not rendered** (no placeholders on production).

| # | Section | Reference element | IX-H implementation |
|---|---|---|---|
| 1 | **Hero** | Full-bleed photo with navy overlay, eyebrow, 2-line heading with amber highlight, paragraph, two buttons, circular prev/next arrows | Eyebrow "SELAMAT DATANG DI IX-H"; H1 "Together We Learn, **Together We Grow.**" (second line amber); intro paragraph from Appendix A (draft, pending approval); buttons "Tentang Kami →" (amber) and "Lihat Galeri →" (white). Slider of 1 to 3 real photos (cross-fade); arrows and dots hidden when only one slide. Min height 560 to 640 px desktop, 520 px mobile. |
| 2 | **Feature cards (4)** | Four numbered white cards overlapping the hero bottom edge (about -80 to -96 px) | 01 Anggota, 02 Struktur Kelas, 03 Galeri, 04 Berita & Acara. Each: icon circle, faded numeral, title, one-line description from Appendix A, whole card is a link. Desktop 4 columns, tablet 2x2, mobile 1 column (overlap reduced). |
| 3 | **About** | Three-photo collage with amber badge; eyebrow "ABOUT US"; heading with amber highlight; paragraph; two icon rows; light quote box; amber CTA plus "Call Now" | Collage of 3 real class photos; amber badge reading "32 Siswa" (same role as "20 Years of Quality Service" in the Reference; it must show a verified fact); eyebrow "TENTANG KAMI"; heading and paragraph from Appendix A; two icon rows (Visi and Misi, Appendix A); quote box in EB Garamond with the class motto; CTA "Kenali Kami →"; secondary "Hubungi" with phone icon only if a public contact is approved. |
| 4 | **Statistics band** | Full-width photo, teal overlay, four counters with amber icon blobs | Navy overlay on a real class photo; four counters computed at build time from content: Siswa, Pengurus/Struktur, Foto Galeri, Berita & Kegiatan. Count-up once in view. A counter equal to zero is hidden. No hard-coded numbers. |
| 5 | **Kegiatan Unggulan** | "Our Courses": eyebrow, heading, three photo cards with category tag, meta row, rating | Three featured activity cards (featured albums or news): photo, category tag top-right, meta row with date and "N foto" (replaces lessons and star rating), title, link. |
| 6 | **Wali Kelas & Pengurus** | "Meet With Our Teachers": four portrait cards | Homeroom teacher and key officers: rounded portrait, name, role. Real names only. |
| 7 | **Nilai & Semangat Kelas** | Navy "We Are Expert & Do Our Best" band with image and list | Navy band with photo and a list of the six class values from Appendix A with Lucide icons. |
| 8 | **Galeri Foto** | "Our Photo Gallery": mosaic of mixed-size photos | Mosaic of 6 to 8 latest real photos, hover overlay with zoom icon, opens the accessible lightbox; button "Lihat Semua Galeri →". |
| 9 | **CTA banner** | Amber banner overlapping a photo | Amber banner with the Appendix A CTA text and a navy button. |
| 10 | **Agenda** | "Our Upcoming Events": three cards with date badge | Up to 3 upcoming real events: photo, amber date badge (day and month), title, time, venue. If none, a compact empty state linking to past events. |
| 11 | **Buku Tamu teaser** | "Explore Your Creativity": amber form card beside a photo | Short form block (name, message) only if the guestbook service from 4.8 is configured; otherwise a link card to `/buku-tamu/`. Moderation message shown after submit. |
| 12 | **Kategori** | "Browse Our Department": icon tiles | Tiles for real content categories (for example Akademik, Olahraga, Seni, Acara Sekolah) linking to filtered news. Categories come from the CMS only; the section hides itself until at least 3 categories have published content. |
| 13 | **Pesan & Kesan** | "What Our Students Say": dark band, carousel of quotes | Navy band with carousel of **approved, moderated** guestbook messages; initials avatar instead of photos. Hidden if fewer than 3 approved messages. |
| 14 | **Berita & Pengumuman Terbaru** | "Latest News & Blog": three cards | Three latest published articles: photo, category tag, date, author, title, excerpt, "Baca selengkapnya". Different items from section 5 when possible. |
| 15 | **Footer** | Dark multi-column footer | See 4.1. |

**Three.js:** deferred by the owner and **not part of the initial release**. The hero is the photographic slider only. It may be reconsidered after launch as an optional layer under the same rules as before (homepage only, lazy-loaded, reduced-motion aware, WebGL fallback).

### 4.3 About `/tentang-kami/`

-   Class profile and introduction.
-   Class history/timeline, if verified information exists.
-   Vision and mission, if supplied by the class.
-   Authentic class imagery.
-   Avoid invented history or claims.

### 4.4 Student directory `/anggota/`

-   Exactly 32 student records when complete.
-   Search/filter by name or approved categories if useful.
-   Individual profile detail only if approved and appropriate.
-   Public data must be limited to information approved for publication.
-   Do not expose phone numbers, home addresses, private accounts,
    student IDs, or sensitive information.
-   Provide meaningful alt text and accessible names.
-   Use authentic photos supplied and approved by the class.

### 4.5 Class structure `/struktur/`

-   Homeroom teacher and class officers.
-   Role, name, and approved portrait where available.
-   Use a clear organization chart or editorial layout.
-   Do not invent names or roles.

### 4.6 Gallery `/galeri/`

-   Categorized photo collections.
-   Optional date, caption, and description.
-   Responsive image loading and optimized formats.
-   Accessible lightbox with keyboard support.
-   Lazy-load below-the-fold images.
-   Preserve image credits and consent requirements.

### 4.7 News and events `/berita/`

This is a core product feature, not a simple announcement form.

Content types: - **Berita/laporan:** activities that have happened,
achievements, documentation, class stories. - **Agenda/acara:** upcoming
or scheduled activities. - **Pengumuman:** important class notices.

Each published article must have: - Unique title. - Stable, readable
slug. - Excerpt/summary. - Main content. - Category and content type. -
Author/byline or editorial attribution. - Original publication date. -
Modified date when materially updated. - Featured image with descriptive
alt text and optional caption/credit. - Relevant internal links where
useful. - Canonical URL. - SEO title and meta description, with sensible
defaults. - Open Graph metadata. - Appropriate structured data when
eligible.

Suggested URLs: - `/berita/` - `/berita/kegiatan-study-tour-ix-h/` -
`/berita/perayaan-hari-kemerdekaan/` - `/agenda/` -
`/agenda/class-meeting-2026/`

News listing requirements: - Latest published articles. - Category
filters. - Pagination or crawlable archive navigation. - Search where
useful. - Clear publication dates. - No unpublished or draft content in
public listings or sitemap.

Article detail requirements: - Human-readable article layout. - Clear
title, date, category, author, and lead image. - Semantic heading
hierarchy. - Readable body width and typography. - Related articles only
when genuinely relevant. - Social sharing metadata. - Breadcrumbs where
appropriate. - Print-friendly layout is optional.

### 4.8 Guestbook `/buku-tamu/`

A static site cannot securely persist submissions by itself. Use one
of: - An external form service with moderation, or - A small external
API/service with spam protection, or - An admin-mediated submission
workflow.

Do not pretend a static HTML form stores data. Guestbook submissions
must be moderated before public display. Include validation, rate
limiting or anti-spam controls through the chosen service, and safe
output escaping.

**Selected approach (v1.3):** an external form service with built-in spam protection (for example Web3Forms or Formspree free tier) receives submissions and emails them to the administrator. The administrator approves a message by adding it to the CMS (`content/guestbook/`), which rebuilds the site. Nothing is shown publicly before approval. The form shows an honest confirmation ("Pesanmu akan tampil setelah disetujui admin"). Visitors need no account. If volume grows, replace it with a small moderated API in a later version. Giscus/GitHub Discussions is not used because classmates would need GitHub accounts.

### 4.9 Inner-page compositions (Reference design language)

All inner pages use the global shell (4.1), the inner-page banner, and the component language of Section 2.4. Each page keeps a distinct composition.

-   **`/tentang-kami/`:** About collage plus long-form text on the left/right alternating rows, vision and mission as two icon cards, verified timeline (only if verified), reuse of the statistics band, closing CTA banner.
-   **`/anggota/`:** search field and filter pills above a portrait-card grid (4 columns desktop, 3 tablet, 2 mobile) for the 32 students: rounded portrait, name, optional approved role. No private data. No pagination needed for 32 records.
-   **`/struktur/`:** homeroom teacher as a large featured card, then officer cards in the "Meet With Our Teachers" style; optional organization chart below.
-   **`/galeri/`:** category tabs (pills) above a masonry/mosaic grid; accessible lightbox with keyboard support; lazy loading.
-   **`/berita/`:** large featured article at the top, then a card grid with a sidebar (search, categories, latest posts) on desktop, as in the Reference's blog section. Article detail: breadcrumb banner, Newsreader headline and body at readable width, meta row, share metadata, related articles only when relevant.
-   **`/agenda/`:** event cards with amber date badge and status; tabs for Mendatang and Selesai; completed events link to their reports.
-   **`/buku-tamu/`:** form card beside a photo (like the Reference's form section), followed by the list of approved messages.

------------------------------------------------------------------------

## 5. Admin CMS Requirements

### 5.1 Admin entry and security

-   Admin route is separate from public navigation.
-   Authentication through a supported OAuth/Git provider workflow or
    another secure server-side-compatible method.
-   Single-admin allowlist enforced server-side.
-   No public registration.
-   Secrets remain server-side and out of the repository.
-   Protect write operations against CSRF and unauthorized access as
    applicable.
-   Do not rely on `robots.txt` or `noindex` as security.
-   Admin routes and private assets must not be publicly accessible
    without authentication.
-   Admin pages should send appropriate `noindex` directives as
    defense-in-depth, not as access control.

### 5.2 CMS dashboard

Provide a clear overview: - Published articles. - Drafts. - Scheduled
articles. - Upcoming events. - Recent edits. - Pending guestbook
messages. - Publication/build status, if the deployment pipeline can
report it. - Search Console status only when connected data is genuinely
available.

Do not display fake counts, fabricated analytics, or hardcoded "indexed"
status.

### 5.3 Editorial content manager

Provide separate content areas: - Berita - Agenda & Acara - Pengumuman -
Draft - Archived content

Support: - Create, edit, duplicate, preview, publish, schedule,
unpublish, archive. - Revision history through Git. - Slug collision
detection. - Confirmation before destructive operations. - Clear
save/publish feedback. - Draft autosave where safely supported. -
Preview at mobile and desktop widths.

### 5.4 Editorial article editor

The article editor must be a real CMS editing experience, not a handful
of generic inputs.

**Article identity** - Title. - Slug, generated from title initially but
editable. - Content type. - Category. - Excerpt. - Author/byline. -
Publication date and time. - Optional scheduled publication time. -
Status: draft, review, scheduled, published, archived.

**Body editor** - Rich text or structured block editor. - Paragraphs. -
Heading levels with semantic hierarchy. - Ordered and unordered lists. -
Blockquotes. - Links. - Image insertion with alt text, caption, and
credit. - Optional embeds only from an allowlist. - Safe sanitization
and output escaping. - Avoid arbitrary unsafe HTML.

**Media manager** - Upload approved images. - Validate file type and
size. - Generate optimized responsive variants where practical. -
Preserve original asset and attribution metadata where needed. - Require
descriptive alt text for meaningful images. - Prevent executable files
and unsafe uploads. - Avoid exposing private file paths.

**Event-specific fields** Shown for agenda/event content: - Event
name. - Start date/time. - End date/time (optional). - Venue/location. -
Organizer. - Event description. - Event status (scheduled, completed,
cancelled, postponed). - Related report/article URL when a post-event
report is published.

For a completed event report, distinguish the actual event date from the
article publication date.

### 5.5 SEO editor and pre-publication review

Fields and controls: - SEO title. - Meta description. - Slug. -
Canonical URL, defaulting to the correct public URL. - Open Graph title,
description, and image. - Indexing directive for exceptional cases
(`index` / `noindex`) with a clear warning. - Search snippet preview
(approximate preview only). - Social preview. - Image alt-text checks. -
Heading structure checks. - Internal link checks. - Missing metadata
warnings. - Duplicate slug/canonical warnings. - Thin or incomplete
content warnings, presented as editorial guidance rather than a ranking
score.

The system must not promise ranking, indexing, rich results, or Google
News inclusion.

### 5.6 Pre-publication checklist

Before publishing, show a review checklist: - Title exists and is
meaningful. - Article body is not empty. - Content type/category
selected. - Publication date is valid. - Featured image selected or
intentionally omitted. - Alt text supplied for meaningful images. - SEO
title and meta description reviewed. - Canonical URL resolves to the
intended public URL. - Article is not accidentally marked `noindex`. -
Slug is unique. - Content has been previewed. - Content is factually
checked and approved for public release.

Allow an administrator to intentionally publish without non-critical
optional fields, but explain the consequences. Do not block publication
on arbitrary character-count scoring.

### 5.7 Google Search Console integration and monitoring

Google Search Console is an external search performance and indexing
diagnostic platform, not the CMS database and not a guaranteed indexing
service.

Requirements: - Document how to verify the website property in Search
Console. - Generate and maintain a valid XML sitemap. - Include only
canonical, public, indexable URLs that return successful responses. -
Exclude drafts, admin routes, preview URLs, private content, redirects,
and `noindex` pages. - Keep `robots.txt` accurate and reference the
sitemap. - Ensure public article pages are crawlable and render
meaningful HTML content. - Add canonical tags and appropriate
metadata. - Add appropriate structured data (`Article` or `NewsArticle`
where applicable; `Event` only when the page genuinely describes an
eligible event and its properties are accurate). - Validate structured
data and avoid fabricated fields. - Provide a Search Console help link
and documented workflow for URL Inspection. - Optionally integrate
Search Console API for performance data only after secure OAuth
authorization and explicit setup. - Clearly distinguish data
availability, last synchronization time, and unavailable/unconnected
states. - Never fabricate indexed URL counts, clicks, impressions, or
coverage status. - Do not claim the URL Inspection API submits URLs for
indexing. Manual URL Inspection in Search Console may offer a
request-indexing action subject to Google's limits and eligibility. - Do
not automatically submit every article repeatedly. - Google decides
whether and when to crawl and index content.

### 5.8 Editorial quality and content integrity

-   Publish genuine class activities, accurate dates, real outcomes, and
    approved photos.
-   Do not create fake news to target keywords.
-   Avoid keyword stuffing, repetitive AI-generated filler, misleading
    titles, or thin content.
-   The CMS may assist with spelling or completeness checks, but an
    administrator must verify facts.
-   Do not auto-publish AI-generated content.
-   Maintain clear author/editorial attribution.

------------------------------------------------------------------------

## 6. SEO and Search Requirements

### 6.1 Technical SEO

-   Unique title and meta description for each public page.
-   Canonical URL on indexable pages.
-   XML sitemap generated from actual published content.
-   `robots.txt` references sitemap and does not accidentally block
    public content.
-   Admin/private routes protected by authentication and marked
    `noindex` where appropriate.
-   Semantic HTML and meaningful headings.
-   Crawlable internal links.
-   Descriptive image alt text.
-   Open Graph and social metadata.
-   Clean, stable URLs.
-   Correct redirects when slugs change.
-   Appropriate structured data that matches visible page content.
-   Fast response and optimized images.
-   HTTPS.
-   No accidental `noindex` on public pages.
-   No duplicate pages caused by trailing slash or query variants.

### 6.2 Indexing caveat

Passing technical checks does not guarantee Google indexing or ranking.
Google evaluates content quality, relevance, canonicalization,
crawlability, site reputation, and other signals. Search Console is used
to inspect and monitor, not to force inclusion.

### 6.3 Public content quality

-   Prioritize original, useful, accurate class reporting.
-   Provide context: what happened, who organized it (when appropriate),
    where/when it happened, and why it mattered.
-   Use authentic photos with captions.
-   Avoid publishing private or sensitive student information.
-   Correct factual errors and update modified dates when appropriate.

------------------------------------------------------------------------

## 7. Technical Architecture

### 7.1 Preferred stack

-   Next.js with TypeScript.
-   Tailwind CSS for styling, with a deliberate design-token system.
-   Three.js / React Three Fiber are not used in the initial release (deferred).
-   Motion for purposeful UI transitions (scroll reveal, hover, count-up).
-   Embla Carousel (or an equally light library) for the hero slider and testimonial carousel.
-   Lucide for icons; a static search index such as Pagefind for site search.
-   `sharp`-based build script to pre-generate responsive AVIF/WebP variants (required because static export cannot use the default Next.js image optimizer).
-   JSON / Markdown / MDX content as appropriate.
-   Git-based CMS such as Decap CMS, or a similarly suitable Git-backed
    editorial CMS.
-   Git repository as content history/source of truth.
-   Linux VPS + Nginx for static public-site delivery.
-   CI/build pipeline for generating and deploying the static site.

Before selecting the final CMS/authentication implementation, verify
compatibility with static export and the chosen Git provider. Do not
assume OAuth works securely without a supported server-side bridge or
compatible provider configuration.

### 7.2 Static-first deployment constraints

-   Public site uses static generation/export where feasible.
-   Nginx serves generated static files.
-   Do not assume Next.js server features are available at runtime when
    using static export.
-   Any feature requiring server-side processing (OAuth callback, form
    submission, Search Console API, secure upload) must use a separately
    hosted compatible service or an explicitly provisioned backend.
-   Keep secrets out of client bundles and static files.
-   Document the build and deployment workflow.

### 7.3 Content storage

-   Git repository stores editorial content and revision history.
-   Media stored in a suitable public media directory or object storage.
-   Do not add Supabase or another database unless a concrete
    requirement justifies it.
-   Guestbook persistence requires an external service/API or an
    admin-mediated workflow.

### 7.4 Suggested project structure

Adapt to the existing repository; do not overwrite unrelated projects or
files.

``` text
project-root/
├── web/
│   ├── app/
│   │   ├── page.tsx
│   │   ├── tentang-kami/
│   │   ├── anggota/
│   │   ├── struktur/
│   │   ├── galeri/
│   │   ├── berita/
│   │   ├── agenda/
│   │   └── buku-tamu/
│   ├── components/
│   │   ├── layout/
│   │   ├── navigation/
│   │   ├── editorial/
│   │   ├── media/
│   │   ├── forms/
│   │   └── ui/
│   ├── content/
│   │   ├── news/
│   │   ├── events/
│   │   ├── announcements/
│   │   ├── students/
│   │   └── site/
│   ├── public/
│   │   ├── images/
│   │   ├── icons/
│   │   ├── fonts/
│   │   ├── robots.txt
│   │   └── ...
│   ├── styles/
│   ├── lib/
│   ├── cms/                 # only if required by chosen CMS
│   ├── scripts/
│   ├── next.config.*
│   └── package.json
├── docs/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── DEPLOYMENT.md
│   └── CONTENT_GUIDE.md
└── ...
```

This is a logical guide, not permission to restructure the repository
blindly. Inspect the existing project first.

------------------------------------------------------------------------

## 8. Performance, Accessibility, and Responsive Design

### 8.1 Responsive targets

Support: - Android phones and small screens. - Tablets. - Desktop and
wide screens.

Use mobile-first layouts and test real narrow widths. Avoid horizontal
overflow.

### 8.2 Performance

-   Keep the public site lightweight.
-   Optimize images and use responsive image sizes.
-   Lazy-load below-the-fold media.
-   Avoid unnecessary JavaScript and dependencies.
-   Hero photo is the LCP element: preload it, serve responsive AVIF/WebP, never lazy-load it.
-   Limit 3D scene complexity and pixel ratio.
-   Avoid layout shift by reserving image/media dimensions.
-   Prefer static HTML for public article content.

Target Lighthouse scores (targets, not guarantees): - Performance: 85+ -
Accessibility: 90+ - Best Practices: 90+ - SEO: 95+

### 8.3 Accessibility

-   Semantic landmarks and heading order.
-   Keyboard-accessible navigation and dialogs.
-   Visible focus indicators.
-   Sufficient color contrast.
-   Labels and error messages for form controls.
-   Alt text for meaningful images; empty alt for decorative images.
-   Reduced-motion support.
-   Do not convey meaning by color alone.

------------------------------------------------------------------------

## 9. Security and Privacy

-   HTTPS for all public and admin traffic.
-   Secure SSH and VPS configuration.
-   Server-side single-admin authorization.
-   Secrets stored in environment variables or a secure secret store.
-   No secrets in source code, client bundles, or public content.
-   Validate and sanitize all content inputs.
-   Escape output to prevent XSS.
-   Restrict upload types, sizes, and paths.
-   Protect guestbook from spam and abuse.
-   Moderate guestbook messages before publication.
-   Do not publish personal or sensitive student data.
-   Confirm consent for student images and public profile information.
-   Restrict repository access.
-   Back up content and configuration.
-   Provide deployment rollback.
-   Protect admin and private endpoints at the server/auth layer;
    `robots.txt` is not a security boundary.

------------------------------------------------------------------------

## 10. Implementation Phases

Complete one phase and verify its acceptance criteria before proceeding.

### Phase 0 --- Repository inspection and foundation

-   Inspect repository, existing app, scripts, and deployment
    assumptions.
-   Identify the website directory without disturbing unrelated Android
    app files.
-   Establish Next.js/TypeScript project only in the agreed location.
-   Configure Tailwind, linting, formatting, design tokens, and Git
    conventions.
-   Document architecture decisions.

### Phase 1 --- Design system and public shell

-   Establish tokens from Section 2: palette, four-font system, spacing, radius, shadow, breakpoints.
-   Prepare brand assets from the supplied logo (transparent and white variants, favicon).
-   Build top bar, header, mobile drawer, search overlay, inner-page banner, footer, buttons, cards, eyebrow headings, and the photo placeholder component.
-   Compare the shell with the Reference at 1440, 768, and 390 px.

### Phase 2 --- Homepage

-   Build all 15 homepage sections from 4.2 in the Reference's order, each skipped gracefully when content is missing.
-   Photographic hero slider with feature cards overlapping its bottom edge.
-   Confirm no Three.js code is shipped in the initial release.
-   Test weak-device performance and LCP.
-   Side-by-side fidelity review against the Reference.

### Phase 3 --- Public content pages

-   About, student directory, class structure, gallery, news, agenda,
    and guestbook, using the compositions in 4.9.
-   Use authentic content only.
-   Implement responsive and accessible layouts.

### Phase 4 --- Editorial CMS and admin

-   Choose and validate CMS architecture.
-   Implement single-admin authentication.
-   Build editorial content manager, article editor, media manager, SEO
    review, preview, and moderation.
-   Verify secure upload and publishing workflow.
-   Confirm static export/build compatibility.

### Phase 5 --- SEO and Google Search Console

-   Metadata, canonical URLs, structured data, sitemap, robots,
    redirects.
-   Search Console verification and documentation.
-   Optional Search Console API integration only if secure authorization
    and backend support exist.
-   Validate sample published article and sitemap.

### Phase 6 --- VPS deployment

-   Configure Linux VPS, Nginx, domain, HTTPS.
-   Build and deploy static output.
-   Configure cache headers and compression.
-   Back up and test rollback.

### Phase 7 --- QA and launch

-   Test mobile/tablet/desktop.
-   Test CMS authorization and unauthorized access.
-   Test publishing and sitemap update.
-   Validate structured data and canonical URLs.
-   Run Lighthouse and accessibility checks.
-   Verify Search Console property and sitemap.
-   Review privacy and photo consent.
-   Remove placeholder content before launch.

------------------------------------------------------------------------

## 11. Acceptance Criteria

The project is ready for release only when:

### Design

-   Side-by-side comparison with the Reference at 1440, 768, and 390 px shows the same layout family: top bar, header with pill CTA, photo hero with overlapping feature cards, collage About, statistics band, card sections, gallery mosaic, CTA banner, testimonial band, dark footer.
-   Palette follows the IX-H logo; no Reference assets, text, or watermark are present.
-   SVG icons are consistent; no emoji UI icons.
-   Typography follows the four-font roles; spacing and radii follow the tokens.
-   Every inner page keeps its own composition (4.9).
-   No placeholder photos on public pages at launch.
-   Responsive behavior is verified, with no horizontal overflow.

### Content

-   Class information is accurate and approved.
-   Student directory contains 32 verified records when populated.
-   No fabricated names, photos, statistics, or news.
-   News and event content types are distinct.
-   Guestbook moderation works.

### CMS

-   Only one authorized administrator can access write operations.
-   Draft, preview, publish, schedule, unpublish, archive, and revision
    workflow works as designed.
-   Article editor supports structured content and media.
-   SEO preflight identifies missing or conflicting metadata.
-   Public sitemap excludes drafts and private content.

### SEO

-   Public pages return successful responses and meaningful HTML.
-   Canonical URLs are correct.
-   Sitemap and robots file are valid.
-   Structured data matches visible content.
-   Search Console verification instructions are documented.
-   No promise of guaranteed indexing is made.

### Engineering

-   No Three.js in the initial release; all animations respect reduced motion.
-   No secrets are exposed.
-   VPS deployment and rollback are documented.
-   Existing unrelated project files remain intact.

------------------------------------------------------------------------

## 12. Development Rules

1.  Inspect before editing. Never assume the repository structure.
2.  Do not overwrite unrelated files or the existing Android project.
3.  Work phase by phase; do not silently skip acceptance checks.
4.  Prefer simple, maintainable architecture over unnecessary
    dependencies.
5.  Do not add a database without a documented requirement.
6.  Keep Three.js isolated to the homepage hero.
7.  Keep secrets server-side.
8.  Never use fake class data as production content.
9.  Do not claim Google indexing is guaranteed.
10. Do not treat `robots.txt` as admin security.
11. Document technical decisions and required environment variables.
12. Test on Android/mobile throughout development.
13. If a requirement conflicts with static export, explain the conflict
    and propose a compatible architecture before implementing.
14. Before completing a phase, report changed files, tests run, results,
    known limitations, and the next phase.

------------------------------------------------------------------------

## 13. Decisions and Open Items

### 13.1 Confirmed by the owner

-   Palette A: navy `#17365D`, blue `#3978B9`, amber `#F5A31A`, light blue `#EAF1F8`, slate `#334155`.
-   Photos: only school photographs for now; supplied later.
-   Logo: delivered as `logo-ix-h.zip` (transparent PNG, white variant, mark-only variants, favicon, app icons). The original colors already match the palette (navy `#17365D`, blue `#3978B9`), so they were kept and cleaned. Place the files in `public/images/brand/`: `logo-ix-h.png` (header, light backgrounds), `logo-ix-h-putih.png` (footer, top bar, dark backgrounds), `logo-ix-h-lambang*.png` (mark only, compact header), `favicon.ico`, `favicon-32.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`. A true SVG is not available; request a vector trace later if print use is needed.
-   Class texts (motto, vision, mission, values): drafted in Appendix A, pending final approval.
-   Three.js: deferred, not in the initial release.
-   Homepage sections 7 (values) and 12 (categories) are included; section 12 hides itself until content exists.
-   Domain: `ixh-hub.my.id` (owned). Canonical origin: `https://ixh-hub.my.id` (non-www; `www` redirects to it). Git provider: GitHub.
-   Guestbook: external form service plus admin approval via CMS (4.8).
-   School and class contact data supplied by the owner (Appendix B).
-   Hero photo: the school flag-ceremony photo with the mountain in the background (uploaded file `AABkmLe6JqpR6Jzc8elL4IbUs1udG1orE-KMjkbobPULcltkO7su-ntPakjaKff_tDxRJRXjzCJ0ChV5TeyaROkp5yI48eluRxzPUPW9rgI5japKawemUj_yv_zFVp45i7h4KEtx_1KZs0.jpg`, about 1600 px wide). Crop to about 16:9 keeping the mountain and the ranks of students visible; replace with a higher-resolution original (1920 px or wider) when available. Confirm the school allows its publication.
-   School gate photo (`images__1_.jpeg`) is too small (about 590 px) for hero or banner use; use it only after a larger version is supplied.

### 13.2 Still open (must be confirmed, never invented)

-   GitHub account or organization, repository name, and the single administrator's GitHub username for the allowlist.
-   CMS OAuth bridge hosting (Decap with GitHub needs a small OAuth service on the VPS or a compatible provider).
-   Confirm `classixh.spensari@gmail.com` is also the recipient of guestbook messages.
-   School photographs, then class photographs and consent.
-   Approved student names and profile fields; homeroom teacher and officer details.
-   Real news, event, and gallery content.
-   Final approval of the Appendix A draft texts.
-   Search Console verification method and whether API integration is needed.
-   VPS operating system, Nginx configuration, and deployment method.

------------------------------------------------------------------------

## Appendix A. Draft site copy (Bahasa Indonesia) --- pending owner approval

These texts were drafted at the owner's request. They contain no invented facts: only the class name, the 32-student count, and the tagline come from the owner. Do not publish before approval.

**Motto:** Together We Learn, Together We Grow. (Indonesian line: "Belajar bersama, tumbuh bersama.")

**Hero intro:** Situs resmi kelas IX-H, tempat kami mendokumentasikan kegiatan, mengenalkan anggota, dan menyimpan kenangan selama belajar bersama.

**About intro:** IX-H adalah kelas beranggotakan 32 siswa. Di sini kami mencatat kegiatan, saling mengenal, dan menyimpan kenangan yang kami buat bersama.

**Feature card one-liners:** Anggota: "Kenali seluruh siswa IX-H." Struktur Kelas: "Wali kelas dan pengurus kelas." Galeri: "Dokumentasi kegiatan dan kenangan kelas." Berita & Acara: "Kabar, agenda, dan pengumuman terbaru."

**Visi:** Menjadi kelas yang kompak, berprestasi, dan berkarakter, tempat setiap siswa belajar, berkembang, dan saling menguatkan.

**Misi:**

1.  Menumbuhkan semangat belajar dan kebiasaan saling membantu dalam kegiatan akademik.
2.  Menjaga kekompakan, saling menghargai, dan kerja sama antaranggota kelas.
3.  Mendorong setiap siswa mengembangkan minat, bakat, dan kreativitas.
4.  Mendokumentasikan kegiatan dan kenangan kelas secara jujur dan terbuka.
5.  Menjaga kedisiplinan, kebersihan, dan nama baik kelas serta sekolah.

**Nilai kelas (section 7, with Lucide icon):**

| Nilai | Keterangan | Icon |
|---|---|---|
| Kebersamaan | Kami maju sebagai satu kelas. | `users` |
| Kejujuran | Kami berkata dan bertindak apa adanya. | `shield-check` |
| Tanggung jawab | Kami menyelesaikan apa yang menjadi bagian kami. | `target` |
| Saling menghargai | Kami mendengar dan menghormati perbedaan. | `handshake` |
| Semangat belajar | Kami terus ingin tahu dan mau berusaha. | `book-open` |
| Kreativitas | Kami berani mencoba dan menghadirkan ide baru. | `lightbulb` |

**CTA banner:** Punya kesan atau pesan untuk IX-H? Tulis di Buku Tamu.

------------------------------------------------------------------------

## Appendix B. Site settings supplied by the owner

Single source for `content/site/settings.json`. Never hard-code these values in components.

| Field | Value |
|---|---|
| School name | SMPN 1 Bojongsari |
| School short name | SPENSARI |
| School address | Jl. Raya Bojongsari, Kec. Bojongsari, Kab. Purbalingga, Jawa Tengah 53362 |
| School phone (public) | (0281) 6597061 |
| School email (public) | smpn1bojongsari@yahoo.co.id |
| Class | IX-H, 32 students |
| Homeroom teacher | Ibu Nunung, S.Pd |
| Academic period | 2024/2027 (confirmed by the owner; display exactly as written) |
| Class email | classixh.spensari@gmail.com (replaces the earlier classixh@spensari.com) |
| Domain | ixh-hub.my.id, canonical `https://ixh-hub.my.id` |
| Instagram | @theclass.of_ixh (`https://www.instagram.com/theclass.of_ixh`, verify link) |
| TikTok | @theclass.of_ixh (`https://www.tiktok.com/@theclass.of_ixh`, verify link) |

Usage: the top bar and footer show the school address, school phone, and school email, plus the class email and the two social accounts. Structured data (`Organization`, `Article`) uses the school name and address. YouTube and other social icons stay hidden because no account exists.

------------------------------------------------------------------------

**End of PRD v1.3**
