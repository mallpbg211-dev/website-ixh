# Situs Resmi Kelas IX-H SMPN 1 Bojongsari

Portal resmi kelas IX-H SMPN 1 Bojongsari (SPENSARI) periode akademik 2024/2027. Berisi profil kelas, monumen lambang 3D interaktif, pohon struktur kelas, kartu identitas siswa dan pengurus, galeri foto, arsip berita dan agenda, serta buku tamu dengan moderasi admin.

## Teknologi Utama

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, shadcn/ui (Radix Dialog, AlertDialog, Tabs), Motion, Lucide Icons, Three.js
- **Backend & CMS:** Express (Node.js), penyimpanan konten JSON atomic dengan backup manifest v2 + restore rollback otomatis, autentikasi sesi admin HMAC + CSRF
- **Performa & Keamanan:** Font lokal `@fontsource`, gambar responsif WebP/AVIF, kompresi gzip, header keamanan Helmet CSP, dan rate-limiting endpoint login serta buku tamu

## Persiapan & Instalasi

1. Pasang dependensi (gunakan `npm` dengan `package-lock.json` resmi proyek):

```bash
npm ci
```

2. Salin berkas contoh variabel lingkungan dan isi nilai rahasia Anda:

```bash
cp .env.example .env
```

Isi variabel berikut pada `.env` (wajib diubah sebelum menjalankan mode produksi):

- `PORT`: Port server HTTP (default `3000`)
- `SITE_ORIGIN`: URL kanonikal situs publik (misalnya `https://ixh-hub.my.id`)
- `ADMIN_USERNAME`: Username administrator CMS
- `ADMIN_PASSWORD`: Kata sandi administrator yang kuat
- `ADMIN_SESSION_SECRET`: String acak minimal 32 karakter untuk tanda tangan sesi
- `BACKUP_RETENTION_DAYS`: Jumlah hari penyimpanan snapshot cadangan otomatis (default `14`, rentang `1–365`)
- `BACKUP_INCLUDE_MEDIA`: Sertakan salinan `public/uploads/` pada cadangan otomatis (`true` secara default)

## Perintah Pengembangan

```bash
# Jalankan server dev + Vite middleware di port 3000
npm run dev

# Periksa tipe TypeScript
npm run lint

# Jalankan seluruh unit test
npm test

# Jalankan pengujian end-to-end Playwright (menggunakan store sementara terisolasi)
npm run test:e2e
```

## Build & Deploy Produksi

1. Bangun berkas frontend ke direktori `dist/`:

```bash
npm run build
```

2. Jalankan server dalam mode produksi:

```bash
NODE_ENV=production npm start
```

Catatan produksi:
- Pada `NODE_ENV=production`, kredensial admin wajib valid dan `ADMIN_SESSION_SECRET` minimal 32 karakter (tidak boleh memakai nilai contoh). Jika belum lengkap, autentikasi admin otomatis dinonaktifkan sampai variabel lingkungan diisi dengan benar.
- Konten contoh (artikel dan galeri demo) hanya dibuat otomatis pada mode development (`NODE_ENV !== 'production'`). Anda juga dapat mematikannya di development dengan `SEED_DEMO_CONTENT=false`.
- Script `postbuild` otomatis menghapus `dist/demo` agar media contoh tidak ikut terpublikasi ke produksi.
- Saat deploy (Docker/rsync/hosting statis), kecualikan direktori `docs/`, `public/demo/`, `content/`, `public/uploads/`, dan berkas `.env*` (lihat `.dockerignore`). Data konten lokal (`content/`) dan unggahan pengguna (`public/uploads/`) dicadangkan secara atomic di `content/.backup/content/YYYY-MM-DD/` dan `content/.backup/media/YYYY-MM-DD/` sesuai retensi yang dikonfigurasi (panduan pemulihan tersedia di `docs/DEPLOYMENT.md`).

## Tangkapan Layar

Tangkapan layar tampilan situs tersimpan di direktori `docs/screenshots/`:

- `docs/screenshots/beranda-desktop.png` — Beranda (desktop)
- `docs/screenshots/beranda-mobile.png` — Beranda (mobile)
- `docs/screenshots/tentang-kami.png` — Halaman Tentang Kami
- `docs/screenshots/struktur-kelas.png` — Halaman Struktur Kelas
- `docs/screenshots/galeri-foto.png` — Halaman Galeri Foto
- `docs/screenshots/berita-artikel.png` — Halaman Berita & Pengumuman
- `docs/screenshots/buku-tamu.png` — Halaman Buku Tamu

Tangkapan layar fitur Panel Admin (`/admin`) tersimpan di direktori yang sama:

- `docs/screenshots/admin-login.png` — Halaman Login Panel Admin
- `docs/screenshots/admin-dashboard.png` — Dashboard Editorial & Ringkasan Statistik
- `docs/screenshots/admin-berita.png` — Manajemen Berita & Pengumuman
- `docs/screenshots/admin-editor-artikel.png` — Editor Artikel TipTap (WYSIWYG)
- `docs/screenshots/admin-agenda.png` — Manajemen Agenda & Acara
- `docs/screenshots/admin-siswa.png` — Direktori 32 Siswa (Grid Kartu Ringkas & Unggah Massal)
- `docs/screenshots/admin-struktur.png` — Manajemen Struktur Kelas
- `docs/screenshots/admin-galeri.png` — Manajemen Galeri & Pustaka Media
- `docs/screenshots/admin-buku-tamu.png` — Moderasi Buku Tamu
- `docs/screenshots/admin-seo.png` — SEO & Search Console
- `docs/screenshots/admin-pengaturan.png` — Pengaturan Situs Berkelompok & Cadangan Data
- `docs/screenshots/admin-mobile-drawer.png` — Drawer Navigasi Admin Mobile (`390×844`)
