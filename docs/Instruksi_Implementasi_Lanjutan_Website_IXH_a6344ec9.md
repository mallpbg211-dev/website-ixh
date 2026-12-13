# Instruksi Implementasi Tahap Lanjutan Website IX-H

Dokumen ini merupakan instruksi kerja untuk melanjutkan pengembangan website kelas IX-H dan dashboard admin berdasarkan rencana pengembangan sebelumnya serta hasil pemeriksaan source code terbaru (`website-ixh (2).zip`).

**Tujuan tahap ini:** menyelesaikan perbaikan yang masih tersisa, mengevaluasi dan menerapkan library yang memang memberi manfaat, lalu memverifikasi hasilnya. Jangan memasang seluruh library secara membabi buta.

---

## 1. Aturan sebelum mulai

1. Baca source code terbaru dari awal. Jangan menganggap hasil ZIP sebelumnya masih sama dengan source code yang sedang dikerjakan.
2. Periksa `package.json`, lockfile, konfigurasi Vite/TypeScript/Tailwind, struktur frontend dan backend, komponen yang sudah tersedia, serta test yang sudah ada.
3. Periksa apakah library yang disebutkan di dokumen ini sudah terpasang. **Jangan memasang ulang atau membuat implementasi kedua jika fungsinya sudah tersedia dan berjalan baik.**
4. Buat ringkasan kondisi awal: library yang sudah ada, yang belum ada, komponen custom yang dapat dipertahankan, dan masalah yang masih tersisa.
5. Sebelum mengubah file, jelaskan rencana singkat dan file/area yang akan disentuh. Kerjakan secara bertahap.
6. Jangan menghapus fitur, mengurangi efek visual, mengganti identitas desain IX-H, atau melakukan migrasi besar tanpa alasan teknis dan persetujuan.
7. Pertahankan prinsip **Feature-First, Performance-Aware**: desain dan fitur yang diinginkan tetap menjadi prioritas. Jangan membuat mode hemat/standar berdasarkan kelas perangkat. Evaluasi performa setelah implementasi; jangan mengurangi fitur secara sepihak.

## 2. Perbaikan lanjutan berdasarkan hasil pemeriksaan terbaru

Pemeriksaan source code `website-ixh (2).zip` sebelumnya menemukan bahwa beberapa perbaikan telah diterapkan, tetapi masih ada pekerjaan lanjutan.

### 2.1 Perkuat proses restore backup

**Temuan:** proses restore telah memvalidasi JSON, tetapi penulisan file aktif dilakukan satu per satu. Jika proses gagal di tengah jalan, data dapat berada dalam kondisi campuran. File aktif yang tidak ada dalam snapshot juga berpotensi tertinggal. Folder backup media lama dapat tetap ada ketika backup media dinonaktifkan.

**Instruksi perbaikan:**

1. Telusuri seluruh alur backup dan restore di `server/contentStore.ts` serta endpoint/controller terkait.
2. Terapkan proses restore yang aman:
   - Validasi seluruh manifest, file JSON, struktur data, dan arsip media sebelum menyentuh data aktif.
   - Siapkan data hasil restore di direktori staging sementara.
   - Buat snapshot keselamatan dari kondisi aktif sebelum proses penggantian.
   - Terapkan perubahan secara terkontrol. Gunakan mekanisme swap/rename direktori atau strategi transaksi yang sesuai dengan filesystem dan arsitektur proyek.
   - Jika salah satu tahap gagal, lakukan rollback ke kondisi sebelum restore.
   - Jangan menghapus atau menimpa data aktif sebelum seluruh prasyarat lolos validasi.
