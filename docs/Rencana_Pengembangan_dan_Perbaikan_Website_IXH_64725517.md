# Rencana Pengembangan dan Perbaikan Website IX-H

> Dokumen ini menjadi acuan implementasi untuk AI/developer. Baca source code terbaru terlebih dahulu sebelum mengubah apa pun. Jangan mengasumsikan struktur, nama file, API, atau perilaku aplikasi masih sama dengan hasil audit sebelumnya.

## 1. Tujuan

Mengembangkan website kelas IX-H beserta dashboard admin agar lebih matang dari sisi:

- Kualitas UI/UX dan konsistensi desain.
- Kelengkapan dan kemudahan penggunaan fitur.
- Keamanan, kestabilan, dan pengelolaan data.
- Pengalaman penggunaan di desktop maupun perangkat mobile.
- Kemudahan pemeliharaan source code.
- Penggunaan library yang tepat tanpa duplikasi fungsi.

Teknologi proyek yang diketahui:

- React 19 + Vite
- TypeScript
- Tailwind CSS v4
- Express.js
- Three.js
- TipTap
- Lucide React

Teknologi dan dependensi aktual wajib diverifikasi kembali dari source code terbaru.

## 2. Aturan kerja wajib

1. Periksa seluruh struktur proyek, `package.json`, lockfile, konfigurasi build, dokumentasi, komponen, API, dan implementasi yang sudah tersedia sebelum mulai mengubah source code.
2. Jadikan source code terbaru sebagai acuan utama. Hasil audit terdahulu hanya petunjuk awal, bukan kebenaran mutlak.
3. Jangan mengganti, menghapus, atau menulis ulang komponen yang sudah berfungsi dengan baik tanpa alasan teknis yang jelas.
4. Pertahankan identitas visual IX-H dan fitur yang sudah ada. Perubahan desain harus konsisten dengan sistem desain proyek.
5. Jangan memasang library yang menduplikasi fungsi yang sudah tersedia atau sudah dibuat dengan baik secara custom.
6. Sebelum menambahkan dependency, periksa kompatibilitas dengan React 19, Vite, TypeScript, Tailwind CSS v4, Node.js, dan dependency lain yang relevan.
7. Jangan melakukan perubahan besar yang tidak berkaitan dengan tujuan implementasi.
8. Kerjakan secara bertahap. Setelah setiap kelompok perubahan, jalankan pemeriksaan yang relevan dan perbaiki regresi.
9. Jangan mengklaim build, test, atau fitur berhasil jika belum benar-benar dijalankan dan diverifikasi.
10. Jika menemukan kebutuhan perubahan yang berisiko mengubah perilaku atau desain, jelaskan dampaknya dan minta persetujuan sebelum melakukan perubahan besar.

## 3. Hasil audit sebelumnya yang perlu diverifikasi

Audit awal terhadap ZIP proyek menemukan beberapa hal berikut. Periksa ulang apakah masalah ini masih ada pada source code terbaru.

### 3.1 Navigasi dashboard admin pada mobile

Temuan awal: layout admin menggunakan susunan sidebar penuh di bagian atas pada layar kecil. Hal ini dapat membuat navigasi terlalu panjang dan mendorong konten utama jauh ke bawah.

Rencana:
- Evaluasi navigasi admin pada lebar layar ponsel.
- Pertimbangkan drawer/sheet dengan tombol menu atau pola navigasi mobile yang lebih ringkas.
- Pastikan seluruh menu admin tetap mudah ditemukan dan diakses.
- Pertahankan sidebar desktop jika sudah nyaman digunakan.
- Pastikan drawer dapat ditutup, memiliki fokus keyboard yang wajar, dan tidak menghalangi konten setelah ditutup.
- Hindari membuat dua implementasi navigasi yang tidak perlu; gunakan struktur dan sumber menu yang konsisten.

### 3.2 Sistem backup konten dan file unggahan

Temuan awal: mekanisme snapshot pada `server/contentStore.ts` menyalin file JSON dari direktori `content/`, sedangkan file media berada di `public/uploads/`. Backup JSON tersebut belum mencakup file unggahan.

