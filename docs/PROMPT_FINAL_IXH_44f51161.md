# PROMPT FINAL: Perbaikan dan Fitur Baru IX-H Official Class Website

> Berikan file ini ke AI pengembang (Claude Code, Cursor, dll.) bersama source code proyek.
> Perintah awal yang disarankan: *"Baca PROMPT_FINAL_IXH.md ini dan kerjakan semua fase secara berurutan."*

Kamu mengerjakan proyek **IX-H Official Class Website** (React 19, TypeScript, Tailwind v4, lucide-react, Express, three.js).

**Aturan kerja**
- Kerjakan dalam **5 FASE berurutan**. Selesaikan dan verifikasi tiap fase (`npm run lint`, `npm test`) sebelum lanjut.
- Satu commit logis per poin. Jangan mengubah perilaku fitur lain.
- Semua teks antarmuka berbahasa Indonesia.

**Baca dulu sebelum mengubah apa pun**
- `src/components/pages/` (`StructurePage`, `StudentsPage`, `GalleryPage`, `AboutPage`)
- `src/components/home/HomePage.tsx`, `src/components/media/GalleryLightbox.tsx`
- `src/components/ui/ReferencePrimitives.tsx`, `src/components/BrandMark.tsx` (SafeImage)
- `src/components/layout/SiteShell.tsx`, `src/components/three/IxhMonument3D.tsx`
- `src/lib/types.ts`, `src/lib/cmsLogic.ts`, `src/lib/router.tsx`, `src/index.css`
- `server.ts`, `server/auth.ts`, `server/contentStore.ts`
- `src/components/admin/AdminCmsApp.tsx`, `docs/ARCHITECTURE.md`

---

## KEPUTUSAN PEMILIK (berlaku untuk semua fase)

### Foto dan privasi
- Foto siswa, berita, dan galeri **sudah diizinkan orang tua seluruh siswa**. Foto **tampil secara default**; tidak ada alur persetujuan per foto.
- Hapus `consentApproved` dari `GalleryItemRecord` (types, server, admin UI, filter publik).
- Di `StudentRecord`, ganti `consentApproved` dengan `hidePhoto: boolean` (default `false`) sebagai saklar darurat berlabel **"Sembunyikan foto (bila ada keberatan)"**. Migrasikan data lama.
- **Jangan** menampilkan NIS, tanggal lahir, alamat, telepon, atau data pribadi lain. Alt text foto cukup nama + peran, tanpa deskripsi fisik.
- Siswa tetap perlu `published` dicentang admin dan nama terisi sebelum tampil.

### Larangan glow (seluruh situs)
- Tanpa `box-shadow` berwarna atau ber-blur besar sebagai cahaya.
- Tanpa `text-shadow`, tanpa `drop-shadow` berwarna, tanpa outline/ring berpendar.
- Tanpa gradien radial "aura", tanpa pulsing glow, tanpa border gradien neon, tanpa warna neon.
- Hover/fokus cukup lewat perubahan warna, border, atau geser kecil. Fokus keyboard = outline solid 2px.
- Bayangan hanya `.ixh-shadow-card` yang netral.

### Palet (tetap)
| Peran | Warna |
|---|---|
| Navy | `#17365D` / `#0F2542` |
| Biru | `#3978B9` (teks kecil: `#245A92`) |
| Amber | `#F5A31A` (teks amber di latar terang: `#9A5500`) |
| Blue-50 | `#EAF1F8` |

Teks di atas amber wajib navy. Kontras lulus WCAG AA.

### Animasi berjalan terus
- Marquee galeri, animasi motto, dan zoom pelan foto hero berputar **tanpa henti** dan **tanpa tombol jeda/putar yang terlihat**.
- Pengecualian hanya dua: `prefers-reduced-motion: reduce` (semua animasi statis) dan efisiensi (jeda otomatis saat elemen di luar viewport atau tab tidak aktif).

---

## ARAH VISUAL (referensi: web kelas bergaya "dark glass", dipakai TERBATAS)

