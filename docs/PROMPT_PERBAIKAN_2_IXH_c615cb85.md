# PROMPT PERBAIKAN 2: IX-H Official Class Website

> Lanjutan dari `PROMPT_FINAL_IXH.md` (Fase 1–5 sudah dikerjakan). File ini berisi **3 fase baru**:
> **A** = bug dan pembersihan sebelum rilis, **B** = perbaikan visual, **C** = berita ala portal + editor TipTap.
> Perintah awal yang disarankan: *"Baca PROMPT_PERBAIKAN_2_IXH.md dan kerjakan Fase A, B, C berurutan."*

Proyek: React 19, TypeScript, Tailwind v4, lucide-react, Express, three.js.

**Aturan kerja**
- Kerjakan **berurutan** (A → B → C). Selesaikan dan verifikasi tiap fase (`npm run lint`, `npm test`, `npm run build`) sebelum lanjut. Satu commit logis per poin.
- Jangan mengubah perilaku fitur lain. Semua teks antarmuka berbahasa Indonesia.
- Fase C besar. Bila perlu, pecah menjadi beberapa commit dan laporkan progres per sub-bagian (C1, C2, ...).

**Baca dulu sebelum mengubah apa pun**
- `src/index.css`, `src/components/ui/ReferencePrimitives.tsx`, `src/components/forms/GuestbookFormCard.tsx`
- `src/components/home/HomePage.tsx`, `src/components/home/HabitsAnd5SSection.tsx`, `src/components/pages/*.tsx`
- `src/components/media/GalleryMarquee.tsx`, `src/components/three/IxhMonument3D.tsx`
- `src/components/layout/SiteShell.tsx`, `src/components/BrandMark.tsx`
- `src/components/pages/NewsArchivePage.tsx`, `src/components/admin/ArticleEditorModal.tsx`, `src/components/admin/AdminCmsApp.tsx`
- `src/lib/types.ts`, `src/lib/cmsLogic.ts`, `src/lib/router.tsx`
- `server.ts`, `server/contentStore.ts`, `server/auth.ts`, `docs/ARCHITECTURE.md`

---

## ATURAN TETAP (dari keputusan pemilik, berlaku di semua fase)

- **Palet tetap:** navy `#17365D` / `#0F2542`, biru `#3978B9` (teks kecil `#245A92`), amber `#F5A31A`, blue-50 `#EAF1F8`. Teks di atas amber wajib navy. Kontras lulus WCAG AA.
- **Tanpa glow di seluruh situs:** tanpa `box-shadow` berwarna/ber-blur besar sebagai cahaya, tanpa `text-shadow`, tanpa `drop-shadow` berwarna, tanpa gradien radial "aura", tanpa warna neon. Bayangan hanya `.ixh-shadow-card` yang netral.
- **Animasi marquee galeri, motto, dan zoom hero berjalan terus tanpa tombol jeda.** Semua animasi statis bila `prefers-reduced-motion: reduce` dan dijeda saat di luar viewport/tab tidak aktif.
- Foto siswa, berita, dan galeri sudah mendapat izin orang tua (tanpa alur persetujuan per foto). Jangan menampilkan data pribadi siswa di luar nama, nomor, peran, dan bio singkat.
- Hanya animasikan `transform` dan `opacity`. CLS ≤ 0.05.

---

## FASE A: Bug dan Pembersihan Sebelum Rilis

### A1. File internal ikut terpublikasi (KRITIS)
- `public/assets/aistudio/PROMPT_FINAL_IXH_*.md` bisa diunduh publik. Pindahkan ke `docs/`.
- Tambahkan tes/skrip (`npm test`) yang **gagal** bila `public/` berisi berkas `.md`, `.zip`, `.env*`, atau `.map` yang tidak disengaja.
- Pastikan `docs/screenshots/`, `docs/*.jpeg`, dan folder `docs/` umumnya tidak ikut ke paket deploy (tambahkan ke `.dockerignore`/aturan deploy bila ada, dan catat di README).