Rencana:
- Verifikasi kembali mekanisme backup dan lokasi penyimpanan aktual.
- Pastikan backup mencakup data konten penting dan file media yang diperlukan untuk memulihkan website.
- Pertimbangkan backup terpisah untuk JSON dan uploads agar prosesnya tidak membebani server secara berlebihan.
- Terapkan retensi backup yang jelas dan dapat dikonfigurasi.
- Hindari menimpa backup valid dengan backup parsial ketika proses gagal.
- Catat waktu, status, dan kegagalan backup.
- Sediakan prosedur pemulihan/restore yang terdokumentasi.
- Uji pemulihan pada salinan atau lingkungan uji, bukan langsung pada data produksi.
- Pastikan direktori backup tidak dapat diakses publik.
- Jangan menghapus mekanisme backup lama sebelum pengganti terbukti berfungsi.

### 3.3 Konsistensi package manager dan deployment

Temuan awal: arsip menyediakan `bun.lock`, tetapi dokumentasi deployment menggunakan `npm ci`, sementara `package-lock.json` tidak terlihat pada ZIP tersebut.

Rencana:
- Tentukan package manager resmi proyek berdasarkan lockfile dan alur deployment yang benar-benar digunakan.
- Samakan instruksi instalasi lokal, CI/CD, build, dan deployment.
- Jika memilih Bun, gunakan perintah Bun dan lockfile yang sesuai secara konsisten.
- Jika memilih npm, pastikan `package-lock.json` tersedia dan terpelihara.
- Periksa Dockerfile, workflow CI, hosting, dan dokumentasi agar tidak ada instruksi yang saling bertentangan.
- Jangan menghapus lockfile sebelum keputusan package manager dan pipeline diverifikasi.

### 3.4 Pengelolaan data siswa dan penyimpanan

Temuan awal: pengelolaan siswa memiliki grid, pencarian, filter, edit nama, status publikasi, pengaturan foto, unggah satuan dan massal, serta penyimpanan daftar melalui endpoint PUT seluruh roster.

Rencana:
- Pertahankan grid dan alur pengelolaan yang sudah berguna; jangan menggantinya dengan formulir satu siswa jika tidak ada kebutuhan nyata.
- Evaluasi apakah penyimpanan seluruh roster masih sesuai dengan kebutuhan dan skala data.
- Jika diperlukan, pertimbangkan endpoint pembaruan per siswa (PATCH/PUT per item) sambil mempertahankan endpoint bulk yang dibutuhkan.
- Pastikan perubahan satu siswa tidak tanpa sengaja menimpa perubahan siswa lain.
- Terapkan validasi server-side dan penanganan konflik/perubahan bersamaan bila relevan.
- Pertahankan kompatibilitas data lama dan lakukan migrasi secara aman jika diperlukan.

### 3.5 Unggah foto massal siswa

Temuan awal: pengguna dapat mencocokkan file berdasarkan nomor/nama siswa atau memilih target secara manual. Perlu diperiksa kemungkinan beberapa file diarahkan ke siswa yang sama dan apakah jumlah file berlebih dipotong tanpa penjelasan.

Rencana:
- Cegah satu siswa menerima lebih dari satu file dalam satu antrean, kecuali alur memang secara eksplisit mendukung penggantian foto.
- Berikan pesan yang jelas jika target sudah dipakai.
- Jangan membuang file berlebih secara diam-diam; tampilkan jumlah file yang diterima dan ditolak beserta alasannya.
- Sediakan pratinjau file, nama file, target siswa, dan status unggahan.
- Pastikan pengguna dapat mengubah target sebelum mengunggah.
- Tangani file gagal, duplikat, format tidak didukung, dan ukuran terlalu besar dengan pesan yang mudah dipahami.
- Pertahankan validasi tipe file di server; jangan hanya mengandalkan validasi browser.
- Uji unggah satuan dan massal, termasuk kondisi jaringan terputus.

### 3.6 Halaman pengaturan admin

Temuan awal: halaman pengaturan cukup panjang.

Rencana:
- Kelompokkan pengaturan berdasarkan fungsi, misalnya Identitas, Tampilan, Konten, Media, dan SEO (sesuaikan dengan struktur aktual).
- Gunakan heading, deskripsi singkat, dan pemisah yang jelas.
- Pertimbangkan navigasi bagian atau tab jika memang meningkatkan kemudahan penggunaan.
- Pastikan tombol simpan dan status penyimpanan mudah ditemukan.
- Jangan mengubah struktur data pengaturan tanpa kebutuhan dan rencana kompatibilitas.

### 3.7 Area yang tidak perlu dirombak tanpa alasan

