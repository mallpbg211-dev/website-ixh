-- 0001_initial_schema.sql
-- Skema awal Cloudflare D1 (SQLite) untuk portal resmi kelas IX-H SMPN 1 Bojongsari.
-- Sumber model data: src/lib/types.ts, src/lib/cmsLogic.ts, server/contentStore.ts, server/auth.ts.

-- 1. Pengaturan situs (singleton row: id = 'default')
CREATE TABLE IF NOT EXISTS site_settings (
  id TEXT PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  site_origin TEXT NOT NULL CHECK (length(trim(site_origin)) > 0),
  class_name TEXT NOT NULL CHECK (length(trim(class_name)) > 0),
  tagline TEXT NOT NULL DEFAULT '',
  tagline_id TEXT NOT NULL DEFAULT '',
  school_name TEXT NOT NULL CHECK (length(trim(school_name)) > 0),
  school_short_name TEXT NOT NULL DEFAULT '',
  school_address TEXT NOT NULL DEFAULT '',
  school_phone TEXT NOT NULL DEFAULT '',
  school_email TEXT NOT NULL DEFAULT '',
  class_email TEXT NOT NULL DEFAULT '',
  homeroom_teacher TEXT NOT NULL DEFAULT '',
  academic_period TEXT NOT NULL DEFAULT '',
  student_count INTEGER NOT NULL DEFAULT 32 CHECK (student_count BETWEEN 1 AND 100),
  class_start_date TEXT,
  motto_animation_enabled INTEGER NOT NULL DEFAULT 1 CHECK (motto_animation_enabled IN (0, 1)),
  instagram_handle TEXT NOT NULL DEFAULT '',
  instagram_url TEXT NOT NULL DEFAULT '',
  tiktok_handle TEXT NOT NULL DEFAULT '',
  tiktok_url TEXT NOT NULL DEFAULT '',
  hero_eyebrow TEXT NOT NULL DEFAULT '',
  hero_title_line1 TEXT NOT NULL DEFAULT '',
  hero_title_line2 TEXT NOT NULL DEFAULT '',
  hero_intro TEXT NOT NULL DEFAULT '',
  hero_slides_json TEXT NOT NULL DEFAULT '[]',
  about_heading_lead TEXT NOT NULL DEFAULT '',
  about_heading_highlight TEXT NOT NULL DEFAULT '',
  about_intro TEXT NOT NULL DEFAULT '',
  vision TEXT NOT NULL DEFAULT '',
  mission_json TEXT NOT NULL DEFAULT '[]',
  values_json TEXT NOT NULL DEFAULT '[]',
  cta_banner_text TEXT NOT NULL DEFAULT '',
  copy_approved INTEGER NOT NULL DEFAULT 0 CHECK (copy_approved IN (0, 1)),
  search_console_verification_code TEXT,
  search_console_connected INTEGER NOT NULL DEFAULT 0 CHECK (search_console_connected IN (0, 1)),
  page_banners_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);

-- 2. Artikel berita & pengumuman
-- Catatan: referensi ke MediaAsset (/uploads/...) disimpan sebagai URL di kolom gambar maupun di dalam
-- body_json/blocks_json/seo_json, dan referensi "readAlso" antarartikel berada di dalam body_json,
-- sehingga tidak memakai foreign key ke media_assets.
CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  kind TEXT NOT NULL DEFAULT 'berita' CHECK (kind IN ('berita', 'pengumuman')),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
  slug TEXT NOT NULL UNIQUE CHECK (length(trim(slug)) > 0),
  excerpt TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Kegiatan Sekolah',
  author TEXT NOT NULL DEFAULT 'Tim Redaksi IX-H',
  author_name TEXT,
  editor_name TEXT,
  photographer TEXT,
  tags_json TEXT NOT NULL DEFAULT '[]',
  reading_minutes INTEGER NOT NULL DEFAULT 1 CHECK (reading_minutes >= 1),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'review', 'scheduled', 'published', 'archived')),
  published_at TEXT NOT NULL,
  scheduled_for TEXT,
  updated_at TEXT NOT NULL,
  featured INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  featured_image TEXT NOT NULL DEFAULT '',
  featured_image_alt TEXT NOT NULL DEFAULT '',
  featured_image_caption TEXT NOT NULL DEFAULT '',
  featured_image_credit TEXT NOT NULL DEFAULT '',
  blocks_json TEXT NOT NULL DEFAULT '[]',
  body_json TEXT,
  body_version INTEGER CHECK (body_version IS NULL OR body_version = 2),
  legacy_blocks_backup_json TEXT,
  seo_json TEXT NOT NULL DEFAULT '{}',
  revisions_json TEXT NOT NULL DEFAULT '[]'
);