### A2. Data contoh tertanam di kode
Saat ini `getDefaultArticles()` dan data galeri bawaan di `server/contentStore.ts` membuat artikel `art-contoh-ixh-01` dan foto `gal-diskusi-ixh-01` **setiap kali berkas data belum ada**. Karena `content/` ada di `.gitignore`, VPS baru akan menayangkan contoh itu ke publik.
- Buat data contoh **hanya** bila `NODE_ENV !== 'production'` **dan** `SEED_DEMO_CONTENT !== 'false'`. Di production, `getDefaultArticles()` dan galeri bawaan mengembalikan `[]`.
- Pindahkan `public/assets/gallery/diskusi-kelompok-ixh.jpg` ke `public/demo/` dan hapus `dist/demo` pada langkah build production (skrip `postbuild`). Hapus semua rujukan `ogImage` contoh di data production.
- Pastikan UI menangani kondisi kosong dengan rapi: berita kosong (empty state ramah), galeri kosong (marquee disembunyikan), agenda kosong, buku tamu kosong, footer "Berita Terbaru" disembunyikan bila tidak ada artikel, angka statistik bernilai 0 disembunyikan atau diganti teks ajakan.
- Tambah tes: dengan `NODE_ENV=production`, `getDefaultArticles()` dan galeri bawaan kosong.

### A3. Ikon tombol "Kirim Pesan" turun di atas teks
Penyebab: `PillButton` membungkus `children` dalam `<span>` biasa, dan preflight Tailwind membuat SVG berubah menjadi blok sehingga teks pindah baris.
- Di `ReferencePrimitives.tsx`, ubah pembungkus menjadi `<span className="inline-flex items-center gap-2.5">`.
- Periksa SEMUA pemakaian `PillButton` yang berisi ikon (buku tamu beranda, halaman Buku Tamu, dsb.) di lebar 360px dan 1280px.

### A4. Font serif tidak terpakai (Newsreader dan EB Garamond)
Penyebab: `font-[var(--font-newsreader)]` di Tailwind v4 dapat dibaca sebagai `font-weight`, bukan `font-family`. Ada 11 pemakaian (`NewsArchivePage`, `ArticleEditorModal`, `HomePage`, `AboutPage`, `IdentityCard`).
- Ganti seluruhnya dengan utilitas `font-newsreader` / `font-garamond` (variabel sudah di `@theme`).
- Tambah tes/skrip yang gagal bila ditemukan pola `font-[var(--font-` di `src/`.
- Verifikasi `getComputedStyle(...).fontFamily` pada judul dan isi artikel, kutipan, dan kotak motto.

### A5. Marquee galeri dengan foto sedikit
Penyebab: kolom diisi ulang hingga 4 kartu, sehingga 1 foto tampil ±24 kali.
- Marquee aktif **hanya bila ada ≥ 6 foto unik**. Bila 1 foto: tampilkan satu foto besar dengan keterangan. Bila 2–5 foto: grid statis responsif (tanpa marquee).
- Mobile: thumbnail marquee minimal ±140px lebar (2 kolom), bukan kotak mini.
- Server membuat varian WebP saat unggah (lebar 640 dan 1280) bila `sharp` tersedia; marquee dan thumbnail memakai varian 640, lightbox memakai 1280. Bila `sharp` tidak terpasang, pakai gambar asli dan catat di laporan.

### A6. Footer dan tautan publik
- Hapus tautan "Panel Admin" dari footer publik (admin tetap dapat dibuka lewat `/admin`).
- Periksa footer mobile: teks "Anggota" tampak ganda (kemungkinan artefak transisi). Pastikan tidak ada dua elemen tumpang tindih.

---

## FASE B: Perbaikan Visual