3. Tentukan perilaku restore untuk file yang tidak terdapat dalam snapshot. Jangan membiarkan file lama tertinggal tanpa keputusan yang jelas. Bedakan file yang memang dikelola backup dari file runtime/konfigurasi yang tidak boleh dihapus.
4. Pastikan restore media tidak memungkinkan path traversal, nama file berbahaya, symlink yang tidak aman, atau penulisan di luar direktori tujuan.
5. Atur perilaku backup media yang dinonaktifkan. Status backup harus jelas dan tidak boleh mengklaim media tercakup jika tidak ada. Bersihkan backup lama hanya sesuai kebijakan retensi dan setelah dipastikan aman; jangan menghapus satu-satunya salinan data secara otomatis.
6. Pastikan backup parsial atau gagal tidak dianggap sebagai backup valid. Gunakan manifest/status yang jelas dan tulis penanda selesai hanya setelah semua bagian sukses.
7. Pastikan direktori backup tidak dapat diakses publik melalui static hosting atau endpoint tanpa autentikasi.
8. Tambahkan logging yang informatif tanpa membocorkan kredensial atau data sensitif.
9. Perbarui dokumentasi prosedur backup dan restore.

**Pengujian wajib:**

- Restore backup JSON dan media yang valid.
- Restore ketika JSON rusak.
- Restore ketika file media hilang atau rusak.
- Simulasikan kegagalan di tengah proses penulisan dan pastikan rollback berhasil.
- Uji snapshot yang tidak berisi file tertentu dan pastikan perilaku penghapusan/retensinya sesuai aturan.
- Uji nama file/path berbahaya.
- Pastikan backup gagal tidak menggantikan backup valid sebelumnya.
- Pastikan data aktif tetap utuh ketika validasi gagal.

Jangan mengklaim restore sudah aman sebelum skenario kegagalan tersebut diuji.

### 2.2 Lengkapi aksesibilitas drawer admin

**Temuan:** drawer mobile sudah memiliki tombol tutup, dukungan Escape, penguncian scroll, dan pengembalian fokus. Focus trap belum terlihat pada pemeriksaan sebelumnya.

**Instruksi perbaikan:**

1. Periksa implementasi drawer terbaru dan pastikan tidak ada perubahan yang membuat temuan lama tidak berlaku.
2. Saat drawer terbuka, batasi navigasi keyboard agar fokus tetap berada di dalam drawer.
3. Saat tombol Tab/Shift+Tab digunakan, fokus harus berpindah secara melingkar di antara elemen interaktif drawer.
4. Saat drawer ditutup, kembalikan fokus ke tombol pembuka jika elemen tersebut masih tersedia.
5. Pastikan Escape menutup drawer dan klik backdrop bekerja sesuai desain.
6. Terapkan atribut aksesibilitas yang tepat, misalnya `aria-expanded`, `aria-controls`, label yang jelas, dan pola dialog/modal yang sesuai.
7. Pastikan elemen di belakang drawer tidak dapat dioperasikan ketika drawer modal terbuka.
8. Jangan membuat focus trap custom jika komponen/library yang dipakai sudah menyediakan perilaku modal yang teruji. Hindari dua mekanisme fokus yang saling bertabrakan.

**Pengujian wajib:** navigasi Tab dan Shift+Tab, Escape, klik backdrop, pembukaan/penutupan berulang, pengembalian fokus, serta pemeriksaan screen reader/aksesibilitas dasar.

### 2.3 Verifikasi ulang perbaikan yang sudah diterapkan

Hasil pemeriksaan sebelumnya menemukan perubahan berikut. Jangan mengulang implementasinya jika sudah benar; verifikasi dan perbaiki hanya jika masih ada kekurangan:

- Navigasi admin mobile sudah menggunakan drawer.
- Backup sudah mencakup data JSON dan memiliki dukungan media.
- Package manager sudah diarahkan ke npm dan `package-lock.json` tersedia.
- Pengelolaan siswa sudah memiliki pembaruan per siswa/PATCH.
- Unggah foto massal sudah memiliki validasi format, ukuran, batas jumlah, dan pencegahan target ganda.
- Halaman pengaturan sudah dikelompokkan.
- Sonner sudah ditemukan dalam implementasi.
- Sudah ada test terkait backup, restore, PATCH siswa, dan unggah foto massal.