- TipTap sudah digunakan untuk editor artikel; jangan mengganti editor tanpa kebutuhan yang terbukti.
- Lucide React sudah digunakan untuk ikon; jangan menambah library ikon lain hanya untuk variasi.
- Three.js sudah tersedia; jangan migrasi ke React Three Fiber hanya karena ingin memakai teknologi baru.
- Efek glass/translucent yang sudah ada bersifat terbatas/subtil; jangan mengubah seluruh desain menjadi glassmorphism.
- Pertahankan komponen dan halaman publik yang sudah baik, termasuk bagian hero, galeri, berita, agenda, buku tamu, dan elemen visual 3D yang sudah berfungsi.

## 4. Evaluasi dan rencana library

Sebelum memasang library, periksa kembali `package.json`, lockfile, source code, serta apakah fungsi serupa sudah dibuat secara custom.

### 4.1 shadcn/ui — prioritas utama untuk dievaluasi

Repository: https://github.com/shadcn-ui/ui  
Dokumentasi: https://ui.shadcn.com/docs

Potensi penggunaan:
- Dialog konfirmasi dan modal.
- Dropdown menu dan context menu.
- Tooltip dan popover.
- Sheet/drawer untuk navigasi admin mobile.
- Tabs, accordion, select, dan komponen form.
- Komponen interaksi yang konsisten di dashboard admin.

Panduan:
- shadcn/ui menyediakan source komponen yang dapat disesuaikan; pilih hanya komponen yang benar-benar dibutuhkan.
- Pertahankan identitas visual IX-H melalui token warna, radius, border, tipografi, dan spacing yang sesuai.
- Hindari mengganti seluruh UI sekaligus.
- Periksa aksesibilitas, keyboard navigation, focus management, dan kompatibilitas React 19 serta Tailwind CSS v4.
- Jangan menambahkan komponen yang fungsinya sudah dipenuhi dengan baik oleh komponen proyek.

### 4.2 React Bits — prioritas utama secara selektif

Repository: https://github.com/DavidHDev/react-bits  
Dokumentasi: https://www.reactbits.dev/

Potensi penggunaan website publik:
- Animasi teks untuk judul/hero.
- Spotlight card untuk kartu berita atau profil.
- Background interaktif.
- Particle effects.
- Card tilt dan efek hover.
- Efek visual dekoratif pada bagian tertentu.

Panduan:
- Pilih efek berdasarkan kebutuhan desain, bukan memasukkan seluruh koleksi.
- Periksa source dan dependency setiap komponen.
- Periksa lisensi dan instruksi penggunaan komponen.
- Pastikan efek tidak menghalangi teks, navigasi, aksesibilitas, atau interaksi utama.
- Hindari beberapa efek berat yang berjalan bersamaan tanpa tujuan.
- Jangan menghapus efek hanya karena berpotensi berat; evaluasi setelah implementasi dan pengujian nyata.

### 4.3 Motion — prioritas utama

Repository: https://github.com/motiondivision/motion  
Dokumentasi React: https://motion.dev/docs/react

Potensi penggunaan:
- Page transition.
- Scroll reveal.
- Hover/tap interaction.
- Transisi layout.
- Animasi drawer, dialog, dan notifikasi.
- Animasi elemen pada website publik.

Panduan:
- Gunakan Motion untuk interaksi dan animasi yang memang membutuhkan kontrol React.
- Untuk transisi sederhana, CSS tetap dapat menjadi pilihan yang lebih sederhana.
- Utamakan animasi yang tidak memicu layout recalculation berulang.
- Hindari animasi dekoratif yang tidak memberi nilai pada pengalaman pengguna.
- Periksa apakah komponen React Bits yang dipilih sudah membawa mekanisme animasi lain agar tidak terjadi duplikasi.

### 4.4 TanStack Table — opsional

Repository: https://github.com/TanStack/table  
Dokumentasi: https://tanstack.com/table/latest/docs

Potensi penggunaan:
- Tabel administrasi siswa.
- Sorting, filtering, pagination, dan row selection.
- Tabel arsip, alumni, atau data administrasi jika cakupan data bertambah.

Panduan:
- Saat ini data siswa kelas IX-H berjumlah sekitar 32 orang dan grid pengelolaan yang ada sudah memiliki pencarian/filter.
- Jangan mengganti grid siswa hanya demi menggunakan TanStack Table.
- Pertimbangkan library ini jika kebutuhan tabel kompleks benar-benar muncul.
- TanStack Table bersifat headless; desain tabel tetap perlu disesuaikan dengan UI proyek.

### 4.5 Recharts — opsional

Repository: https://github.com/recharts/recharts  
Dokumentasi: https://recharts.org/

