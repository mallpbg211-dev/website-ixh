# Instruksi Penambahan Fitur Website IX-H

Dokumen ini berisi tiga penambahan fitur: (A) Video di Galeri/Dokumentasi (dengan efek rekaman untuk kategori Random), (B) peta lokasi serta tombol bagikan, dan (C) bagian Media Sosial untuk Instagram dan TikTok. Kerjakan hanya yang tertulis di sini.

## 0. Aturan sebelum mulai

1. Baca source code terbaru dari awal. Periksa `package.json`, struktur `server/`, `src/lib/cmsLogic.ts`, `server/contentStore.ts`, komponen admin, dan komponen publik yang sudah ada.
2. Gunakan pola yang sudah ada (validasi di `cmsLogic.ts`, penyimpanan di `contentStore`, AlertDialog hapus, tab pengaturan, tema warna navy-amber). Jangan membuat sistem dialog, toast, atau form kedua.
3. Sebelum mengubah file, jelaskan rencana singkat dan file yang akan disentuh. Kerjakan bertahap per bagian (A, lalu B, lalu C).
4. Jangan menghapus fitur, mengurangi efek visual, atau mengubah identitas desain IX-H. Prinsip tetap **Feature-First, Performance-Aware**, tanpa mode tampilan berbeda berdasarkan kelas perangkat.
5. Jangan menyatakan test lulus jika belum dijalankan.

---

## A. Video di Galeri/Dokumentasi (dua sumber: YouTube dan unggah langsung)

Video menjadi bagian dari **Galeri/Dokumentasi**, bukan menu terpisah. Di panel admin, saat menambah item galeri, admin memilih jenis **Foto** atau **Video**. Untuk video, admin memilih salah satu dari dua sumber: **Tautan YouTube** atau **Unggah file langsung**. Gunakan satu komponen tampilan dan satu komponen efek rekaman untuk kedua sumber, jangan menduplikasi.

### A1. Data dan validasi

1. Periksa model data galeri yang sudah ada (tipe, validasi di `cmsLogic.ts`, penyimpanan di `contentStore`, payload publik). Perluas model tersebut, jangan membuat koleksi terpisah.
2. Tambahkan field `mediaType` dengan nilai `photo` atau `video`. Data galeri lama otomatis dianggap `photo` tanpa migrasi yang merusak, dan alur foto yang ada tidak boleh berubah.
3. Untuk `video`, tambahkan field: `videoSource` (`youtube` atau `upload`), `videoCategory`, dan `recordedDate`, serta memakai field judul, deskripsi, status, dan urutan yang sudah ada pada galeri. `videoCategory` bernilai salah satu dari `random`, `profil`, `kegiatan`, `lainnya`. Kategori foto yang sudah ada tidak diubah.
4. Jika `videoSource === 'youtube'`: field `youtubeId`. Admin menempel URL YouTube (`youtube.com/watch`, `youtu.be`, `youtube.com/shorts`). Server mengekstrak ID dan memvalidasi hanya dengan pola 11 karakter `[A-Za-z0-9_-]`. Tolak host selain YouTube.
5. Jika `videoSource === 'upload'`: field `videoUrl`, `posterUrl`, `videoMime`, dan `videoSize`. `videoUrl` dan `posterUrl` wajib berupa path lokal di bawah folder unggahan yang ditentukan server (misalnya `/uploads/videos/...`), bukan URL eksternal sembarang.
6. Kedua sumber bersifat saling eksklusif: item tidak boleh memuat `youtubeId` dan `videoUrl` sekaligus.
7. Pastikan perubahan model ini tercakup mekanisme backup dan restore yang sudah ada (lihat A7), dan ikuti pola konkurensi dan respons error yang dipakai galeri.

### A2. Admin

1. Pada form tambah/ubah item galeri, tambahkan pilihan jenis **Foto / Video**. Jika Foto, alur dan field yang ada tidak berubah.
2. Jika Video, tampilkan pilihan sumber **Tautan YouTube** atau **Unggah file**, lalu isian kategori video (random, profil, kegiatan, lainnya), tanggal rekam, judul, deskripsi, dan status draf/terbit.
   - Sumber YouTube: kolom tempel tautan dan pratinjau thumbnail.
   - Sumber unggah: pemilih file (mp4 atau webm), tampilkan batas ukuran dan format yang diterima, indikator progres unggah (misalnya memakai `XMLHttpRequest`), dan tombol batal. Setelah file dipilih, ambil satu frame di browser sebagai poster otomatis (lewat canvas) dengan opsi mengganti poster lewat unggah gambar.