Periksa juga kompatibilitas endpoint lama, validasi server-side, pesan error, dan kemungkinan regresi. Jangan menganggap keberadaan file test berarti test telah lulus.

---

## 3. Rencana library: evaluasi lalu implementasikan secara selektif

Sebelum memasang dependency, periksa kebutuhan nyata, versi yang kompatibel, lisensi, ukuran bundle, dependency transitif, dan kemungkinan duplikasi dengan kode yang sudah ada.

### 3.1 shadcn/ui — prioritas tinggi untuk dashboard admin

Repository: https://github.com/shadcn-ui/ui  
Dokumentasi: https://ui.shadcn.com/docs

**Tujuan penggunaan:**
- Dialog dan konfirmasi tindakan.
- Dropdown menu dan context menu.
- Tooltip dan popover.
- Sheet/drawer.
- Tabs dan accordion.
- Select dan komponen form yang membutuhkan aksesibilitas konsisten.

**Instruksi:**
1. Periksa setup Tailwind CSS v4, alias TypeScript, struktur komponen, dan komponen UI yang sudah ada.
2. Gunakan CLI dan panduan shadcn/ui yang sesuai dengan versi proyek saat ini.
3. Tambahkan hanya komponen yang dibutuhkan; shadcn/ui bukan alasan untuk mengganti seluruh UI.
4. Prioritaskan pola interaksi admin yang belum konsisten atau masih custom dan rawan masalah aksesibilitas.
5. Pertahankan token desain IX-H: warna, border, radius, tipografi, spacing, dan shadow.
6. Hindari duplikasi dialog, dropdown, sheet, atau sistem form.
7. Periksa focus management, keyboard navigation, label, dan perilaku mobile.

### 3.2 Motion — prioritas tinggi untuk animasi React

Repository: https://github.com/motiondivision/motion  
Dokumentasi: https://motion.dev/docs/react

**Tujuan penggunaan:**
- Transisi halaman atau section jika memang dibutuhkan.
- Animasi masuk/keluar drawer dan dialog.
- Scroll reveal pada bagian publik.
- Hover/tap interaction.
- Transisi layout dan elemen UI.

**Instruksi:**
1. Untuk proyek React, evaluasi package `motion` dan API React dari dokumentasi versi terbaru; jangan otomatis memasang package lama `framer-motion`.
2. Gunakan Motion pada animasi yang membutuhkan orkestrasi/interaksi React.
3. CSS tetap boleh digunakan untuk transisi sederhana.
4. Periksa apakah komponen React Bits yang dipilih sudah memiliki animasi sendiri agar tidak menumpuk dua sistem.
5. Hormati preferensi `prefers-reduced-motion` untuk aksesibilitas, tanpa membuat mode performa berdasarkan kelas perangkat.
6. Jangan menambahkan animasi ke setiap elemen. Gunakan dengan tujuan visual dan interaksi yang jelas.

### 3.3 React Bits — prioritas tinggi secara selektif untuk website publik

Repository: https://github.com/DavidHDev/react-bits  
Dokumentasi: https://www.reactbits.dev/

**Tujuan penggunaan:**
- Efek teks untuk hero/judul.
- Spotlight atau efek kartu.
- Background interaktif.
- Particle effects.
- Card tilt dan hover.
- Elemen visual dekoratif yang mendukung tema IX-H.

**Instruksi:**
1. Pilih komponen berdasarkan kebutuhan desain website IX-H, bukan berdasarkan banyaknya efek yang tersedia.
2. Periksa source code, dependency, lisensi, dan cara instalasi setiap komponen.
3. Adaptasikan warna, ukuran, tipografi, dan interaksi agar konsisten dengan desain IX-H.
4. Jangan mengubah website menjadi kumpulan demo efek.
5. Pastikan teks, navigasi, dan konten tetap mudah dibaca dan dioperasikan.
6. Hindari efek yang saling bertabrakan atau menutupi konten.
7. Uji pada halaman sebenarnya, bukan hanya halaman demo.

### 3.4 Zod — evaluasi untuk validasi data