Potensi penggunaan dashboard:
- Statistik pengunjung per periode.
- Aktivitas buku tamu.
- Jumlah berita atau agenda yang diterbitkan.
- Statistik unggahan media.
- Tren aktivitas website.

Panduan:
- Tambahkan hanya jika grafik menyampaikan informasi yang tidak cukup ditampilkan melalui kartu statistik.
- Gunakan grafik yang relevan dan mudah dibaca.
- Periksa kompatibilitas React 19, termasuk kesesuaian `react-is` jika diperlukan oleh versi Recharts yang dipilih.
- Hindari memuat grafik di halaman yang tidak membutuhkannya.
- Pertimbangkan pemisahan bundle dan lazy loading untuk halaman analitik.

### 4.6 React Three Fiber dan Drei — opsional

React Three Fiber:
- Repository: https://github.com/pmndrs/react-three-fiber
- Dokumentasi: https://r3f.docs.pmnd.rs/

Drei:
- Repository: https://github.com/pmndrs/drei
- Dokumentasi: https://drei.docs.pmnd.rs/

Potensi penggunaan:
- Scene 3D berbasis komponen React.
- Model 3D interaktif.
- Kamera, kontrol, lighting, loader, dan helper.
- Interaksi objek 3D dengan state React.

Panduan:
- Proyek sudah menggunakan Three.js. Audit implementasi yang ada sebelum memutuskan migrasi.
- Jangan memigrasikan scene yang sudah stabil hanya untuk mengikuti tren.
- Jika ada manfaat nyata dari integrasi React, lakukan proof of concept terpisah.
- Untuk React 19, periksa jalur versi React Three Fiber yang kompatibel (R3F v9 ditujukan untuk React 19).
- Evaluasi dependency Drei dan ukuran bundle tambahan.
- Pastikan migrasi tidak merusak scene, interaksi, atau tampilan yang sudah ada.

## 5. Library tambahan yang layak dievaluasi

Jangan memasang semuanya secara otomatis. Evaluasi kebutuhan dan duplikasi terlebih dahulu.

### 5.1 Sonner — notifikasi toast

Repository: https://github.com/emilkowalski/sonner  
Dokumentasi: https://sonner.emilkowalski.com/

Potensi penggunaan:
- Berhasil/gagal menyimpan berita.
- Status unggah foto.
- Perubahan pengaturan.
- Penghapusan data.
- Pesan proses yang membutuhkan feedback singkat.

Gunakan satu sistem notifikasi yang konsisten. Jangan menambahkan Sonner jika proyek sudah mempunyai sistem notifikasi yang memadai.

### 5.2 Zod — validasi schema

Repository: https://github.com/colinhacks/zod  
Dokumentasi: https://zod.dev/

Potensi penggunaan:
- Validasi data berita, agenda, siswa, dan pengaturan.
- Validasi payload API.
- Berbagi schema antara frontend dan backend jika struktur proyek mendukung.

Pastikan validasi penting tetap dilakukan di server. Validasi frontend bukan pengganti validasi backend.

### 5.3 React Hook Form — pengelolaan form

Repository: https://github.com/react-hook-form/react-hook-form  
Dokumentasi: https://react-hook-form.com/

Potensi penggunaan:
- Form berita dan agenda.
- Form pengaturan yang kompleks.
- Validasi dan pengelolaan input.

Gunakan jika form saat ini mulai sulit dikelola. Jangan mengganti form sederhana yang sudah stabil tanpa manfaat nyata.

### 5.4 Playwright — end-to-end testing

Repository: https://github.com/microsoft/playwright  
Dokumentasi: https://playwright.dev/

Potensi pengujian:
- Login dan logout admin.
- Navigasi halaman admin.
- Pengelolaan data siswa.
- Unggah foto.
- Buat/edit/publikasi berita.
- Agenda dan galeri.
- Buku tamu dan moderasi.
- Tampilan responsif pada ukuran viewport berbeda.

Prioritaskan pengujian alur kritis dan regresi.

### 5.5 Vitest — unit/integration testing

Repository: https://github.com/vitest-dev/vitest  
Dokumentasi: https://vitest.dev/

Evaluasi jika proyek belum mempunyai test runner yang sesuai. Periksa script `test` dan konfigurasi yang sudah ada sebelum menambahkan Vitest.

### 5.6 TanStack Virtual — belum diperlukan saat ini

Repository: https://github.com/TanStack/virtual  
Dokumentasi: https://tanstack.com/virtual/latest

Virtualisasi daftar dapat membantu jika jumlah baris/elemen menjadi sangat besar. Untuk sekitar 32 data siswa, kemungkinan belum diperlukan.

