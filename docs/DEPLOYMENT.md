# Panduan Deployment VPS Linux & Nginx — `ixh-hub.my.id`

## 1. Variabel Lingkungan (`.env`)
Salin `.env.example` menjadi `.env` di server VPS dan ubah kredensial bawaan:
- `SITE_ORIGIN=https://ixh-hub.my.id`
- `ADMIN_USERNAME=<username_admin_unik>`
- `ADMIN_PASSWORD=<kata_sandi_kuat>`
- `ADMIN_SESSION_SECRET=<string_acak_64_karakter>`
- `BACKUP_RETENTION_DAYS=14` *(opsional, rentang 1–365 hari)*
- `BACKUP_INCLUDE_MEDIA=true` *(opsional, atur `false` bila media `public/uploads/` dicadangkan terpisah)*

## 2. Build & Menjalankan Server (npm + `package-lock.json`)
Proyek ini distandardisasi menggunakan `npm` dengan `package-lock.json` tunggal untuk instalasi deterministik di lokal, CI, dan VPS:
```bash
npm ci
npm run build
NODE_ENV=production npm start
```
Gunakan `systemd` atau `pm2` untuk menjaga proses `tsx server.ts` tetap aktif pada port `3000`.

## 3. Konfigurasi Nginx (Non-WWW Canonical + HTTPS)
- Redirect `www.ixh-hub.my.id` ke `https://ixh-hub.my.id` (301).
- Proxy ke `http://127.0.0.1:3000` dengan header `X-Forwarded-For` dan `X-Forwarded-Proto`.
- Aktifkan SSL melalui Certbot (`certbot --nginx -d ixh-hub.my.id -d www.ixh-hub.my.id`).
- Aktifkan kompresi gzip/brotli dan cache asset statis (`/assets/`).

## 4. Google Search Console
1. Buka Google Search Console dan tambahkan properti **Domain** (`ixh-hub.my.id`) atau **URL Prefix** (`https://ixh-hub.my.id`).
2. Verifikasi kepemilikan domain melalui DNS TXT record atau kode meta tag pada Pengaturan CMS (`/admin`).
3. Kirimkan `https://ixh-hub.my.id/sitemap.xml` pada menu Sitemaps.
4. Gunakan **URL Inspection** secara manual untuk memeriksa halaman baru. Catatan: pengiriman sitemap dan inspeksi tidak menjamin pengindeksan otomatis; Google menilai kualitas dan relevansi konten secara independen.

## 5. Cadangan Otomatis & Prosedur Pemulihan (Restore)
Sistem menyimpan cadangan harian dan manual di direktori privat `content/.backup/` (tidak dapat diakses publik via HTTP):
- `content/.backup/content/YYYY-MM-DD/` — salinan seluruh berkas JSON terkelola (`site/`, `articles/`, `events/`, `students/`, `structure/`, `gallery/`, `guestbook/`, `media/`) beserta berkas `.backup-manifest.json` (`version: 2`, `complete: true`) yang hanya ditulis setelah seluruh staging selesai.
- `content/.backup/media/YYYY-MM-DD/` — salinan media unggahan pengguna (`public/uploads/`), kecuali `BACKUP_INCLUDE_MEDIA=false` (yang otomatis mencatat `mediaIncluded: false` dan membersihkan folder media tanggal tersebut agar tidak menyesatkan).
- `content/.backup/backup-log.json` — riwayat status (`ok` atau `failed`), timestamp, jumlah berkas, `mediaIncluded`, ukuran media, dan error apabila ada kegagalan. Snapshot gagal tidak pernah menggantikan snapshot valid sebelumnya.

Admin juga dapat memantau status cadangan, menjalankan cadangan manual, serta memulihkan snapshot terverifikasi melalui **Panel Admin → Pengaturan Situs → Cadangan Data** (`POST /api/admin/backups/restore` dengan autentikasi admin dan CSRF token).

### Kebijakan Keamanan & Langkah Pemulihan Teruji
1. **Validasi & Staging:** Sebelum menyentuh data aktif, sistem memeriksa manifest (`.backup-manifest.json`), menolak symlink/nama berkas berbahaya/path traversal, memvalidasi seluruh JSON dan skema data, lalu menata ulang berkas di direktori staging sementara.
2. **Snapshot Keselamatan & Rollback Otomatis:** Sistem membuat snapshot keselamatan dari kondisi aktif (`content/` dan `public/uploads/`) sebelum commit. Jika salah satu tahap gagal, rollback otomatis mengembalikan kondisi sebelumnya.
3. **Pembersihan Terkendali:** Berkas JSON terkelola yang belum ada saat snapshot diambil dibersihkan agar tidak tersisa sebagai data usang, sedangkan data runtime seperti `content/articles/drafts.json` dan direktori `content/.backup/` tetap dipertahankan.
4. **Pemulihan via CLI (opsional saat server dihentikan):**
```bash
npx tsx -e "import { contentStore } from './server/contentStore'; console.log(contentStore.restoreBackupSnapshot('YYYY-MM-DD'));"
```
5. **Salin cadangan ke penyimpanan eksternal (off-site)** secara berkala (`tar -czf backup-ixh.tar.gz content/ public/uploads/` atau `rsync`) ke server terpisah / arsip terenkripsi.
6. Untuk rollback kode aplikasi, kembalikan commit rilis sebelumnya, jalankan `npm ci && npm run build`, lalu muat ulang layanan Node.js.