### B1. Panel kontrol 3D menutupi monumen
- Pisahkan area kanvas dari panel kontrol: panel berada **di bawah** kanvas (bukan menimpa), tinggi kanvas tetap (desktop ≥ 460px, mobile ≥ 380px).
- Mobile: panel kontrol tersembunyi secara default dengan tombol "Kontrol" yang membukanya; desktop: panel tipis satu baris. Fungsi tombol (Utama/Kompas/32 Bintang, slider susunan, warna, Jeda, reset) tidak berubah.

### B2. Bagian Karakter: grid tidak sejajar dan teks kecil
- Kebiasaan Hebat: grid 4 kolom (7 kartu + kartu penutup). **Gerakan 5S diubah menjadi stepper/garis berurutan** (S1–S5 terhubung konektor tipis; horizontal di desktop, vertikal di mobile), bukan kartu 5 kolom, sehingga tidak bertabrakan dengan grid di atasnya.
- Teks deskripsi minimal 14px (0.875rem); ikon minimal 40px. Mobile (< 400px): 1 kolom.

### B3. Pola judul section terlalu seragam
- Gaya dua-warna ("Kata Biasa + kata berwarna") dipakai maksimal 3 kali per halaman (Monumen, Galeri, Berita); judul lainnya satu warna navy.
- Label kecil di atas judul (eyebrow) tetap, tetapi tanpa ikon di setiap section; variasikan perataan (tengah untuk section pembuka, kiri untuk isi).

### B4. Dua warna oranye tidak serasi
- Kata aksen pada judul di latar terang: ganti `#9A5500` menjadi biru `#245A92` (kontras AA). Amber `#F5A31A` tetap untuk tombol, garis aksen, dan latar pil. Pada latar gelap, aksen tetap amber.
- Perbarui kotak motto di Tentang (navy ↔ biru `#245A92` pada pergantian warna) dan pastikan kontras AA di semua kombinasi.

### B5. Avatar cadangan dan kartu tanpa foto
- Avatar cadangan (siswa/pengurus tanpa foto): lingkaran navy dengan **inisial 1–2 huruf** nama, bukan teks panjang. Wali kelas tanpa foto: ikon topi wisuda.
- Kartu wali kelas di beranda tanpa foto: kartu horizontal ringkas (avatar kiri, nama dan peran kanan), bukan kotak navy kosong setinggi ±245px.
- Pastikan perubahan konsisten di pohon struktur, kartu anggota, dan kartu identitas.

### B6. Logo terlalu kecil
- Logo header: tinggi ≥ 56px (desktop) dan 44px (mobile); footer ≥ 64px. Pakai varian resolusi cukup (WebP 512) agar tulisan "IX-H" terbaca tajam.

### B7. Tipografi berlebihan
- Uppercase + tracking lebar hanya untuk eyebrow section dan tombol. Pil, label formulir, dan label kecil lain: sentence-case dengan tracking ≤ 0.04em.
- Teks mono kecil (tanggal, keterangan): minimal 12px; tanggal di kartu berita boleh memakai sans bertabular-nums.

### B8. Hero
- Overlay foto diganti gradien linear kiri→kanan (navy ±85% → ±25%) sehingga foto sekolah terlihat jelas di sisi kanan. Judul `clamp(2.5rem, 6vw, 5rem)`.
- Mobile: hapus celah kosong antara judul dan paragraf; cadangkan tinggi sesuai jumlah baris motto yang sebenarnya, bukan nilai tetap berlebih.

### B9. Blok formulir Buku Tamu terlalu jenuh
- Ganti latar amber penuh menjadi kartu navy `#0F2542` dengan input putih dan tombol amber (teks navy). Berlaku di beranda dan halaman Buku Tamu.

### B10. Footer renggang
- Rapatkan menjadi 3 kolom padat (merek + tautan cepat, berita terbaru bila ada, kontak). Hilangkan informasi yang sama persis dengan top bar. Kurangi padding vertikal.

