export type ContentStatus = 'draft' | 'review' | 'scheduled' | 'published' | 'archived';

export type ArticleKind = 'berita' | 'pengumuman';

export type EventStatus = 'scheduled' | 'completed' | 'cancelled' | 'postponed';

export type ContentBlockType = 'paragraph' | 'heading' | 'list' | 'blockquote' | 'image';

export interface ContentBlock {
  id: string;
  type: ContentBlockType;
  level?: 2 | 3;
  text?: string;
  items?: string[];
  ordered?: boolean;
  attribution?: string;
  imageUrl?: string;
  imageAlt?: string;
  imageCaption?: string;
  imageCredit?: string;
}

export interface TipTapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TipTapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
  marks?: TipTapMark[];
  text?: string;
}

export interface TipTapDoc {
  type: 'doc';
  content: TipTapNode[];
}

export type PageBannerKey =
  | 'about'
  | 'students'
  | 'structure'
  | 'gallery'
  | 'news'
  | 'events'
  | 'guestbook';

export type PageBannersConfig = Partial<Record<PageBannerKey, string>>;

export interface SeoFields {
  seoTitle: string;
  metaDescription: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  noIndex: boolean;
}

export interface ArticleRecord {
  id: string;
  kind: ArticleKind;
  title: string;
  slug: string;
  excerpt: string;
  category: string;
  author: string;
  authorName?: string;
  editorName?: string;
  photographer?: string;
  tags?: string[];
  readingMinutes?: number;
  status: ContentStatus;
  publishedAt: string;
  scheduledFor?: string;
  updatedAt: string;
  featured: boolean;
  featuredImage?: string;
  featuredImageAlt?: string;
  featuredImageCaption?: string;
  featuredImageCredit?: string;
  blocks: ContentBlock[];
  body?: TipTapDoc;
  bodyVersion?: 2;
  legacyBlocksBackup?: ContentBlock[];
  seo: SeoFields;
  revisions: Array<{
    timestamp: string;
    summary: string;
    editor: string;
  }>;
}

export type PublicArticleSummary = Omit<
  ArticleRecord,
  'blocks' | 'body' | 'legacyBlocksBackup' | 'revisions'
> & {
  blocks?: ContentBlock[];
  body?: TipTapDoc;
  revisions?: ArticleRecord['revisions'];
};

export interface EventRecord {
  id: string;
  title: string;
  slug: string;
  description: string;
  venue: string;
  organizer: string;
  startDate: string;
  endDate?: string;
  eventStatus: EventStatus;
  publishStatus: ContentStatus;
  featuredImage?: string;
  featuredImageAlt?: string;
  reportUrl?: string;
  updatedAt: string;
}

export interface StudentRecord {
  number: number;
  id: string;
  name: string;
  roleLabel?: string;
  bio?: string;
  photoUrl?: string;
  photoAlt?: string;
  instagramHandle?: string;
  hidePhoto: boolean;
  published: boolean;
}

export interface ClassOfficerRecord {
  id: string;
  name: string;
  role: string;
  isHomeroom: boolean;
  parentId?: string;
  studentId?: string;
  order: number;
  photoUrl?: string;
  photoAlt?: string;
  note?: string;
  published: boolean;
}

export type GalleryMediaType = 'photo' | 'video';
export type VideoSourceType = 'youtube' | 'upload';
export type VideoCategory = 'random' | 'profil' | 'kegiatan' | 'lainnya';

export interface GalleryItemRecord {
  id: string;
  title: string;
  category: string;
  caption: string;
  dateTaken?: string;
  credit?: string;
  mediaType?: GalleryMediaType;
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
  thumbUrl?: string;
  largeUrl?: string;
  imageAlt: string;
  featured: boolean;
  published: boolean;
  createdAt: string;
}

export type GuestbookStatus = 'pending' | 'approved' | 'rejected';

export interface GuestbookMessage {
  id: string;
  senderName: string;
  senderRole?: string;
  message: string;
  status: GuestbookStatus;
  createdAt: string;
  moderatedAt?: string;
}