CREATE INDEX IF NOT EXISTS idx_articles_status_published_at
  ON articles (status, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_articles_scheduled_for
  ON articles (status, scheduled_for)
  WHERE status = 'scheduled';

CREATE INDEX IF NOT EXISTS idx_articles_kind_status_published
  ON articles (kind, status, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_articles_featured_status
  ON articles (featured, status, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_articles_updated_at
  ON articles (updated_at DESC);

-- 3. Autosave draf artikel (menggantikan content/articles/drafts.json)
CREATE TABLE IF NOT EXISTS article_drafts (
  draft_key TEXT PRIMARY KEY CHECK (length(draft_key) BETWEEN 1 AND 64 AND draft_key NOT GLOB '*[^a-zA-Z0-9_-]*'),
  article_json TEXT NOT NULL,
  saved_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_article_drafts_saved_at
  ON article_drafts (saved_at DESC);

-- 4. Agenda & acara kelas
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
  slug TEXT NOT NULL UNIQUE CHECK (length(trim(slug)) > 0),
  description TEXT NOT NULL DEFAULT '',
  venue TEXT NOT NULL DEFAULT 'SMPN 1 Bojongsari',
  organizer TEXT NOT NULL DEFAULT 'Kelas IX-H',
  start_date TEXT NOT NULL,
  end_date TEXT,
  event_status TEXT NOT NULL DEFAULT 'scheduled' CHECK (event_status IN ('scheduled', 'completed', 'cancelled', 'postponed')),
  publish_status TEXT NOT NULL DEFAULT 'draft' CHECK (publish_status IN ('draft', 'published', 'archived')),
  featured_image TEXT NOT NULL DEFAULT '',
  featured_image_alt TEXT NOT NULL DEFAULT '',
  report_url TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_publish_start
  ON events (publish_status, start_date ASC);

CREATE INDEX IF NOT EXISTS idx_events_event_status
  ON events (event_status, start_date ASC);

CREATE INDEX IF NOT EXISTS idx_events_updated_at
  ON events (updated_at DESC);

-- 5. Direktori 32 siswa kelas IX-H (slot tetap student-01 s.d. student-32)
-- Catatan: CHECK + UNIQUE menjamin setiap baris memakai format student-01..student-32 yang valid,
-- sedangkan kelengkapan 32 slot dijaga oleh seed idempoten terpisah & normalisasi di lapisan aplikasi.
CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY CHECK (length(id) = 10 AND id GLOB 'student-[0-3][0-9]' AND id != 'student-00' AND substr(id, 9, 2) <= '32'),
  number INTEGER NOT NULL UNIQUE CHECK (number BETWEEN 1 AND 32),
  name TEXT NOT NULL DEFAULT '',
  role_label TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  photo_url TEXT NOT NULL DEFAULT '',
  photo_alt TEXT NOT NULL DEFAULT '',
  instagram_handle TEXT NOT NULL DEFAULT '',
  hide_photo INTEGER NOT NULL DEFAULT 0 CHECK (hide_photo IN (0, 1)),
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
  updated_at TEXT NOT NULL,
  CHECK (id = (CASE WHEN number < 10 THEN 'student-0' || number ELSE 'student-' || number END)),
  CHECK (published = 0 OR length(trim(name)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_students_published_number
  ON students (published, number ASC);

-- 6. Metadata domain untuk optimistic locking (menggantikan students/meta.json)
CREATE TABLE IF NOT EXISTS domain_meta (
  domain TEXT PRIMARY KEY CHECK (length(trim(domain)) > 0),
  updated_at TEXT NOT NULL
);

-- 7. Struktur organisasi & pengurus kelas (pohon berakar Wali Kelas + tautan opsional ke siswa)
CREATE TABLE IF NOT EXISTS class_officers (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  is_homeroom INTEGER NOT NULL DEFAULT 0 CHECK (is_homeroom IN (0, 1)),
  parent_id TEXT REFERENCES class_officers(id) ON DELETE SET NULL,
  student_id TEXT UNIQUE REFERENCES students(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 1 CHECK (sort_order >= 0),
  photo_url TEXT NOT NULL DEFAULT '',
  photo_alt TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
  CHECK (parent_id IS NULL OR (length(trim(parent_id)) > 0 AND parent_id != id)),
  CHECK (student_id IS NULL OR (length(student_id) = 10 AND student_id GLOB 'student-[0-3][0-9]' AND student_id != 'student-00' AND substr(student_id, 9, 2) <= '32')),
  CHECK (is_homeroom = 0 OR (parent_id IS NULL AND student_id IS NULL)),
  CHECK (published = 0 OR length(trim(name)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_class_officers_single_homeroom
  ON class_officers (is_homeroom)
  WHERE is_homeroom = 1;

CREATE INDEX IF NOT EXISTS idx_class_officers_published_order
  ON class_officers (published, sort_order ASC);

CREATE INDEX IF NOT EXISTS idx_class_officers_parent_id
  ON class_officers (parent_id);

-- 8. Galeri foto kelas
CREATE TABLE IF NOT EXISTS gallery_items (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  title TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  date_taken TEXT,
  credit TEXT NOT NULL DEFAULT 'Dokumentasi IX-H',
  image_url TEXT NOT NULL CHECK (length(trim(image_url)) > 0),
  thumb_url TEXT,
  large_url TEXT,
  image_alt TEXT NOT NULL DEFAULT '',
  featured INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_gallery_published_created
  ON gallery_items (published, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gallery_category_published
  ON gallery_items (category, published, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gallery_featured_published
  ON gallery_items (featured, published, created_at DESC);

-- 9. Pesan buku tamu dengan moderasi admin
CREATE TABLE IF NOT EXISTS guestbook_messages (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  sender_name TEXT NOT NULL CHECK (length(trim(sender_name)) BETWEEN 2 AND 80),
  sender_role TEXT NOT NULL DEFAULT 'Pengunjung' CHECK (length(sender_role) <= 60),
  message TEXT NOT NULL CHECK (length(trim(message)) BETWEEN 10 AND 600),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL,
  moderated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_guestbook_status_created
  ON guestbook_messages (status, created_at DESC);

-- 10. Katalog aset media & lampiran dokumen (file biner disimpan di R2, metadata di D1)
CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  filename TEXT NOT NULL CHECK (length(trim(filename)) > 0),
  storage_key TEXT NOT NULL UNIQUE CHECK (length(trim(storage_key)) > 0),
  url TEXT NOT NULL UNIQUE CHECK (length(trim(url)) > 0),
  thumb_url TEXT,
  large_url TEXT,
  kind TEXT NOT NULL DEFAULT 'image' CHECK (kind IN ('image', 'file')),
  mime_type TEXT NOT NULL CHECK (length(trim(mime_type)) > 0),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  alt_text TEXT NOT NULL DEFAULT '',
  credit TEXT NOT NULL DEFAULT '',
  uploaded_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_media_kind_uploaded
  ON media_assets (kind, uploaded_at DESC);

CREATE INDEX IF NOT EXISTS idx_media_thumb_url
  ON media_assets (thumb_url);

CREATE INDEX IF NOT EXISTS idx_media_large_url
  ON media_assets (large_url);

-- 11. Sesi admin persisten (hanya menyimpan ID sesi, username, CSRF token, dan masa berlaku; tanpa password/secret)
CREATE TABLE IF NOT EXISTS admin_sessions (
  sid TEXT PRIMARY KEY CHECK (length(trim(sid)) > 0),
  username TEXT NOT NULL CHECK (length(trim(username)) > 0),
  csrf_token TEXT NOT NULL CHECK (length(trim(csrf_token)) > 0),
  expires_at INTEGER NOT NULL CHECK (expires_at > created_at),
  created_at INTEGER NOT NULL CHECK (created_at > 0)
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires_at
  ON admin_sessions (expires_at ASC);

-- 12. Pembatasan laju permintaan (rate limiting) terdistribusi untuk login & buku tamu
CREATE TABLE IF NOT EXISTS rate_limits (
  rate_key TEXT PRIMARY KEY CHECK (length(trim(rate_key)) > 0),
  scope TEXT NOT NULL CHECK (scope IN ('login', 'guestbook')),
  timestamps_json TEXT NOT NULL DEFAULT '[]',
  updated_at INTEGER NOT NULL CHECK (updated_at > 0)
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_scope_updated
  ON rate_limits (scope, updated_at ASC);