### B11. Ritme warna latar beranda
Atur urutan latar berselang-seling agar tidak terpotong-potong:
Hero (foto) → kartu 01–04 (putih) → Monumen 3D (biru-50, kanvas navy) → Tentang (putih) → Statistik (band navy) → Struktur (biru-50) → Karakter (putih) → Galeri (navy) → Berita (putih) → Agenda (biru-50) → Buku Tamu (putih, kartu navy) → Footer (navy).

### B12. Mobile
- Kartu 01–04 menjadi grid 2×2 ringkas (bukan 4 kartu penuh bertumpuk).
- Teks isi minimal 14px di seluruh kartu; target sentuh ≥ 44px.

### B13. Poin kecil
- Pita CTA di Tentang: tombol berdampingan (`flex-row`) di ≥ md, bertumpuk hanya di mobile.
- Statistik Tentang: samakan skala dan baseline nilai ("32", "2024/2027", nama wali kelas); nama panjang memakai ukuran sama dengan angka atau `truncate`.
- Kartu Visi/Misi: `items-start` agar tinggi mengikuti isi, atau samakan tinggi dengan isi yang cukup (tanpa ruang kosong besar).

### B14. Banner halaman dalam seragam
- Tinggi banner 160–200px. Tambah pengaturan opsional foto banner per halaman di settings (`pageBanners`), dengan fallback ke foto hero. Halaman artikel **tidak** memakai banner (lihat Fase C).

---

## FASE C: Berita Ala Portal + Editor TipTap di Panel Admin

Tujuan: admin dapat menulis dan menyunting berita di **kanvas WYSIWYG** (tebal pada kata terpilih, font, ukuran foto, posisi foto, tabel, dan seterusnya), dan halaman berita publik tampil setara portal berita (Detik/Kompas) namun tetap dalam palet dan karakter situs ini.

### C0. Keputusan dan batasan teknis
- Gunakan **TipTap** (open source, lisensi MIT) hanya di **panel admin**, dimuat dengan `React.lazy` sehingga **tidak masuk bundle halaman publik**. Verifikasi bundle: chunk publik tidak boleh bertambah karena TipTap.
- **Verifikasi API dan nama paket pada dokumentasi resmi TipTap sesuai versi yang dipasang** (API v2 dan v3 berbeda; daftar paket di bawah adalah panduan, bukan jaminan). Jangan memakai ekstensi **Pro/berbayar/Cloud** (yang memerlukan token atau akun). Bila suatu alat hanya tersedia di versi berbayar, lewati dan tulis di laporan akhir.
- **Semua alat editor tersedia di HP maupun laptop. Tidak boleh ada alat yang disembunyikan atau dihapus di salah satu perangkat.** Yang berbeda hanya tata letak toolbar (lihat C3), bukan isi fitur.
- Penyimpanan isi berita sebagai **JSON TipTap (ProseMirror)**, bukan HTML mentah.

### C1. Model data dan migrasi
- `ArticleRecord` tambah:
  - `body?: TipTapDoc` (JSON dokumen) dan `bodyVersion?: 2`.
  - `publishedAt` menyimpan **tanggal dan jam** (ISO dengan offset +07:00).
  - `authorName` (penulis), `editorName?`, `photographer?` (kredit foto), `tags: string[]`.
  - `readingMinutes` (dihitung server dari jumlah kata, 200 kata/menit, minimum 1).
- Pertahankan `blocks` lama untuk kompatibilitas. **Migrasi otomatis dan tanpa kehilangan isi:** bila `body` belum ada, konversi `blocks` → dokumen TipTap (paragraph→paragraph, heading→heading, list→bulletList/orderedList, blockquote→blockquote+atribusi, image→image dengan alt/caption/kredit). Saat artikel pertama kali disimpan dari editor baru, tulis `body` dan simpan salinan `blocks` lama agar bisa dipulihkan.
- Pertahankan `status`, `scheduledFor`, `revisions`, `seo`. Revisi baru mencatat penyunting.
- Perbarui `types.ts`, `getDefaultArticles()` (kosong di production, lihat A2), sanitasi `PUT/POST` artikel di `server.ts`, dan tes migrasi (blocks lama → doc → render identik secara isi).