Repository: https://github.com/colinhacks/zod  
Dokumentasi: https://zod.dev/

Gunakan jika schema validasi saat ini tersebar, berulang, atau sulit dipelihara. Kandidat penggunaan: data siswa, berita, agenda, pengaturan, dan payload API.

- Periksa versi Zod dan kompatibilitas runtime/backend.
- Jika memungkinkan, gunakan schema bersama frontend dan backend tanpa membuat frontend menjadi satu-satunya lapisan validasi.
- Validasi server-side tetap wajib.
- Jangan menambahkan Zod jika validasi yang ada sudah sederhana, konsisten, dan aman.

### 3.5 React Hook Form — evaluasi untuk form kompleks

Repository: https://github.com/react-hook-form/react-hook-form  
Dokumentasi: https://react-hook-form.com/

Gunakan jika form berita, agenda, pengaturan, atau form admin lain memiliki banyak field, validasi, dan state yang sulit dikelola.

- Integrasikan dengan Zod hanya jika memang bermanfaat.
- Jangan mengganti semua form sederhana.
- Pertahankan perilaku submit, validasi, dan feedback yang sudah berjalan.
- Hindari menambah abstraksi yang justru membuat form lebih sulit dipahami.

### 3.6 Playwright — prioritas untuk end-to-end testing

Repository: https://github.com/microsoft/playwright  
Dokumentasi: https://playwright.dev/

Evaluasi dan siapkan pengujian alur pengguna yang paling penting:

- Login/logout admin.
- Navigasi drawer admin.
- Pengelolaan siswa.
- Unggah foto satuan dan massal.
- Pembuatan, pengeditan, dan publikasi berita.
- Agenda dan galeri.
- Buku tamu dan moderasi.
- Pengaturan dan backup/restore.
- Tampilan mobile dan desktop.

Jangan membuat test yang merusak data produksi. Gunakan database/direktori uji dan data dummy. Rahasia login harus disimpan melalui environment variable/secret, bukan ditulis langsung di repository.

### 3.7 Vitest — verifikasi test runner yang sudah ada

Repository: https://github.com/vitest-dev/vitest  
Dokumentasi: https://vitest.dev/

Periksa terlebih dahulu script dan konfigurasi test. Jika Vitest sudah terpasang, gunakan dan lengkapi; jangan memasang ulang. Jika belum ada dan cocok dengan konfigurasi Vite, pertimbangkan menggunakannya untuk unit test dan integration test.

Tambahkan atau lengkapi test untuk:
- Validasi schema.
- Utilitas dan fungsi data.
- Operasi PATCH siswa.
- Upload dan validasi file.
- Backup, restore, serta rollback.
- Komponen UI penting jika test environment tersedia.

### 3.8 TanStack Table — belum menjadi prioritas

Repository: https://github.com/TanStack/table  
Dokumentasi: https://tanstack.com/table/latest/docs

Data siswa saat ini sekitar 32 orang dan grid yang ada sudah memiliki pencarian/filter. **Jangan mengganti grid hanya untuk menggunakan library ini.** Pertimbangkan hanya jika kebutuhan sorting, pagination, grouping, column visibility, atau tabel administrasi kompleks benar-benar meningkat.

### 3.9 Recharts — opsional untuk analitik

Repository: https://github.com/recharts/recharts  
Dokumentasi: https://recharts.org/

Gunakan hanya jika dashboard memang mempunyai data analitik yang berguna, misalnya tren pengunjung, aktivitas buku tamu, berita, agenda, atau media.

- Pastikan data sumber benar dan bukan angka dummy.
- Grafik harus membantu pengambilan keputusan, bukan sekadar dekorasi.
- Periksa kompatibilitas React 19 dan dependency terkait.
- Pertimbangkan lazy loading halaman analitik.
- Jangan menambahkan grafik jika kartu statistik sederhana sudah cukup.

### 3.10 React Three Fiber + Drei — jangan migrasi sekarang tanpa alasan kuat