3. Tampilkan petunjuk singkat di admin: YouTube cocok untuk video panjang, unggah langsung cocok untuk klip pendek; sarankan mengompres video (misalnya H.264, maksimal 720p) sebelum diunggah. Server **tidak** melakukan transkoding.
4. Sebelum video dapat diterbitkan (kedua sumber), admin wajib mencentang pernyataan bahwa semua orang yang tampil di video sudah setuju videonya ditampilkan. Admin harus bisa menurunkan video menjadi draf dengan cepat.
5. Gunakan pola daftar, urut, dan hapus (AlertDialog) yang sudah dipakai galeri.

### A3. Tampilan publik

1. Video tampil di halaman **Galeri/Dokumentasi**, bukan di bagian lain. Marquee galeri di beranda tetap hanya memuat foto.
2. Tambahkan filter jenis **Semua | Foto | Video** tanpa merusak filter kategori foto yang sudah ada. Untuk video, tampilkan juga badge kategori (Random, Profil, Kegiatan, Lainnya).
3. Kartu video menampilkan thumbnail atau poster dengan ikon putar. Pemutar baru dimuat setelah kartu diklik, tanpa memuat apa pun di awal.
   - YouTube: iframe dari domain `youtube-nocookie.com`.
   - Unggah langsung: elemen `<video controls playsinline preload="none">` dengan `poster`.
4. Pilih tempat pemutar yang paling konsisten dengan pola lightbox yang ada (di kartu atau di lightbox), dan jelaskan pilihannya di rencana. Pastikan dapat dioperasikan dengan keyboard.
5. Jangan memutar otomatis tanpa interaksi pengguna.

### A4. Efek rekaman (hanya video dengan `videoCategory === 'random'`, kedua sumber)

1. Buat satu komponen overlay efek rekaman: indikator **● REC** berkedip saat video diputar, label tanggal rekam ala camcorder dari `recordedDate`, **timecode** berjalan, pojok bingkai viewfinder, film grain halus, dan vignette tipis.
2. Overlay hanya dirender bila `mediaType === 'video'` dan `videoCategory === 'random'`. Kategori lain (profil, kegiatan, lainnya) dan foto tidak boleh memakainya, dan tidak ada pengaturan admin yang mengaktifkannya untuk kategori lain. Video kategori lain tetap memakai pemutar biasa tanpa memuat API tambahan.
3. Timecode dan status pemutar diambil lewat adapter per sumber yang memberikan antarmuka yang sama (posisi putar dan status memutar/dijeda/buffering/selesai):
   - **YouTube:** memakai YouTube IFrame API. Muat script secara malas (lazy), hanya sekali, dan hanya ketika video kategori `random` diklik. Baca posisi putar (`getCurrentTime`) secara berkala saat memutar.
   - **Unggah langsung:** memakai event bawaan elemen video (`timeupdate`, `play`, `pause`, `waiting`, `ended`), tanpa script tambahan.
4. Tampilkan timecode dalam format `HH:MM:SS` dan terjemahkan status ke label: memutar → **● REC** (berkedip), dijeda → **PAUSE**, buffering → indikator singkat, selesai → **STOP**. Bersihkan timer dan instance pemutar saat komponen dilepas atau video diganti.
5. Jika script IFrame API gagal dimuat (misalnya diblokir ad-blocker atau offline), pemutar tetap berfungsi dan overlay menampilkan REC serta tanggal tanpa timecode, tanpa error di halaman.
6. Overlay memakai `pointer-events: none` sehingga tidak menghalangi kontrol pemutar.
7. Hormati `prefers-reduced-motion`: kedipan dimatikan dan grain dibuat statis.
8. Efek harus ringan (CSS/SVG), tidak mengurangi fitur lain, dan konsisten dengan identitas IX-H.

### A5. Unggah langsung (sisi server)

1. Buat endpoint unggah video khusus, terpisah dari jalur media gambar yang memakai JSON base64. Pengecekan sesi admin dan CSRF (mengikuti mekanisme yang sudah ada) harus berjalan **sebelum** body dibaca. Batasi laju unggahan.
2. Terima body secara streaming ke berkas sementara dengan penghitung byte, dan hentikan serta hapus berkas sementara begitu melewati batas. Utamakan pendekatan tanpa dependency baru; jika perlu dependency, pilih yang kecil dan terpercaya serta jelaskan alasannya.
3. Format yang diterima hanya `mp4` dan `webm`. Validasi isi berkas dengan magic bytes (mp4: penanda `ftyp` pada byte 4-8; webm: header EBML `1A 45 DF A3`), jangan mempercayai `Content-Type` atau ekstensi dari klien.
4. Batas ukuran default 50 MB, dapat diubah lewat variabel lingkungan (misalnya `VIDEO_MAX_MB`) dan ditampilkan di admin.
5. Simpan di folder khusus (misalnya `public/uploads/videos/`) dengan nama acak. Berkas parsial atau gagal tidak boleh tertinggal.
6. Sajikan dengan `Content-Type` yang benar, `X-Content-Type-Options: nosniff`, dan dukungan **Range request** (respons 206) agar video dapat digeser, termasuk saat berjalan di belakang Nginx.
7. Poster disimpan lewat jalur media gambar yang sudah ada.
8. Saat item video unggahan dihapus, hapus juga berkas video dan posternya hanya jika tidak dipakai item lain.
9. Dokumentasikan di `docs/DEPLOYMENT.md`: `client_max_body_size` yang lebih besar hanya untuk lokasi unggah video (bukan global), serta pengaturan timeout.