### C2. Editor: seluruh alat TipTap (tanpa pengurangan)
Pasang ekstensi open source berikut (nama paket perkiraan, verifikasi): `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, serta ekstensi untuk underline, link, image, highlight, text-align, text-style, color, font-family, font-size, subscript, superscript, table (+ row, cell, header), task-list, task-item, placeholder, character-count, typography, youtube, code-block-lowlight, horizontal-rule, dropcursor, gapcursor, drag-handle, bubble-menu/floating-menu, serta suggestion (menu "/").

**Teks (inline)**
- Tebal, miring, garis bawah, coret, kode inline, **sorot/highlight dengan beberapa warna**, subskrip, superskrip.
- **Warna teks:** palet preset (navy, biru, amber-ink, hitam, abu, merah, hijau) + pemilih warna bebas (hex). Peringatan non-blokir bila kontras terhadap latar putih di bawah 4.5:1.
- **Font family:** daftar kurasi: Plus Jakarta Sans, Newsreader, EB Garamond, IBM Plex Mono, Georgia, sans-serif sistem. Semua font situs sudah self-host; font sistem sebagai cadangan.
- **Ukuran font:** preset 12, 14, 16, 18, 20, 24, 28, 32, 40, 48 px (disimpan sebagai nilai terbatas, bukan teks bebas).
- **Tinggi baris:** 1.2 / 1.5 / 1.75 / 2.
- **Rata teks:** kiri, tengah, kanan, rata kiri-kanan.
- Bersihkan format (clear formatting).

**Blok**
- Paragraf; judul **H1–H4** (di dalam isi, H1 dirender sebagai `<h2>` bergaya besar agar halaman tetap hanya punya satu `<h1>`, yaitu judul artikel; beri peringatan saat pratinjau bila H1 dipakai).
- Daftar bullet, daftar bernomor (nomor awal dapat diatur), **daftar centang (task list)**.
- Kutipan (blockquote) dengan atribusi, **kode blok** dengan pilihan bahasa, garis pemisah (horizontal rule), baris baru (hard break).
- **Tabel:** sisip (pilih baris×kolom), tambah/hapus baris dan kolom, baris/kolom header, gabung dan pisah sel, hapus tabel.
- **Foto:** unggah dari perangkat, atau pilih dari pustaka media. Pengaturan per foto: teks alternatif (**wajib**), keterangan, kredit, **ukuran** (tarik pegangan atau preset Kecil/Sedang/Besar/Lebar penuh), dan **posisi** (kiri, tengah, kanan, lebar penuh).
  - Ukuran disimpan sebagai **persen lebar** (bukan piksel) agar sama di semua layar. Posisi kiri/kanan membuat teks mengalir di sampingnya hanya pada layar ≥ 640px; di bawah itu foto selalu lebar penuh.
  - Pegangan ukuran memakai pointer events, minimal 28px di layar sentuh.
- **Tautan:** tambah, ubah, hapus; opsi buka di tab baru. Hanya `http`, `https`, `mailto`, `tel`, dan tautan internal.
- **Embed YouTube** (domain `youtube-nocookie.com`, rasio 16:9, responsif).
- Pemindah blok dengan **pegangan seret (drag handle)**; menu `/` untuk menyisipkan blok; pemindah naik/turun lewat keyboard.

**Blok khusus situs (node kustom)**
- **Baca juga:** kartu tautan ke artikel lain (pemilih artikel internal).
- **Kotak info/peringatan/penting** (callout) dengan ikon dan warna palet.
- **Kutipan besar (pull quote)** dengan nama sumber.
- **Lampiran file** (PDF/dokumen dari pustaka media) dengan nama, ukuran, dan tombol unduh. Penting untuk pengumuman.
- **Galeri foto** 2–4 gambar dalam grid.

**Fungsi editor**
- Undo/redo, hitung kata dan karakter, estimasi waktu baca, placeholder, tipografi cerdas (kutip melengkung), bersihkan format saat **tempel dari Word/Google Docs** (buang gaya aneh, pertahankan struktur).
- **Simpan draf otomatis** (debounce ±2 detik ke penyimpanan lokal + endpoint draf), dengan dialog pemulihan bila draf lebih baru ditemukan, dan peringatan saat meninggalkan halaman dengan perubahan belum tersimpan.
- Pintasan keyboard di desktop (Ctrl/Cmd+B, I, U, K, Z, Shift+Z, dsb.).

### C3. Tata letak editor: fitur sama di HP dan laptop
- **Kanvas = tampilan terbit.** Isi editor memakai kelas CSS yang sama dengan halaman publik (`.ixh-prose`) sehingga apa yang terlihat saat menulis sama dengan hasil terbit. Pratinjau memakai komponen `ArticleDetailPage` asli dengan pilihan lebar Desktop / Tablet / Mobile.
- **Desktop/laptop:** toolbar tetap (sticky) di atas kanvas, berkelompok (Teks, Paragraf, Sisip, Tabel, Foto/Media, Lainnya), ditambah menu melayang (bubble menu) saat teks diblok untuk tebal, miring, tautan, sorot, warna.
- **HP/tablet:** **seluruh alat yang sama** berada di toolbar yang dapat digeser horizontal dan **menempel tepat di atas keyboard** (gunakan `visualViewport` agar tidak tertutup keyboard Android/iOS). Menu pilihan (font, ukuran, warna, tabel, pengaturan foto) tampil sebagai **bottom sheet**. Jangan menampilkan bubble menu di layar sentuh (bertabrakan dengan menu pilihan teks bawaan Android).
- Semua tombol: target sentuh ≥ 44px, `aria-label` Indonesia, status aktif terlihat (bukan hanya warna), dapat diakses keyboard di desktop.
- Pastikan kompatibel dengan IME dan keyboard prediksi Android (tidak ada kursor melompat, teks ganda, atau komposisi terputus). Catat di laporan bahwa uji ini perlu dilakukan di perangkat sungguhan.
- Kolom metadata editor (satu layar yang sama di HP dan laptop): judul, slug, ringkasan/lead, kategori, tag, penulis, editor, kredit foto, tanggal dan **jam terbit (WIB)**, jadwal terbit, foto utama (alt, keterangan, kredit), status, dan tab SEO.
- Pemeriksaan sebelum terbit (preflight) diperluas: judul 20–90 karakter, lead terisi, foto utama punya alt, setiap foto isi punya alt, tidak ada tautan rusak/berbahaya, tidak ada H1 di isi, panjang isi minimal wajar.

### C4. Keamanan isi
- Server **memvalidasi dokumen terhadap skema whitelist**: hanya jenis node, mark, dan atribut yang diizinkan; menolak yang tidak dikenal (400 + pesan Indonesia).
- Aturan nilai: URL hanya `http/https/mailto/tel` atau path internal `/uploads/...`; warna harus `#RRGGBB`; font family dan ukuran font hanya dari daftar kurasi; tinggi baris dan lebar foto (persen 10–100) berupa angka valid; sumber gambar hanya dari `/uploads/` atau pustaka media; ID YouTube sesuai regex; ukuran dokumen maksimal ±500 KB.
- **Tidak ada node HTML mentah.** Halaman publik merender JSON lewat **renderer React sendiri**; **dilarang** `dangerouslySetInnerHTML`. Tautan eksternal memakai `rel="noopener noreferrer"`.
- Semua rute artikel tetap memakai sesi admin + CSRF. Tambah tes validator: tolak `javascript:` URL, node tak dikenal, warna/font di luar daftar, gambar dari domain luar, dokumen terlalu besar.

