# Arsitektur Teknis — IX-H Official Class Website

## Ringkasan Sistem
- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 (berbasis token desain Referensi & Palet A IX-H).
- **Backend / CMS API**: Express + TypeScript (`server.ts`) yang melayani API publik, antrean moderasi Buku Tamu, unggahan media tervalidasi *magic-bytes*, autentikasi admin tunggal dengan sesi cookie HTTP-only HMAC-SHA256 + CSRF token, serta pembuatan dinamis `/sitemap.xml` dan `/robots.txt`.
- **Penyimpanan Konten**: Berkas JSON terstruktur di direktori `content/` (`site/settings.json`, `articles/`, `events/`, `students/`, `structure/`, `gallery/`, `guestbook/`, `media/`) yang ramah Git tanpa ketergantungan basis data eksternal.

## Sistem Tipografi & Palet (PRD v1.3)
- **Palet**: Navy `#17365D`, Blue `#3978B9`, Amber `#F5A31A` (teks di atas amber wajib navy), Blue-50 `#EAF1F8`, Slate `#334155`.
- **Tipografi**:
  - `Plus Jakarta Sans` (400–800): judul utama, navigasi, tombol, kartu, statistik, dan teks isi.
  - `EB Garamond`: kotak kutipan motto kelas.
  - `Newsreader`: judul dan isi artikel editorial pada halaman `/berita/:slug` dan artikel unggulan.
  - `IBM Plex Mono`: tanggal, kode kategori, dan metadata arsip.

## Keamanan
- Rute `/admin` dan `/api/admin/*` mengirimkan header `X-Robots-Tag: noindex, nofollow`.
- Autentikasi admin tunggal diverifikasi di sisi server (`server/auth.ts`) menggunakan perbandingan `crypto.timingSafeEqual`.
- Unggahan gambar memverifikasi *magic bytes* (JPEG/PNG/WebP) dan membatasi ukuran maksimal 5 MB.
- Buku tamu menerapkan *honeypot*, validasi panjang input, pembatasan laju permintaan per IP, serta moderasi wajib sebelum tampil ke publik.