### A6. Keamanan dan CSP

1. Izinkan hanya yang benar-benar diperlukan: `frame-src` untuk `https://www.youtube-nocookie.com`, `script-src` untuk host script IFrame API YouTube, dan `media-src 'self'` bila belum tercakup kebijakan yang ada. Verifikasi host yang dibutuhkan lewat pengujian di browser, dan jangan menambah host lain atau membuka `script-src` secara luas.
2. Pastikan domain thumbnail YouTube diizinkan oleh `img-src` yang ada, atau tambahkan sebatas yang diperlukan.
3. Jelaskan di laporan akhir perubahan CSP yang dilakukan beserta alasannya.
4. Perbarui tes header keamanan.

### A7. Backup dan penyimpanan

1. Berkas video unggahan **tidak** ikut backup secara default karena ukurannya. Sediakan opsi (variabel lingkungan atau pengaturan) untuk menyertakannya, dan dokumentasikan cara menyalin folder video secara manual di `docs/DEPLOYMENT.md`.
2. Pastikan fitur **restore** tidak menghapus folder video ketika video tidak ikut backup (proses restore saat ini membersihkan file usang, jadi folder video harus dikecualikan secara eksplisit). Tambahkan tes untuk hal ini.
3. Data item video (JSON) tetap ikut backup dan restore seperti data galeri lainnya.

### A8. Pengujian

- Unit test: ekstraksi dan validasi ID YouTube (valid dan tidak valid), validasi `videoCategory`, dan validasi bahwa `videoUrl` hanya path lokal yang diizinkan.
- Test kompatibilitas: data galeri lama (tanpa `mediaType`) tetap tampil sebagai foto dan alur unggah foto tidak berubah.
- Test unggah: magic bytes valid dan tidak valid, penghentian saat melewati batas ukuran, permintaan tanpa login ditolak sebelum body dibaca, dan berkas sementara dibersihkan saat gagal.
- Test Range request (206) pada berkas video.
- Test restore tidak menghapus folder video, dan penghapusan item menghapus berkas hanya bila tidak dipakai item lain.
- Unit test: pemformat timecode dan pemetaan status pemutar ke label (REC, PAUSE, STOP) untuk kedua adapter.
- Test bahwa overlay dan pemuatan IFrame API hanya terjadi pada video kategori `random`, serta fallback saat script API gagal dimuat.
- Test filter Semua | Foto | Video di halaman galeri.
- E2E: admin menambah video lewat YouTube dan lewat unggah file, menerbitkan, tampil di galeri publik, lalu menghapus lewat AlertDialog.

---

## B. Peta lokasi dan tombol bagikan

### B1. Peta lokasi

1. Tambahkan field `mapsUrl` pada Pengaturan Situs (validasi: hanya `https`, host Google Maps atau `maps.app.goo.gl`).
2. Tampilkan tombol **Buka di Google Maps** pada bagian kontak di footer dan halaman terkait. Gunakan tautan keluar saja, bukan embed iframe, agar tidak menambah beban halaman dan tidak mengubah CSP. Jika embed peta diinginkan, jelaskan dampaknya dan minta persetujuan dulu.

### B2. Tombol bagikan

1. Tambahkan tombol **Bagikan** pada detail berita, foto galeri (termasuk lightbox), dan video.
2. Gunakan Web Share API bila tersedia (`navigator.share`). Fallback: **Salin tautan** dan **WhatsApp** (`wa.me`). Tautan yang dibagikan memakai URL kanonis absolut dari `SITE_ORIGIN`.
3. Umpan balik "Tautan disalin" ditampilkan secara inline. Jangan membuat sistem toast kedua dan jangan menambah dependency baru.
4. Pastikan dapat dioperasikan dengan keyboard, punya label yang jelas, dan tidak menambah script pelacak.

### B3. Pengujian

- Validasi `mapsUrl` (valid, tidak valid, bukan https).
- Test perilaku tombol bagikan: dengan dan tanpa Web Share API, serta fallback salin tautan.

---

## C. Media Sosial (Instagram dan TikTok)