### C5. Halaman artikel publik yang benar-benar bagus
**Tata letak**
- **Tanpa banner besar** di atas. Urutan: breadcrumb kecil (judul panjang dipotong dengan ellipsis) → label kategori → **judul** (serif Newsreader, `clamp(1.9rem, 4.5vw, 2.9rem)`, tebal, tinggi baris 1.15) → **lead/ringkasan** → baris byline → tombol bagikan → foto utama → isi → tag → kotak penulis → bagikan lagi → navigasi → terkait.
- **Byline:** "Penulis: …  ·  Editor: …  ·  Foto: …", dan di bawahnya **hari, tanggal, jam WIB** ("Sabtu, 12 Desember 2026 14.30 WIB") + "N menit baca". Teks minimal 13px (bukan mono kecil). Tampilkan "Diperbarui …" bila berbeda.
- **Tombol bagikan:** WhatsApp (utama), Facebook, X, Telegram, **Salin tautan** (dengan umpan balik "Tersalin"). Di perangkat yang mendukung, tambahkan tombol **Web Share API**. Tautan berbagi memakai URL kanonikal; teks berbagi berisi judul.
- **Foto utama:** lebar penuh kolom, rasio 16:9, sudut membulat sedang (maksimal 16px), tanpa bayangan berwarna; keterangan di bawah dengan kredit (teks ≥ 13px).
- **Tipografi isi** (kelas `.ixh-prose`, juga dipakai kanvas editor): kolom maksimal ±68 karakter (`max-w-[68ch]`) di tengah; ukuran 18px (mobile) dan 19–20px (desktop); tinggi baris 1.75; jarak antarparagraf 1.1em; subjudul H2/H3 dengan jarak atas jelas; **tautan** bergaris bawah berwarna `#245A92`; daftar dan centang rapi; **tabel responsif** (gulir horizontal di dalam pembungkus sendiri, header berlatar blue-50); kode blok berlatar navy `#0F2542` dengan teks terang; kutipan dan kutipan besar bergaya editorial (garis kiri amber tebal 4px, tanpa glow); foto isi mengikuti ukuran/posisi dari editor dengan `figcaption`; embed YouTube 16:9.
- **Baca juga** (kartu) dan **lampiran** tampil sebagai komponen rapi dengan ikon.
- **Daftar isi otomatis** (bila ≥ 4 subjudul) di bagian atas isi pada layar lebar, dapat dilipat; subjudul memiliki jangkar (`id`) dan tautan permanen.
- **Bilah progres baca** tipis 3px amber (`transform: scaleX`), statis bila reduced-motion.
- **Kotak penulis** (nama + peran) dan **tag** yang dapat diklik (`/berita?tag=…`).
- **Artikel terkait:** 3 artikel; utamakan kategori/tag sama, bila kurang lengkapi dengan **berita terbaru**. Plus navigasi **Sebelumnya / Berikutnya**. Bila tidak ada artikel lain, bagian disembunyikan.
- Cetak: gaya cetak sederhana (sembunyikan header, footer, tombol bagikan).
- Berfungsi baik pada lebar 360px sampai 1440px tanpa scroll horizontal pada halaman.