Ambil komposisi dan nuansa saja. **Jangan** menyalin teks, foto, logo, atau nama situs referensi.

- Tema gelap `ixh-night` (kelas/token di `src/index.css`): latar gradien **linear** navy `#0F2542` → `#17365D` (tanpa radial).
- Kartu: bg putih 6–8%, border putih 12%, radius 24–28px, tanpa bayangan berwarna. Blur maksimal 8px atau tanpa blur; sediakan fallback solid navy.
- Judul section: kapital tebal, tracking lebar, putih, garis pendek amber di bawahnya (48px × 3px).
- `ixh-night` **hanya** untuk `/anggota`, `/galeri`, dan section galeri di beranda. `/struktur` dan halaman lain tetap tema terang.
- Hero beranda: judul besar dan tebal (`clamp` ~3rem sampai 8rem, uppercase) di atas foto dengan overlay navy yang sudah ada.

---

## FASE 1: Kartu Identitas, Pohon Struktur, Halaman Anggota

### Struktur organisasi (7 orang)
Wali Kelas (1) → Ketua Kelas (1) → Wakil Ketua (1) → di bawah Wakil: Sekretaris 1, Sekretaris 2, Bendahara 1, Bendahara 2.
Hierarki harus bisa diubah dari admin, jangan di-hardcode.

### Model data
- `ClassOfficerRecord`: tambah `parentId?: string` (kosong = anak langsung wali kelas; wali kelas = root) dan `studentId?: string` (opsional, tautan ke `StudentRecord` agar nomor, foto, bio diambil dari satu sumber; wali kelas tanpa `studentId`).
- `StudentRecord`: tambah `instagramHandle?: string` (opsional, **kosong default**, hanya tampil bila diisi). Validasi `^@?[A-Za-z0-9._]{1,30}$`, tautan `https://instagram.com/<handle>`, `rel="noopener noreferrer"`.
- Perbarui `types.ts`, `getDefaultStructure()`, serta sanitasi `PUT /api/admin/structure` dan `PUT /api/admin/students`. Server menyimpan field satu per satu, jadi field baru **harus** ditambahkan di sana.
- Validasi server (400 + pesan Indonesia):
  - `parentId` merujuk id yang ada, bukan diri sendiri, tanpa siklus, hanya satu root (`isHomeroom`).
  - `studentId` berformat `student-01`..`student-32` dan tidak dipakai dua pengurus.
- Data lama tanpa `parentId` tetap jalan. Jangan mengisi nama palsu ke `content/`.
- Panel admin: dropdown "Atasan", dropdown "Tautkan ke siswa", urutan antar saudara, pratinjau pohon kecil, kolom opsional Instagram. Pertahankan pola fetch + `X-CSRF-Token`.

### Pohon struktur (`/struktur`, TEMA TERANG)
- Komponen rekursif `OrgTree` / `OrgNode`. Fungsi `buildTree(structure)` di `cmsLogic.ts` agar bisa dites (parent hilang, siklus, urutan `order`).
- **Desktop (≥1024px):** bagan atas-ke-bawah, garis penghubung kurva/siku SVG dihitung dari posisi node (`ResizeObserver`; hitung ulang saat resize dan setelah font termuat). Barisan terbawah (4 node) harus muat di 1280px tanpa scroll horizontal.
- **Mobile:** pohon vertikal dengan garis rel di kiri dan cabang menjorok, tanpa scroll horizontal.
- **Node** = `<button>` (target sentuh ≥ 44px), kartu putih datar, border tipis `#17365D` 15%, radius 20–24px, foto bulat 56–72px, nama, peran. Pembeda peran hanya lewat pil peran:
  - Wali Kelas: pil amber (teks navy) di latar blue-50
  - Ketua: pil navy (teks putih)
  - Wakil: pil `#245A92` (teks putih)
  - Sekretaris/Bendahara: pil blue-50 (teks navy)