React Three Fiber: https://github.com/pmndrs/react-three-fiber  
Dokumentasi: https://r3f.docs.pmnd.rs/  
Drei: https://github.com/pmndrs/drei

Proyek sudah menggunakan Three.js. Pertahankan implementasi yang stabil. Lakukan proof of concept terpisah hanya jika integrasi scene dengan React memberi manfaat arsitektur yang jelas. Untuk React 19, periksa jalur R3F v9 dan kompatibilitas versi Drei. Jangan melakukan migrasi penuh hanya demi memakai library baru.

### 3.11 Sonner — sudah ditemukan, jangan pasang ulang

Repository: https://github.com/emilkowalski/sonner  
Dokumentasi: https://sonner.emilkowalski.com/

Sonner sudah ditemukan dalam source code hasil pemeriksaan sebelumnya. Verifikasi bahwa:
- Provider/toaster dipasang satu kali pada root yang tepat.
- Pesan sukses/gagal konsisten.
- Tidak ada sistem toast duplikat yang membingungkan.
- Pesan tidak membocorkan detail internal server.
- Notifikasi penting tetap dapat diakses.

Jangan menambahkan dependency Sonner kedua atau membuat sistem toast baru.

### 3.12 TanStack Virtual — belum diperlukan

Repository: https://github.com/TanStack/virtual  
Dokumentasi: https://tanstack.com/virtual/latest

Belum diperlukan untuk daftar siswa sekitar 32 orang. Evaluasi kembali hanya jika daftar menjadi sangat besar dan pengujian menunjukkan masalah rendering yang nyata.

---

## 4. Urutan pengerjaan yang disarankan

Kerjakan bertahap dan jangan mencampur semua perubahan dalam satu refactor besar.

### Tahap 1 — Audit kondisi terbaru
- Periksa dependency yang sudah terpasang.
- Verifikasi implementasi backup/restore.
- Verifikasi drawer dan aksesibilitasnya.
- Verifikasi PATCH siswa dan upload massal.
- Periksa konfigurasi npm, lockfile, build, dan test.
- Buat daftar gap dan rencana perubahan.

### Tahap 2 — Perbaikan backup dan drawer
- Selesaikan restore dengan staging dan rollback.
- Tetapkan perilaku file yang tidak ada di snapshot.
- Perbaiki retensi dan status backup media.
- Lengkapi focus trap dan aksesibilitas drawer.
- Tambahkan test untuk kondisi normal dan kegagalan.

### Tahap 3 — Fondasi UI admin
- Evaluasi dan terapkan shadcn/ui secara bertahap pada komponen yang membutuhkan.
- Pertahankan komponen custom yang sudah baik.
- Gunakan satu pola dialog, sheet, dropdown, dan feedback.
- Jangan mengubah seluruh dashboard sekaligus.

### Tahap 4 — Animasi dan visual publik
- Integrasikan Motion jika belum tersedia dan memang diperlukan.
- Pilih beberapa komponen React Bits yang paling cocok dengan tema IX-H.
- Adaptasikan komponen ke sistem desain.
- Jangan menumpuk animasi atau efek dekoratif tanpa tujuan.

### Tahap 5 — Validasi form dan testing
- Evaluasi Zod dan React Hook Form berdasarkan kompleksitas form aktual.
- Verifikasi Vitest yang ada atau siapkan jika belum tersedia.
- Siapkan Playwright untuk alur pengguna kritis.
- Buat test untuk perbaikan backup dan drawer.

### Tahap 6 — Library opsional
- Evaluasi TanStack Table, Recharts, R3F/Drei, dan TanStack Virtual berdasarkan kebutuhan nyata.
- Jika belum ada kebutuhan, jangan pasang.
- Catat alasan library ditunda agar dapat dievaluasi kembali nanti.

---

## 5. Pengujian dan kriteria penerimaan

Sebelum menyatakan tahap selesai, jalankan pemeriksaan yang tersedia dan laporkan hasil sebenarnya.