## 6. Prinsip performa yang disepakati

### 6.1 Tidak ada mode perangkat yang berbeda

Gunakan prinsip **Feature-First, Performance-Aware**.

- Utamakan fitur, kualitas visual, kreativitas desain, dan pengalaman pengguna.
- HP kelas bawah, HP kelas menengah, dan desktop pada dasarnya memperoleh desain, fitur, dan efek visual yang sama.
- Jangan membuat mode standar/hemat dan mode visual lengkap berdasarkan kelas perangkat.
- Jangan secara otomatis menghilangkan animasi, efek 3D, atau fitur hanya karena perangkat terdeteksi sebagai kelas bawah.
- Tidak perlu memaksakan semua efek berjalan sempurna di setiap perangkat sebelum ada hasil pengujian yang menunjukkan masalah nyata.

### 6.2 Performa tetap diperhatikan

- Ikuti praktik implementasi yang baik dan hindari pekerjaan komputasi yang tidak diperlukan.
- Gunakan code splitting dan lazy loading jika memberi manfaat.
- Optimalkan gambar dan aset media.
- Hindari render ulang komponen yang tidak perlu.
- Kelola lifecycle dan disposal resource Three.js dengan benar.
- Hindari membuat geometry, material, atau texture berulang kali tanpa kebutuhan.
- Perhatikan ukuran bundle, penggunaan memori, CPU/GPU, dan waktu pemuatan.
- Jangan menambahkan optimasi rumit tanpa bukti bahwa optimasi tersebut dibutuhkan.

### 6.3 Kebijakan jika perangkat terasa berat

- Setelah fitur selesai, evaluasi website pada HP kelas bawah, HP kelas menengah, dan desktop.
- Jika ditemukan masalah performa yang signifikan, dokumentasikan halaman, perangkat, kondisi, dan langkah untuk mereproduksinya.
- Jangan melakukan pengurangan fitur atau perubahan desain secara sepihak.
- Tunggu instruksi optimasi lebih lanjut dari pemilik proyek.
- Jika optimasi diminta, fokus pada bagian yang bermasalah dan pertahankan desain serta fitur lain sejauh memungkinkan.

## 7. Prioritas pelaksanaan yang disarankan

Urutan ini adalah panduan. Sesuaikan dengan kondisi source code aktual dan dependensi antarpekerjaan.

### Prioritas A — kestabilan dan perbaikan mendasar

1. Audit ulang navigasi admin mobile dan perbaiki jika masih menumpuk/menyulitkan.
2. Lengkapi backup agar data konten dan media dapat dipulihkan.
3. Uji prosedur restore.
4. Samakan package manager, lockfile, dokumentasi, dan pipeline deployment.
5. Perbaiki validasi dan duplikasi target unggah foto massal.
6. Tinjau keamanan autentikasi, validasi API, upload, rate limit, dan akses file backup.
7. Pastikan pengelolaan data siswa tidak menimbulkan kehilangan perubahan.

### Prioritas B — kualitas UI/UX admin

1. Evaluasi penggunaan shadcn/ui pada komponen yang memang membutuhkan konsistensi.
2. Perbaiki navigasi mobile.
3. Kelompokkan halaman pengaturan jika terlalu panjang.
4. Pertimbangkan sistem toast konsisten.
5. Pertahankan grid pengelolaan siswa jika masih lebih sesuai daripada tabel.
6. Pastikan form, dialog, dropdown, dan feedback memiliki pola yang konsisten.

### Prioritas C — pengalaman visual website publik

1. Evaluasi Motion untuk transisi dan animasi React.
2. Pilih komponen React Bits yang sesuai dengan identitas visual IX-H.
3. Pertahankan dan kembangkan Three.js yang sudah ada.
4. Evaluasi React Three Fiber + Drei hanya jika arsitektur React-based memberi manfaat nyata.
5. Hindari efek dekoratif yang mengganggu keterbacaan dan navigasi.

### Prioritas D — fitur data dan analitik

1. Evaluasi TanStack Table jika kebutuhan tabel semakin kompleks.
2. Evaluasi Recharts jika dashboard membutuhkan analitik yang berguna.
3. Pertimbangkan Zod dan React Hook Form untuk form kompleks.
4. Tambahkan Playwright/Vitest sesuai kebutuhan testing dan konfigurasi proyek.

## 8. Pengujian dan kriteria penerimaan

Setiap kelompok implementasi perlu diverifikasi.