- Hover/fokus: border jadi navy, kartu naik 2px. Garis penghubung navy 2px, titik simpul amber solid kecil. **Tanpa glow.**
- Animasi: garis "tergambar" (`stroke-dashoffset`) saat masuk viewport, node muncul bertahap 60–80ms per tingkat.
- Pertahankan empty state bila belum ada pengurus.

### Kartu identitas (`src/components/ui/IdentityCard.tsx` dan `IdentityCardDialog.tsx`)
- Potret ~5:8.
- **Depan:** pita navy atas dengan `logo-ix-h-lambang-putih` dan lubang lanyard, foto, nama (Plus Jakarta Sans extrabold), pil peran amber (teks navy), nomor mono "No. 07 / 32", footer mono "IX-H · SMPN 1 Bojongsari · 2024/2027" (ambil dari settings, jangan hardcode). Wali kelas: "Wali Kelas" sebagai pengganti nomor.
- **Belakang:** bio lengkap + motto kelas (EB Garamond), tombol "Balik kartu" (flip 3D CSS).
- Foto tampil bila `photoUrl` ada dan `hidePhoto` false; selain itu fallback `EducatorEmblemSvg`.
- **Dialog:** `role="dialog"` `aria-modal`, fokus terkunci lalu kembali ke pemicu, Esc menutup, klik latar menutup, scroll body dikunci, Sebelumnya/Berikutnya + panah keyboard antar kartu di daftar yang tampil. Ikuti pola `GalleryLightbox`.
- **Deep link** lewat query (`?kartu=student-07` atau `?kartu=<officerId>`). Tombol Back menutup dialog; id tak dikenal diabaikan tenang.
- Lazy-load dialog (`React.lazy`).

### Halaman Anggota (`/anggota`, TEMA `ixh-night`)
- Kartu kaca: foto **bulat** 96–112px dengan ring solid (amber untuk yang punya peran pengurus, biru untuk lainnya), nomor "#07" mono, nama, peran, dan handle Instagram bila ada. Seluruh kartu = `<button>` pembuka dialog kartu identitas.
- Pagination: tombol "Prev", nomor halaman, "Next" (`aria-current`, target ≥ 44px). **8 kartu per halaman di desktop (4×2), 6 di mobile (2×3)**; mobile boleh geser horizontal antar halaman.
- Pencarian dan filter yang ada tetap jalan dan mengembalikan ke halaman 1. Halaman aktif di query (`?hal=2`).
- Animasi masuk bertahap; hover tilt halus hanya untuk `pointer:fine`.

---

## FASE 2: Galeri "Foto Berjalan ke Atas"

Berlaku di section galeri beranda **dan** halaman `/galeri` (tema `ixh-night`).

- Komponen `src/components/media/GalleryMarquee.tsx`: beberapa kolom foto vertikal yang berjalan **terus ke atas tanpa henti**. Kecepatan tiap kolom berbeda (mis. 38s, 52s, 44s) dan offset awal berbeda. Desktop 3–4 kolom, tablet 3, mobile 2. Tinggi area tetap (520–640px), tepi atas dan bawah memudar dengan `mask-image` linear.
- **Loop mulus:** gandakan isi kolom (salinan kedua `aria-hidden="true"`, `tabindex=-1`), animasikan `translateY(0 → -50%)` dengan CSS keyframes `linear infinite`, hanya `transform` + `will-change`. Bila foto sedikit, ulangi hingga mengisi tinggi area. Bagi foto ke kolom secara bergilir.
- **Tanpa tombol jeda/putar.** Hover atau fokus keyboard menjeda animasi sementara (tanpa tampilan tambahan) agar foto bisa diklik dengan tenang. Klik/Enter membuka `GalleryLightbox` (index mengacu ke daftar asli, bukan salinan).
- `prefers-reduced-motion`: tampilkan grid statis, tanpa animasi.
- Performa: `loading="lazy"`, `decoding="async"`, `aspect-ratio` jelas (tanpa layout shift); jeda otomatis saat di luar viewport dan saat tab tidak aktif. Maksimal ~24 gambar unik di marquee beranda.
- Di `/galeri`, **setelah** marquee tampilkan grid berhalaman 2 baris: kartu foto radius 20–24px, border putih 10%, hover zoom kecil, filter kategori, Prev/nomor/Next, `?hal=`. Klik foto membuka lightbox. Galeri kosong: pakai empty state yang ada.

