# Panduan Deployment VPS Linux & Nginx — `ixh-hub.my.id`

## 1. Variabel Lingkungan (`.env`)
Salin `.env.example` menjadi `.env` di server VPS dan **wajib** isi kredensial administrator unik (tidak ada kredensial bawaan/fallback bahkan di mode development; jika kosong, autentikasi admin otomatis dinonaktifkan):
- `SITE_ORIGIN=https://ixh-hub.my.id`
- `ADMIN_USERNAME=<username_admin_unik>` *(bukan `admin-ixh`)*
- `ADMIN_PASSWORD=<kata_sandi_kuat>` *(minimal 12+ karakter acak)*
- `ADMIN_SESSION_SECRET=<string_acak_64_karakter>` *(minimal 32 karakter acak)*
- `BACKUP_RETENTION_DAYS=14` *(opsional, rentang 1–365 hari)*
- `BACKUP_INCLUDE_MEDIA=true` *(opsional, atur `false` bila media `public/uploads/` dicadangkan terpisah)*
- `BACKUP_INCLUDE_VIDEOS=false` *(bawaan `false`: direktori `public/uploads/videos/` dikecualikan dari snapshot otomatis/manual agar cadangan harian tetap ringan)*
- `VIDEO_MAX_MB=50` *(bawaan `50` MB, batas maksimal unggahan berkas video MP4/WebM per item pada `/api/admin/videos`)*
- `OFFSITE_BACKUP_MODE=rsync` *(atau `rclone`, untuk skrip cadangan eksternal)*
- `OFFSITE_RSYNC_DEST=backup@storage.example.com:/srv/backups/ixh` *(atau `OFFSITE_RCLONE_DEST=...`)*

## 2. Build, Dependensi Native `sharp`, & Menjalankan Server (`npm`)
Proyek ini menggunakan `npm` dengan `package-lock.json` tunggal dan paket `sharp` untuk menghasilkan varian gambar WebP (`-640w.webp` dan `-1280w.webp`) secara otomatis saat unggah media:
```bash
npm ci
npm run build
npm start
```
Catatan penting:
- `npm start` memaksa `NODE_ENV=production` melalui `cross-env`, sedangkan `npm run dev` berjalan dalam mode development.
- `sharp` membutuhkan biner `libvips` yang otomatis diunduh untuk Linux x64/arm64 (glibc) saat `npm ci`. Bila server memakai Alpine Linux (`musl`) atau membangun dari source, pastikan paket build (`python3`, `make`, `g++`, `vips-dev` jika perlu) tersedia dan jalankan `npm rebuild sharp`.
- Gunakan `systemd` atau `pm2` untuk menjaga proses `npm start` tetap aktif pada port `3000`.

## 3. Konfigurasi Nginx (Non-WWW Canonical, Batas Upload, & Rate-Limit Login)
- Redirect `www.ixh-hub.my.id` ke `https://ixh-hub.my.id` (301).
- Setel `client_max_body_size 16m;` pada blok `server` untuk gambar/dokumen JSON (`/api/admin/media` & `/api/admin/files`), dan tambahkan blok `location = /api/admin/videos` khusus agar unggahan video MP4/WebM hingga `VIDEO_MAX_MB` (bawaan 50 MB) mengalir langsung (tanpa buffer disk Nginx dan dengan timeout memadai).
- Tambahkan `limit_req_zone` pada `/api/admin/login` di tingkat Nginx sebagai pelapis persistensi lintas-restart di atas pembatasan in-memory aplikasi (5 kali gagal / 15 menit):
```nginx
limit_req_zone $binary_remote_addr zone=ixh_admin_login:10m rate=5r/m;

server {
    listen 443 ssl http2;
    server_name ixh-hub.my.id;

    client_max_body_size 16m;

    location = /api/admin/login {
        limit_req zone=ixh_admin_login burst=5 nodelay;
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location = /api/admin/videos {
        client_max_body_size 55m;
        proxy_request_buffering off;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
> **Catatan:** Jika `VIDEO_MAX_MB` dinaikkan (mis. `100`), naikkan pula `client_max_body_size` pada blok `location = /api/admin/videos` (mis. `105m`) agar Nginx tidak menolak sebelum mencapai aplikasi.
- Aktifkan SSL melalui Certbot (`certbot --nginx -d ixh-hub.my.id -d www.ixh-hub.my.id`) dan aktifkan gzip/brotli serta cache aset statis (`/assets/`).

## 4. Google Search Console
1. Buka Google Search Console dan tambahkan properti **Domain** (`ixh-hub.my.id`) atau **URL Prefix** (`https://ixh-hub.my.id`).
2. Verifikasi kepemilikan domain melalui DNS TXT record atau kode meta tag pada Pengaturan CMS (`/admin`).
3. Kirimkan `https://ixh-hub.my.id/sitemap.xml` pada menu Sitemaps.
4. Gunakan **URL Inspection** secara manual untuk memeriksa halaman baru. Catatan: pengiriman sitemap dan inspeksi tidak menjamin pengindeksan otomatis; Google menilai kualitas dan relevansi konten secara independen.

