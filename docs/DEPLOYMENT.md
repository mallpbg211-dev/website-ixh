# Panduan Deployment VPS Linux & Nginx — `ixh-hub.my.id`

## 1. Variabel Lingkungan (`.env`)
Salin `.env.example` menjadi `.env` di server VPS dan ubah kredensial bawaan:
- `SITE_ORIGIN=https://ixh-hub.my.id`
- `ADMIN_USERNAME=<username_admin_unik>`
- `ADMIN_PASSWORD=<kata_sandi_kuat>`
- `ADMIN_SESSION_SECRET=<string_acak_64_karakter>`

## 2. Build & Menjalankan Server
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

## 5. Cadangan & Rollback
- Cadangkan direktori `content/` dan `public/uploads/` secara berkala ke repositori Git privat atau arsip terenkripsi.
- Untuk rollback, kembalikan commit rilis sebelumnya, jalankan `npm run build`, dan muat ulang layanan Node.js.