**Arsip berita (`/berita`)**
- **Pagination** 9 artikel per halaman (`?hal=`), dengan Prev/nomor/Next dan `aria-current`. Pencarian, filter jenis, dan kategori yang ada tetap berfungsi dan mereset ke halaman 1. Tambah filter **tag**.
- Kartu artikel: foto, kategori, judul, ringkasan 2 baris, tanggal+jam WIB, waktu baca. Satu artikel unggulan besar di atas; sisanya grid. Bila hanya 1 artikel, jangan menaruh kartu sendirian di tengah grid; tampilkan sebagai kartu unggulan lebar.

### C6. SEO dan berbagi
- JSON-LD `NewsArticle` diperkaya: `image` (array, termasuk ukuran), `author`, `publisher` (dengan `logo`), `datePublished` dan `dateModified` lengkap dengan jam dan offset, `articleSection`, `keywords` (dari tag), `wordCount`, `mainEntityOfPage`.
- Meta OG artikel (`og:type=article`, `article:published_time`, `article:modified_time`, `article:tag`) disuntikkan server per artikel (lanjutan Fase 4 butir 13). Ringkasan meta diambil dari lead, bukan dipotong dari isi.
- Sitemap memuat artikel dengan `lastmod`. Halaman tag boleh `noindex` bila isinya sedikit.