---

## FASE 3: Keamanan, Privasi, Data

1. **Kredensial admin.** `server/auth.ts`: hapus kredensial default. Di `NODE_ENV=production`, server **harus berhenti** dengan pesan jelas bila `ADMIN_USERNAME`, `ADMIN_PASSWORD`, atau `ADMIN_SESSION_SECRET` kosong, masih bernilai contoh dari `.env.example`, atau secret kurang dari 32 karakter. Di dev boleh fallback dengan peringatan.
2. **Rate-limit login.** `/api/admin/login`: maksimal 5 gagal per IP per 15 menit, balas 429 + `Retry-After`. Bersihkan `Map` rate-limit (juga guestbook) secara berkala. Batasi pesan buku tamu berstatus pending (mis. 200). Logout wajib CSRF.
3. **Penyimpanan atomic.** `server/contentStore.ts`: tulis JSON secara atomic (`.tmp` lalu `rename`). Bila file ada tapi gagal di-parse, **jangan** menimpanya dengan default: simpan salinan `.corrupt-<timestamp>`, lempar error, hentikan penyimpanan. Tambah backup harian otomatis ke `content/.backup/` (simpan 14 terakhir).
4. **Filter privasi publik.** `/api/public/site`: siswa dikirim bila `published` dan nama terisi. Bila `hidePhoto` true, kosongkan `photoUrl` dan `photoAlt` di payload (bukan hanya disembunyikan di UI). Pengurus yang bertaut `studentId` mengikuti `hidePhoto` siswa itu. Galeri dikirim bila `published`.
5. **Validasi skema ketat** untuk `PUT /api/admin/settings`, artikel (status enum, `publishedAt` tanggal valid, `blocks` bertipe jelas), event (`startDate` valid, slug unik), dan semua URL (hanya `http/https` atau path internal `/uploads/...`). Tolak 400 + pesan Indonesia.
6. **Header dan limit.** `express.json`: limit kecil (mis. 32kb) untuk route publik, 8mb hanya untuk `/api/admin/media`. Pasang `helmet` (CSP yang mengizinkan Google Fonts bila belum self-host, `X-Content-Type-Options`, `frame-ancestors 'none'`, HSTS di production).
7. **Bersihkan aset internal.** Pindahkan `public/assets/aistudio/PRD_IXH_*.md` dan gambar referensi desain keluar dari `public/` (ke `docs/`). Tambah ke `.gitignore`: `content/`, `public/uploads/`, `.aistudio/`, `agent/`, `.agents/`. Jangan sertakan folder itu di paket deploy.

---

## FASE 4: Performa, SEO, Kebersihan

8. **Lazy-load three.js.** `IxhMonument3D` via `React.lazy` + `Suspense`, dimuat hanya saat section mendekati viewport (`IntersectionObserver`, `rootMargin` ~300px). three.js tidak boleh masuk chunk halaman lain maupun `/admin`. Lazy-load juga `AdminCmsApp`. Pakai skeleton, bukan teks "Memuat...".
9. **Komponen 3D.**
   - Jangan pasang `touch-action: none` di mobile secara default; tampilkan overlay "Ketuk untuk berinteraksi" dan aktifkan `OrbitControls` setelah tap.
   - Tangani `webglcontextlost` / `webglcontextrestored`.
   - Tunggu `document.fonts.load('700 22px "IBM Plex Mono"')` sebelum menggambar tekstur lantai.
   - Jangan membangun ulang scene hanya karena `studentCount` / `academicPeriod` berubah.