### Build dan kode
- Instalasi dependency menggunakan package manager resmi.
- Build production berhasil.
- TypeScript/type checking berhasil jika tersedia.
- Lint berhasil jika tersedia.
- Test yang relevan berhasil.
- Tidak ada error baru yang belum dijelaskan.

### Website publik
- Halaman utama dan seluruh bagian penting tampil.
- Navigasi dan tautan berfungsi.
- Berita, agenda, galeri, dan buku tamu berfungsi.
- Visual 3D dan animasi tetap berfungsi.
- Tampilan desktop dan mobile diperiksa.
- Tidak ada overflow horizontal yang tidak disengaja.

### Dashboard admin
- Login/logout berfungsi.
- Navigasi desktop dan mobile berfungsi.
- Data siswa dapat dicari, difilter, dan diedit.
- Unggah foto satuan dan massal berfungsi.
- Target unggahan tidak duplikat secara tidak sengaja.
- Berita, agenda, galeri, buku tamu, struktur, pengaturan, dan SEO tetap berfungsi.
- Feedback berhasil/gagal jelas.
- Data tidak hilang setelah refresh atau restart server.

### Backup dan deployment
- Backup data dan media berhasil.
- Restore diuji pada lingkungan aman.
- Backup tidak dapat diakses publik.
- Prosedur deployment sesuai dengan package manager yang dipilih.
- Dokumentasi diperbarui sesuai implementasi aktual.

### Performa
Pada tahap evaluasi, uji setidaknya:
- HP Android kelas bawah.
- HP Android kelas menengah.
- Desktop/laptop.

Catat jika ada lag, waktu muat berlebihan, konsumsi memori tinggi, atau masalah interaksi. Jangan menetapkan klaim performa berdasarkan perkiraan saja.

## 9. Cara AI/developer melaksanakan pekerjaan

Sebelum implementasi:
1. Buat ringkasan kondisi source code terkini.
2. Tandai temuan audit yang masih relevan, sudah diperbaiki, atau tidak lagi berlaku.
3. Buat daftar file yang akan disentuh dan alasan perubahannya.
4. Periksa dependency dan kompatibilitas sebelum menambahkan package.
5. Sampaikan risiko atau keputusan arsitektur yang perlu persetujuan.

Saat implementasi:
1. Kerjakan per kelompok prioritas.
2. Pertahankan fitur yang sudah ada.
3. Hindari refactor besar yang tidak diperlukan.
4. Perbarui dokumentasi dan test yang relevan.
5. Jangan menghapus data, file, atau komponen tanpa memastikan dampaknya.

Setelah implementasi:
1. Jalankan build, type check, lint, dan test yang tersedia.
2. Laporkan file yang berubah.
3. Laporkan dependency baru beserta alasan.
4. Laporkan hasil verifikasi dan hal yang belum dapat diuji.
5. Berikan catatan migrasi, backup, dan deployment bila diperlukan.
6. Jangan menyatakan pekerjaan selesai jika masih ada pemeriksaan penting yang gagal atau belum dilakukan.

## 10. Batasan penting

- Jangan menginstal semua library yang disebutkan hanya karena tercantum di dokumen.
- Jangan melakukan migrasi Three.js ke React Three Fiber tanpa evaluasi manfaat dan risiko.
- Jangan mengganti TipTap atau Lucide React tanpa kebutuhan yang jelas.
- Jangan mengubah identitas visual website IX-H secara sepihak.
- Jangan membuat mode tampilan berbeda berdasarkan kelas perangkat.
- Jangan mengurangi efek visual atau fitur hanya berdasarkan dugaan performa.
- Jangan mengubah source code di luar ruang lingkup tanpa menjelaskan alasannya.
- Jika menemukan masalah baru yang tidak tercantum, dokumentasikan dan ajukan rekomendasi sebelum melakukan perubahan besar.

---

## Ringkasan keputusan

Arah pengembangan IX-H adalah memperbaiki fondasi dan pengalaman pengguna, lalu menambahkan library yang benar-benar memberikan manfaat. Kualitas visual dan kelengkapan fitur tetap menjadi prioritas. Performa tetap dipantau, tetapi optimasi khusus dilakukan ketika ada masalah nyata yang ditemukan melalui pengujian.

**Prinsip utama: bangun fitur dan pengalaman yang diinginkan terlebih dahulu, gunakan implementasi yang baik, evaluasi pada perangkat nyata, lalu optimalkan bagian yang terbukti bermasalah tanpa mengurangi fitur atau desain secara sepihak.**