### Kualitas kode
- Instalasi dependency menggunakan npm dan lockfile yang konsisten.
- Build produksi berhasil.
- TypeScript/type check berhasil jika tersedia.
- Lint berhasil jika tersedia.
- Unit/integration test berhasil.
- Tidak ada dependency duplikat atau versi yang tidak kompatibel.
- Tidak ada error baru yang belum dijelaskan.

### Backup dan restore
- Backup JSON dan media berhasil.
- Backup parsial tidak dianggap valid.
- Restore valid berhasil.
- Restore gagal melakukan rollback.
- File/path berbahaya ditolak.
- Backup tidak dapat diakses publik.
- Retensi tidak menghapus satu-satunya salinan data.

### Dashboard admin
- Drawer dapat dioperasikan dengan mouse, touch, dan keyboard.
- Focus trap, Escape, backdrop, dan pengembalian fokus bekerja.
- PATCH siswa tidak menimpa data siswa lain.
- Upload massal mencegah target ganda dan melaporkan file yang gagal.
- Semua halaman admin utama tetap berfungsi.

### Website publik
- Hero, konten, galeri, berita, agenda, buku tamu, dan scene Three.js tetap berjalan.
- Efek Motion/React Bits tidak menghalangi interaksi.
- Tidak ada overflow horizontal yang tidak disengaja.
- Tampilan tetap konsisten dengan identitas IX-H.

### Performa
Uji pada HP Android kelas bawah, HP kelas menengah, dan desktop/laptop. Catat lag, waktu muat, konsumsi memori, CPU/GPU, serta halaman yang bermasalah. Jangan menghapus efek atau fitur secara sepihak. Jika ada masalah signifikan, laporkan bukti dan rekomendasi optimasi terlebih dahulu.

---

## 6. Format laporan akhir dari AI/developer

Setelah pengerjaan, berikan laporan ringkas dengan format:

1. **Perbaikan selesai:** daftar perubahan dan file utama yang disentuh.
2. **Library ditambahkan:** nama, versi, fungsi, alasan, dan lokasi penggunaannya.
3. **Library yang sudah tersedia:** sebutkan yang dipertahankan, termasuk Sonner jika masih digunakan.
4. **Library yang tidak jadi dipasang:** alasan teknis atau karena belum dibutuhkan.
5. **Pengujian:** perintah yang dijalankan dan hasil aktual build, type check, lint, unit test, serta E2E.
6. **Risiko/sisa pekerjaan:** masalah yang belum selesai dan alasannya.
7. **Dampak desain dan fitur:** pastikan tidak ada pengurangan fitur atau perubahan identitas visual tanpa persetujuan.
8. **Catatan deployment:** perubahan environment, migrasi, backup, atau langkah deployment jika ada.

Jangan menyatakan test lulus jika belum dijalankan. Jangan menyatakan fitur berfungsi hanya karena source code berhasil ditulis.

---

## 7. Batasan penting

- Jangan memasang semua library yang tercantum secara otomatis.
- Jangan memasang ulang Sonner jika sudah tersedia.
- Jangan mengganti TipTap atau Lucide React tanpa alasan kuat.
- Jangan migrasi Three.js ke React Three Fiber tanpa proof of concept dan persetujuan.
- Jangan mengganti grid siswa dengan tabel jika tidak ada kebutuhan nyata.
- Jangan menambahkan grafik dengan data dummy.
- Jangan membuat mode tampilan berbeda berdasarkan kelas perangkat.
- Jangan mengurangi animasi, efek 3D, atau fitur karena dugaan performa.
- Jangan mengubah desain utama IX-H secara sepihak.
- Jangan menghapus backup, file, data, atau komponen tanpa memastikan dampaknya.
- Jika ada keputusan besar, risiko kehilangan data, atau perubahan arsitektur, jelaskan dan minta persetujuan terlebih dahulu.

**Prinsip akhir:** perbaiki fondasi yang masih bermasalah, tambahkan library yang memberi manfaat nyata, pertahankan identitas visual dan fitur IX-H, lalu buktikan hasilnya melalui build dan pengujian.