export interface MediaAsset {
  id: string;
  filename: string;
  url: string;
  thumbUrl?: string;
  largeUrl?: string;
  kind?: 'image' | 'file' | 'video';
  mimeType: string;
  sizeBytes: number;
  altText: string;
  credit?: string;
  uploadedAt: string;
}

export interface ClassValueItem {
  id: string;
  title: string;
  description: string;
  icon: 'users' | 'shield-check' | 'target' | 'handshake' | 'book-open' | 'lightbulb';
}

export interface SocialShowcaseConfig {
  enabled: boolean;
  profileUrl: string;
  screenshotUrl: string;
  altText?: string;
  screenshotUpdatedAt?: string;
}

export interface SiteSettings {
  siteOrigin: string;
  className: string;
  tagline: string;
  taglineId: string;
  schoolName: string;
  schoolShortName: string;
  schoolAddress: string;
  schoolPhone: string;
  schoolEmail: string;
  classEmail: string;
  homeroomTeacher: string;
  academicPeriod: string;
  studentCount: number;
  classStartDate?: string;
  mottoAnimationEnabled?: boolean;
  mapsUrl?: string;
  instagramHandle: string;
  instagramUrl: string;
  tiktokHandle: string;
  tiktokUrl: string;
  instagramShowcase?: SocialShowcaseConfig;
  tiktokShowcase?: SocialShowcaseConfig;
  heroEyebrow: string;
  heroTitleLine1: string;
  heroTitleLine2: string;
  heroIntro: string;
  heroSlides: Array<{
    id: string;
    imageUrl: string;
    imageAlt: string;
    caption?: string;
    credit?: string;
  }>;
  aboutHeadingLead: string;
  aboutHeadingHighlight: string;
  aboutIntro: string;
  vision: string;
  mission: string[];
  values: ClassValueItem[];
  ctaBannerText: string;
  copyApproved: boolean;
  searchConsoleVerificationCode?: string;
  searchConsoleConnected: boolean;
  pageBanners?: PageBannersConfig;
}

export interface ComputedStats {
  students: number;
  officers: number;
  galleryPhotos: number;
  articlesAndEvents: number;
}

export interface SeoPreflightCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
  critical: boolean;
}

export interface PublicSitePayload {
  settings: SiteSettings;
  stats: ComputedStats;
  articles: PublicArticleSummary[];
  events: EventRecord[];
  students: StudentRecord[];
  structure: ClassOfficerRecord[];
  gallery: GalleryItemRecord[];
  guestbook: GuestbookMessage[];
}

export interface BackupRunRecord {
  timestamp: string;
  dateKey: string;
  scope: 'daily' | 'manual';
  status: 'ok' | 'partial' | 'failed';
  jsonFiles: number;
  mediaIncluded: boolean;
  videosIncluded?: boolean;
  mediaFiles: number;
  mediaBytes: number;
  error?: string;
}

export interface BackupStatusSummary {
  retentionDays: number;
  includeMedia: boolean;
  includeVideos?: boolean;
  availableDates: string[];
  mediaDates: string[];
  latestRun: BackupRunRecord | null;
  history: BackupRunRecord[];
}

export interface AdminDashboardPayload {
  counts: {
    publishedArticles: number;
    draftArticles: number;
    scheduledArticles: number;
    archivedArticles: number;
    upcomingEvents: number;
    pendingGuestbook: number;
    approvedGuestbook: number;
    verifiedStudents: number;
    galleryItems: number;
  };
  recentEdits: Array<{
    id: string;
    title: string;
    type: string;
    updatedAt: string;
    status: string;
  }>;
  articles: ArticleRecord[];
  events: EventRecord[];
  students: StudentRecord[];
  studentsUpdatedAt?: string;
  structure: ClassOfficerRecord[];
  gallery: GalleryItemRecord[];
  guestbook: GuestbookMessage[];
  media: MediaAsset[];
  settings: SiteSettings;
  videoMaxMb?: number;
}