10. **Gambar dan font.** Logo dan hero ke WebP/AVIF dengan `srcset` (logo < 60KB, hero < 150KB). Self-host font Plus Jakarta Sans, EB Garamond, Newsreader, IBM Plex Mono (subset latin, hanya weight terpakai, `font-display: swap`).
11. **Cache dan kompresi.** Cache memori untuk payload `/api/public/site` (invalidate saat ada penyimpanan). Tambah `compression()` dan `Cache-Control` panjang untuk file build ber-hash.
12. **Error Boundary** React dengan tampilan cadangan yang ramah.
13. **Meta per rute.** Di `server.ts` (production) suntikkan `<title>`, meta description, canonical, `og:title`, `og:description`, `og:image`, `twitter:card` per rute (beranda, halaman statis, `/berita/:slug` dari data artikel) ke `index.html` agar preview WhatsApp/Facebook benar. Sediakan `og:image` bawaan 1200×630.
14. **404 dan canonical.** HTTP 404 asli untuk rute tak dikenal dan slug artikel tak ada (tetap render halaman 404 yang sama). Tetapkan satu aturan trailing slash (tanpa slash) di canonical, sitemap, dan redirect 301.
15. **PWA dasar.** Tambah `manifest.webmanifest` (ikon 192/512 sudah ada) dan `theme-color`.
16. **Kebersihan repo.** `package.json`: ganti `name`; pindahkan `vite`, `@vitejs/plugin-react`, tailwind, `@types/*` ke `devDependencies`; hapus dependensi tak terpakai (`@google/genai`, `esbuild`, `autoprefixer`; `motion` hanya bila dipakai); `PORT` dari env (default 3000). Tulis ulang README (setup, env, build, deploy), hapus boilerplate AI Studio.

---

## FASE 5: Situs Terasa Hidup (Motion System + Animasi Motto)

### Prinsip
- "Hidup" = gerak halus, bermakna, konsisten. Dalam satu layar maksimal **satu** animasi yang menarik perhatian (hero motto, marquee, atau pohon); sisanya mikro-interaksi tenang.
- Hanya animasikan `transform` dan `opacity` (plus `color` untuk pergantian warna motto). Tanpa animasi width/height/top/left. Tanpa layout shift (CLS ≤ 0.05): ruang elemen selalu dicadangkan sebelum animasi.
- **Semua** animasi statis bila `prefers-reduced-motion: reduce`, tanpa pengecualian.
- Animasi di luar viewport dijeda; tab tidak aktif tidak menjalankan loop JS.
- Tanpa dependensi baru (CSS + `IntersectionObserver` + hook kecil). Tanpa glow.

### A. Token motion (`src/index.css` + `src/lib/motion.ts`)
- Variabel CSS: `--ixh-ease-out: cubic-bezier(.22,1,.36,1)`; durasi 150ms (mikro), 320ms (kartu/hover), 600ms (reveal); stagger 60–80ms.
- Hook `usePrefersReducedMotion()` dan `useInView()`.

### B. Animasi motto: diketik dari awal, lalu berganti-ganti (`src/components/ui/MottoSwap.tsx`)

Dipakai pada: (1) judul hero beranda, (2) kotak kutipan motto kelas (EB Garamond) di section Tentang.

**Sumber teks**
- Ambil dari settings (`heroTitleLine1` = "Together We Learn,", `heroTitleLine2` = "Together We Grow."). **Jangan hardcode**; harus tetap benar bila admin mengubah teksnya.
- Hitung **awalan bersama** kedua baris pada batas kata (di sini "Together We"). Sisanya adalah **sufiks** ("Learn," dan "Grow."). Bila kedua baris tidak punya awalan bersama, perlakukan seluruh baris sebagai sufiks.