Referensi tampilan: bagian "Media Sosial" pada website kelas lain, berupa kartu lebar yang menampilkan tangkapan layar profil akun beserta tombol untuk membukanya. Pada website IX-H hanya ada **Instagram dan TikTok**, tanpa Spotify atau platform lain. Admin cukup mengunggah satu screenshot per platform, tanpa mengisi avatar, bio, jumlah pengikut, atau sorotan satu per satu. Jangan menyalin desain atau merek situs referensi; adaptasikan ke identitas IX-H.

### C1. Data

Tambahkan di Pengaturan Situs (pada kelompok sosial yang sudah ada), untuk masing-masing platform:

1. `enabled`.
2. `profileUrl`: hanya `https`, host harus sesuai platform (`instagram.com` untuk Instagram; `tiktok.com` atau `vm.tiktok.com` untuk TikTok).
3. `screenshotUrl`: satu gambar yang diunggah lewat jalur media yang sudah ada, memakai validasi format (JPG, PNG, WebP) dan batas ukuran yang berlaku untuk unggahan gambar.
4. `altText` (opsional). Jika kosong, isi otomatis dengan teks seperti "Tangkapan layar profil Instagram kelas IX-H".
5. `screenshotUpdatedAt`: diisi otomatis saat gambar diganti, dan ditampilkan sebagai label kecil seperti "Tangkapan layar per Des 2026" agar pengunjung tahu ini cuplikan, bukan feed langsung.
6. Pastikan field baru lolos validasi dan sanitasi payload publik, serta tercakup backup/restore yang sudah ada.

### C2. Tampilan publik

1. Tambahkan section **Media Sosial** di beranda. Pilih posisi yang menjaga alur beranda tetap rapi dan jelaskan pilihan posisinya di rencana.
2. Dua kartu sejajar di desktop. Di mobile berupa carousel horizontal yang dapat digeser (scroll-snap) seperti referensi.
3. Setiap kartu menampilkan label platform (ikon dan nama), screenshot dengan rasio yang dijaga dan atribut lebar/tinggi agar tidak menggeser layout, label tanggal, serta tombol **Buka Instagram** atau **Ikuti di TikTok**. Seluruh kartu juga dapat diklik.
4. Tautan membuka tab baru dengan `rel="noopener noreferrer"`. Gambar dimuat malas (lazy).
5. Gunakan komponen efek yang sudah ada (misalnya SpotlightCard/Reveal) agar konsisten dengan desain IX-H. Hormati `prefers-reduced-motion`. Jangan menambah dependency.
6. Jika platform dinonaktifkan atau belum ada screenshot, kartu itu disembunyikan. Jika keduanya kosong, seluruh section disembunyikan tanpa error.

### C3. Batasan dan privasi

1. Tidak ada embed, tidak ada script pihak ketiga, tidak ada token/API, dan tidak ada scraping. Karena itu tidak ada perubahan CSP untuk bagian ini.
2. Screenshot disimpan lokal lewat jalur media yang sudah ada, bukan hotlink.
3. Tampilkan peringatan singkat di admin: potong (crop) bagian yang memuat informasi pribadi sebelum mengunggah (nomor telepon, notifikasi, pesan pribadi, daftar pengikut atau akun siswa), dan hanya gunakan akun resmi kelas.

### C4. Admin

1. Tambahkan tab **Media Sosial** pada Pengaturan: untuk tiap platform ada saklar aktif, isian tautan profil, unggah screenshot memakai komponen unggah yang ada dengan pratinjau kartu langsung, dan tombol ganti atau hapus (hapus memakai AlertDialog).
2. Ikuti pola form dan penyimpanan yang sudah dipakai di tab pengaturan lain.

### C5. Pengujian

- Validasi URL dan host per platform, serta validasi tipe dan ukuran gambar.
- Test bahwa kartu atau section tersembunyi saat nonaktif atau kosong.
- E2E: admin mengisi tautan dan mengunggah screenshot, lalu kartu tampil di publik dan tautannya benar.

---

## D. Kriteria penerimaan dan laporan

- Build produksi, type check, lint, dan test dijalankan dan hasil sebenarnya dilaporkan.
- Video di galeri dengan kategori `random` menampilkan efek rekaman dengan timecode sinkron dan label PAUSE; kategori video lain dan foto tidak.
- Perubahan CSP terbatas pada `frame-src` YouTube-nocookie, host script IFrame API yang diperlukan, dan `media-src` untuk video lokal bila diperlukan, serta dijelaskan di laporan.
- Data galeri lama tetap berfungsi, dan backup serta restore tetap berfungsi dengan data video dan field media sosial baru; restore tidak menghapus berkas video unggahan.
- Section Media Sosial tampil tanpa script pihak ketiga dan tanpa perubahan CSP.
- Tidak ada dependency baru kecuali benar-benar dibutuhkan dan dijelaskan alasannya.
- Laporan akhir berisi: perubahan dan file utama, perintah pengujian beserta hasilnya, risiko atau sisa pekerjaan, dan catatan deployment (misalnya field pengaturan baru).