### C7. Performa
- TipTap dan ekstensinya hanya di chunk admin (lazy). Laporkan ukuran chunk admin dan pastikan **chunk publik tidak membesar**.
- Renderer publik ringan (tanpa library editor). Gambar isi memakai `loading="lazy"`, `decoding="async"`, lebar/tinggi atau rasio jelas (tanpa layout shift). Embed YouTube dimuat saat diklik/mendekati viewport (facade).
- Target halaman artikel: LCP foto utama ≤ 2,5 detik di jaringan 4G; CLS ≤ 0.05.

---

## TES YANG HARUS ADA
- Migrasi `blocks` → dokumen TipTap (semua jenis blok lama) dan render ulang.
- Validator dokumen: skema, URL, warna, font, ukuran, sumber gambar, YouTube, ukuran dokumen, penolakan `javascript:`.
- Perhitungan waktu baca, daftar isi otomatis, pemilihan artikel terkait (dengan cadangan berita terbaru).
- `getDefaultArticles()`/galeri kosong di production; larangan `.md/.zip/.env` di `public/`; larangan pola `font-[var(--font-`.
- Logika marquee (1 foto, 2–5 foto, ≥ 6 foto).

## KRITERIA SELESAI
- [ ] **A:** tidak ada berkas internal di `public/`; data contoh tidak muncul di production; ikon tombol sejajar teks; font serif benar-benar terpakai (dicek `computedStyle`); marquee tidak mengulang foto yang sama; footer tanpa "Panel Admin".
- [ ] **B:** panel 3D tidak menutupi monumen; 5S berbentuk stepper; warna aksen judul biru `#245A92`; avatar cadangan berinisial; logo terbaca; hero menampilkan foto di sisi kanan; Buku Tamu berkartu navy; ritme latar berselang-seling; mobile 2×2 dan teks ≥ 14px; **tidak ada glow**.
- [ ] **C:** editor TipTap berisi seluruh alat pada C2 dan **semua alat yang sama tersedia di HP dan laptop**; menulis, membold sebagian kata, mengganti font/ukuran/warna, memasukkan tabel, mengubah ukuran dan posisi foto, serta menyisipkan "Baca juga", callout, lampiran, dan galeri berfungsi; pratinjau memakai komponen publik asli; artikel lama terbuka utuh di editor baru.
- [ ] Artikel publik: tanpa banner, byline lengkap dengan jam WIB, tombol bagikan WhatsApp/Facebook/X/Telegram/Salin tautan, daftar isi otomatis, tipografi nyaman, tabel responsif, terkait + sebelumnya/berikutnya, pagination arsip.
- [ ] Keamanan: tidak ada `dangerouslySetInnerHTML`; semua tes validator lulus.
- [ ] `npm run lint`, `npm test`, `npm run build` lulus.
- [ ] Laporan akhir memuat: file yang diubah, ekstensi TipTap yang dipasang (dan yang dilewati karena berbayar), ukuran chunk admin vs publik, dan hal yang **belum bisa diuji** (keyboard/IME Android, gestur sentuh, tampilan di perangkat sungguhan).