**Tahap 1: ketik dari kosong (intro)**
- Saat pertama tampil, area motto kosong, lalu **seluruh kalimat pertama diketik dari huruf pertama**: "Together We Learn," (awalan + sufiks pertama), 50ms per huruf, mulai setelah jeda 300ms, dengan kursor.
- Foto hero, eyebrow, dan tombol tidak ditunda; hanya judul yang diketik.
- Intro hanya berjalan **sekali per kunjungan** (simpan di memori modul/sessionStorage). Bila pengguna kembali ke beranda lewat navigasi, langsung tampilkan kalimat penuh lalu lanjut ke tahap 2.

**Tahap 2: berganti-ganti, berulang terus**
- Awalan "Together We" **tetap diam**. Hanya sufiks yang berganti: tahan 2200ms → hapus 30ms/huruf → jeda 300ms → ketik sufiks berikutnya 50ms/huruf → tahan → dst. ("Learn," ↔ "Grow."), **tanpa henti**.
- **Warna dibalik** tiap pergantian: warna awalan dan sufiks saling bertukar dengan transisi `color` 300ms.
  - Latar gelap/hero: putih ↔ amber `#F5A31A`.
  - Latar terang (kotak motto Tentang): navy `#17365D` ↔ amber-ink `#9A5500`.
  - Tanpa `text-shadow`. Kontras tiap kombinasi lulus WCAG AA.
- **Kursor** = batang tipis solid 3px amber, berkedip terus (blink CSS `steps`), berada di ujung teks yang sedang diketik/dihapus. Bukan glow.

**SEO, aksesibilitas, layout**
- Teks lengkap motto **selalu ada di DOM**: `<h1>` berisi satu salinan sr-only "Together We Learn, Together We Grow." (dari settings), sedangkan elemen visual yang beranimasi diberi `aria-hidden="true"`. Hanya satu `<h1>`. `<title>` dan meta tetap memuat motto lengkap.
- **Tanpa layout shift:** render varian terpanjang secara tak terlihat (grid stacking, `visibility: hidden`) untuk mengunci lebar; di mobile cadangkan `min-height` untuk 2 baris.
- Efisiensi: siklus berhenti saat elemen di luar viewport atau tab tidak aktif, lanjut saat kembali. Satu timer/rAF ringan, dibersihkan saat unmount.

**Pengaman performa**
- Ukur LCP sebelum dan sesudah. Bila LCP memburuk lebih dari 200ms, hilangkan intro ketik pada hero (tampilkan kalimat pertama langsung, pergantian tetap jalan) dan pertahankan intro ketik di kotak motto Tentang.

**Lain-lain**
- `prefers-reduced-motion`: tampilkan motto lengkap dua baris statis, tanpa kursor dan tanpa pergantian.
- Admin: pengaturan "Animasi motto" (aktif/nonaktif, default aktif) di settings, dan hormati nilainya.
- CTA hero muncul dengan fade + naik 12px setelah kalimat pertama selesai diketik.

### C. Reveal saat scroll
- Komponen `<Reveal>` (fade + naik 14px, 600ms, ease-out) untuk judul section, kartu berita, agenda, nilai kelas, statistik. Anak dalam satu grup di-stagger 60–80ms (maksimal 8 elemen berurutan).
- Hanya sekali. Elemen yang sudah terlihat saat load tidak di-reveal.

### D. Transisi antar halaman
- Di `router.tsx`: View Transitions API bila tersedia (`document.startViewTransition`, fade 200–250ms), fallback fade-in konten. Pertahankan fokus, reset scroll ke atas.

### E. Mikro-interaksi
- Tombol: tekan = turun 1px dan sedikit lebih gelap.
- Kartu: hover naik 3px dan border menguat (`pointer:fine`).
- Navigasi: garis bawah amber meluncur dari kiri.
- Bilah progres scroll 3px amber (`transform: scaleX`) di beranda dan artikel.
- Foto hero: zoom sangat pelan (scale 1 → 1.06 dalam ~24 detik, bolak-balik) terus-menerus pada slide aktif.
- Skeleton loading dengan pulse opacity tipis (bukan shimmer berkilau) untuk beranda, daftar berita, dan galeri.

