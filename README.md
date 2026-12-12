# Situs Resmi Kelas IX-H SMPN 1 Bojongsari

Portal resmi kelas IX-H SMPN 1 Bojongsari (SPENSARI) periode akademik 2024/2027. Berisi profil kelas, monumen lambang 3D interaktif, pohon struktur kelas, kartu identitas siswa dan pengurus, galeri foto, arsip berita dan agenda, serta buku tamu dengan moderasi admin.

## Teknologi Utama

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Three.js
- **Backend & CMS:** Express (Node.js), penyimpanan konten JSON atomic dengan backup harian otomatis, autentikasi sesi admin HMAC + CSRF
- **Performa & Keamanan:** Font lokal `@fontsource`, gambar responsif WebP/AVIF, kompresi gzip, header keamanan Helmet CSP, dan rate-limiting endpoint login serta buku tamu

## Persiapan & Instalasi

1. Pasang dependensi:

```bash
npm install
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

## Perintah Pengembangan

```bash
# Jalankan server dev + Vite middleware di port 3000
npm run dev

# Periksa tipe TypeScript
npm run lint

# Jalankan seluruh unit test
npm test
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
- Server akan berhenti otomatis saat startup apabila kredensial admin atau `ADMIN_SESSION_SECRET` belum dikonfigurasi, terlalu pendek (< 32 karakter), atau masih memakai nilai contoh dari `.env.example`.
- Data konten lokal (`content/`) dan unggahan pengguna (`public/uploads/`) otomatis dikecualikan dari git (`.gitignore`) dan disimpan secara atomic dengan backup harian otomatis di `content/.backup/` (maksimal 14 hari terakhir).

## Tangkapan Layar

Tangkapan layar tampilan situs tersimpan di direktori `docs/screenshots/`:

- `docs/screenshots/beranda-desktop.png` — Beranda (desktop)
- `docs/screenshots/beranda-mobile.png` — Beranda (mobile)
- `docs/screenshots/tentang-kami.png` — Halaman Tentang Kami
- `docs/screenshots/struktur-kelas.png` — Halaman Struktur Kelas
- `docs/screenshots/galeri-foto.png` — Halaman Galeri Foto
- `docs/screenshots/berita-artikel.png` — Halaman Berita & Pengumuman
- `docs/screenshots/buku-tamu.png` — Halaman Buku Tamu