## 5. Cadangan Otomatis, Off-Site Sync, & Prosedur Pemulihan (Restore)
Sistem menyimpan cadangan harian dan manual di direktori privat `content/.backup/` (tidak dapat diakses publik via HTTP):
- `content/.backup/content/YYYY-MM-DD/` — salinan seluruh berkas JSON terkelola (`site/`, `articles/`, `events/`, `students/`, `structure/`, `gallery/`, `guestbook/`, `media/`) beserta berkas `.backup-manifest.json` (`version: 2`, `complete: true`) yang hanya ditulis setelah seluruh staging selesai.
- `content/.backup/media/YYYY-MM-DD/` — salinan media unggahan pengguna (`public/uploads/`), kecuali `BACKUP_INCLUDE_MEDIA=false`. Secara bawaan (`BACKUP_INCLUDE_VIDEOS=false`), subdirektori `public/uploads/videos/` **tidak disalin** ke snapshot agar disk VPS tidak penuh; saat `restoreBackupSnapshot()` dijalankan dari snapshot tanpa video, direktori `public/uploads/videos/` yang ada di server tetap dipertahankan dan tidak dihapus.
- **Cadangan manual berkas video:** Salin folder `public/uploads/videos/` secara berkala memakai `rsync` terpisah atau jalankan `BACKUP_INCLUDE_VIDEOS=true` bila kapasitas penyimpanan VPS memadai:
  ```bash
  rsync -avz /srv/ixh-website/public/uploads/videos/ backup@storage.example.com:/srv/backups/ixh-videos/
  ```
- `content/.backup/backup-log.json` — riwayat status (`ok` atau `failed`), timestamp, jumlah berkas, `mediaIncluded`, `videosIncluded`, ukuran media, dan error apabila ada kegagalan. Snapshot gagal tidak pernah menggantikan snapshot valid sebelumnya.

Admin juga dapat memantau status cadangan, menjalankan cadangan manual (termasuk opsi menyertakan video), membersihkan berkas orphan (`POST /api/admin/media/cleanup`), serta memulihkan snapshot terverifikasi melalui **Panel Admin → Pengaturan Situs → Cadangan Data** (`POST /api/admin/backups/restore` dengan autentikasi admin dan CSRF token).

### Sinkronisasi Off-Site Otomatis (`scripts/offsite-backup.sh`)
Gunakan skrip `scripts/offsite-backup.sh` untuk menyalin `content/` (termasuk snapshot `.backup/`) dan `public/uploads/` ke server/bucket terpisah tanpa menyimpan kredensial di repositori.

1. Isi variabel destinasi & kredensial di `.env` VPS (atau environment systemd):
   - Mode `rsync`: `OFFSITE_BACKUP_MODE=rsync`, `OFFSITE_RSYNC_DEST=backup@host:/srv/backups/ixh`, `OFFSITE_RSYNC_SSH_KEY=/root/.ssh/ixh_backup_ed25519`
   - Mode `rclone`: `OFFSITE_BACKUP_MODE=rclone`, `OFFSITE_RCLONE_DEST=remote-s3:ixh-backups/prod`, `OFFSITE_RCLONE_CONFIG=/etc/rclone/ixh.conf`
2. Uji terlebih dahulu tanpa menulis data ke tujuan:
```bash
chmod +x scripts/offsite-backup.sh
OFFSITE_DRY_RUN=true ./scripts/offsite-backup.sh
```
3. Jadwalkan eksekusi harian melalui `cron` (contoh pukul 02.30 WIB) atau `systemd` timer:
```cron
30 2 * * * /srv/ixh-website/scripts/offsite-backup.sh >> /var/log/ixh-offsite-backup.log 2>&1
```
Contoh `systemd` unit (`/etc/systemd/system/ixh-offsite-backup.service` & `.timer`):
```ini
[Unit]
Description=IX-H Off-site Content & Media Backup

[Service]
Type=oneshot
WorkingDirectory=/srv/ixh-website
ExecStart=/srv/ixh-website/scripts/offsite-backup.sh
```
```ini
[Unit]
Description=Run IX-H Off-site Backup Daily

[Timer]
OnCalendar=*-*-* 02:30:00
Persistent=true

[Install]
WantedBy=timers.target
```

### Kebijakan Keamanan & Langkah Pemulihan Teruji
1. **Validasi & Staging:** Sebelum menyentuh data aktif, sistem memeriksa manifest (`.backup-manifest.json`), menolak symlink/nama berkas berbahaya/path traversal, memvalidasi seluruh JSON dan skema data, lalu menata ulang berkas di direktori staging sementara.
2. **Snapshot Keselamatan & Rollback Otomatis:** Sistem membuat snapshot keselamatan dari kondisi aktif (`content/` dan `public/uploads/`) sebelum commit. Jika salah satu tahap gagal, rollback otomatis mengembalikan kondisi sebelumnya.
3. **Pembersihan Terkendali:** Berkas JSON terkelola yang belum ada saat snapshot diambil dibersihkan agar tidak tersisa sebagai data usang, sedangkan data runtime seperti `content/articles/drafts.json` dan direktori `content/.backup/` tetap dipertahankan.
4. **Verifikasi Hasil Cadangan Off-Site & Pemulihan Bencana:**
   - Secara berkala (misalnya bulanan), unduh cadangan off-site ke direktori uji terpisah (`/tmp/ixh-restore-verify/`) lalu uji validitas manifest & integritas JSON + gambar:
```bash
rsync -avz backup@host:/srv/backups/ixh/content/ /tmp/ixh-restore-verify/content/
rsync -avz backup@host:/srv/backups/ixh/uploads/ /tmp/ixh-restore-verify/uploads/
CONTENT_ROOT=/tmp/ixh-restore-verify/content UPLOAD_ROOT=/tmp/ixh-restore-verify/uploads \
  npx tsx -e "import { contentStore } from './server/contentStore'; console.log(contentStore.getBackupStatus());"
```
5. **Pemulihan via CLI (opsional saat server dihentikan):**
```bash
npx tsx -e "import { contentStore } from './server/contentStore'; console.log(contentStore.restoreBackupSnapshot('YYYY-MM-DD'));"
```
6. Untuk rollback kode aplikasi, kembalikan commit rilis sebelumnya, jalankan `npm ci && npm run build`, lalu muat ulang layanan Node.js.