### F. Elemen "hidup" berbasis data asli (jangan mengarang angka)
- **Hari ke-N bersama:** field opsional `classStartDate?: string` di `SiteSettings` (+ admin + validasi). Bila terisi, tampilkan di stat beranda dengan `CountUpNumber`; bila kosong, jangan tampilkan.
- **Hitung mundur agenda terdekat** (events published yang akan datang): "N hari lagi" / "Besok" / "Hari ini" (zona Asia/Jakarta), diperbarui tiap menit hanya saat terlihat. Tanpa agenda mendatang: sembunyikan.
- **Kutipan buku tamu** (`quoteIdx` yang ada): ganti otomatis tiap 7 detik dengan cross-fade, terus berputar, tanpa tombol jeda, berhenti sementara saat hover/fokus, hanya pesan approved, statis bila reduced-motion.
- **Setelah buku tamu terkirim:** centang SVG tergambar + confetti singkat 1,2 detik berwarna palet (navy/biru/amber), maksimal 40 partikel, dibersihkan otomatis. Statis bila reduced-motion.

### G. Monumen 3D terhubung dengan scroll
- Nilai `exploded` pada `IxhMonument3D` mengikuti progres scroll saat section masuk viewport (0 saat baru terlihat, 1 saat di tengah layar, kembali halus setelah lewat) tanpa membangun ulang scene. Slider manual mengambil alih bila disentuh. Statis bila reduced-motion.
- Jangan menambah scene WebGL baru.

### H. Anggaran performa (wajib)
- CLS ≤ 0.05; LCP tidak lebih buruk dari sebelum Fase 5 lebih dari 200ms; INP baik.
- Tidak ada loop yang menyibukkan main thread saat idle di luar viewport.
- Bila efek terasa berat di HP Android kelas menengah, turunkan atau hapus efeknya.
- Tambahan JS Fase 5 ≤ 8 KB gzip.

---

## BATASAN UMUM
- Palet dan tipografi sesuai `docs/ARCHITECTURE.md`. Kontras WCAG AA. Target sentuh ≥ 44px.
- Jangan menambah scene WebGL baru atau dependensi berat.

## TES YANG HARUS ADA
- `buildTree`: siklus, parent hilang, urutan.
- Validasi `parentId` / `studentId`.
- Filter `hidePhoto` di payload publik.
- Rate-limit login dan validasi env production.
- Util `MottoSwap`: awalan bersama, durasi, teks kosong, tanpa awalan, emoji, teks panjang.
- Hitung hari dan hitung mundur (Asia/Jakarta).

## KRITERIA SELESAI
- [ ] `/struktur`: pohon 7 node benar di 1280px dan 375px tanpa scroll horizontal, tema terang, tanpa glow.
- [ ] Node pohon dan kartu anggota membuka kartu identitas; Esc, panah, dan Back bekerja.
- [ ] Foto siswa dan galeri tampil tanpa langkah persetujuan; siswa dengan `hidePhoto` true tidak membocorkan URL foto di JSON publik.
- [ ] Marquee galeri berjalan ke atas terus-menerus, mulus tanpa lompatan, tanpa tombol jeda, berhenti sementara saat hover/fokus, statis saat reduced-motion, klik membuka lightbox dengan foto yang benar.
- [ ] Motto: diketik dari kosong ("Together We Learn,"), lalu "Together We" diam dan sufiks "Learn," ↔ "Grow." berganti terus dengan warna awalan dan sufiks bertukar tiap pergantian; teks lengkap ada di DOM; tanpa layout shift; statis saat reduced-motion.
- [ ] Pencarian kode tidak menemukan glow: tidak ada `text-shadow`, `box-shadow` berwarna, `drop-shadow` berwarna, atau `radial-gradient` "aura".
- [ ] `npm run lint`, `npm test`, `npm run build` lulus.
- [ ] Laporan akhir memuat: file yang diubah, ukuran bundle sebelum/sesudah, perubahan LCP/CLS bila bisa diukur, dan hal yang belum bisa diuji di browser sungguhan (WebGL, animasi).
