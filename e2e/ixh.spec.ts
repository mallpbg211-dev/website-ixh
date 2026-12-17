import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const E2E_PORT = 3105;
const E2E_BASE_URL = `http://127.0.0.1:${E2E_PORT}`;

// 1x1 PNG buffer untuk simulasi unggah foto terisolasi
const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
);

const E2E_USERNAME = process.env.E2E_ADMIN_USERNAME || 'e2e-cms-operator';
const E2E_PASSWORD = process.env.E2E_ADMIN_PASSWORD || crypto.randomBytes(16).toString('hex');
const E2E_SECRET = process.env.E2E_ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

let serverProc: ChildProcess | null = null;
let tempRootDir = '';

async function waitForServerReady(url: string, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/api/public/site`);
      if (res.ok) return;
    } catch {
      // coba lagi
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Isolated E2E server did not become ready at ${url}`);
}

async function loginAdmin(page: Page): Promise<void> {
  await page.goto(`${E2E_BASE_URL}/admin`, { waitUntil: 'networkidle' });
  await page.locator('#adm-user').fill(E2E_USERNAME);
  await page.locator('#adm-pass').fill(E2E_PASSWORD);
  await page.getByRole('button', { name: /Masuk ke CMS/i }).click();
  await expect(page.getByRole('heading', { name: /Dashboard Editorial IX-H/i })).toBeVisible();
}

test.describe.serial('IX-H Public & Admin E2E Flows (Isolated Store)', () => {
  test.beforeAll(async () => {
    tempRootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ixh-e2e-'));
    const contentRoot = path.join(tempRootDir, 'content');
    const uploadRoot = path.join(tempRootDir, 'uploads');
    const backupRoot = path.join(contentRoot, '.backup');
    const tsxBin = path.resolve(process.cwd(), 'node_modules/.bin/tsx');
    let serverLogs = '';
    serverProc = spawn(tsxBin, ['server.ts'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: String(E2E_PORT),
        SITE_ORIGIN: E2E_BASE_URL,
        ADMIN_USERNAME: E2E_USERNAME,
        ADMIN_PASSWORD: E2E_PASSWORD,
        ADMIN_SESSION_SECRET: E2E_SECRET,
        CONTENT_ROOT: contentRoot,
        UPLOAD_ROOT: uploadRoot,
        BACKUP_ROOT: backupRoot,
      },
      stdio: 'pipe',
    });
    serverProc.stderr?.on('data', (chunk) => {
      serverLogs += String(chunk);
    });

    try {
      await waitForServerReady(E2E_BASE_URL);
    } catch (err) {
      throw new Error(`${err instanceof Error ? err.message : String(err)}\nServer stderr:\n${serverLogs}`);
    }
  });

  test.afterAll(async () => {
    if (serverProc && !serverProc.killed) {
      serverProc.kill('SIGTERM');
      await new Promise((r) => setTimeout(r, 400));
    }
    if (tempRootDir && fs.existsSync(tempRootDir)) {
      fs.rmSync(tempRootDir, { recursive: true, force: true });
    }
  });

  test('website publik merender beranda, Monumen 3D, navigasi halaman, serta bebas horizontal overflow (desktop & mobile)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${E2E_BASE_URL}/`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const monument = page.locator('#lambang-3d');
    await monument.scrollIntoViewIfNeeded();
    await expect(page.locator('#lambang-3d canvas')).toBeVisible({ timeout: 15_000 });

    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(desktopOverflow).toBeLessThanOrEqual(1);

    for (const route of ['/tentang-kami', '/anggota', '/struktur', '/galeri', '/berita', '/agenda', '/buku-tamu']) {
      await page.goto(`${E2E_BASE_URL}${route}`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    }

    // Pastikan direktori backup privat tidak pernah dapat diakses secara publik
    for (const forbiddenPath of ['/.backup', '/.backup/.backup-manifest.json', '/content/.backup']) {
      const res = await page.request.get(`${E2E_BASE_URL}${forbiddenPath}`);
      expect([403, 404]).toContain(res.status());
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${E2E_BASE_URL}/`, { waitUntil: 'networkidle' });
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(mobileOverflow).toBeLessThanOrEqual(1);
  });

  test('pengunjung mengirim buku tamu lalu admin login, moderasi setujui, dan pesan tampil publik', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${E2E_BASE_URL}/buku-tamu`, { waitUntil: 'networkidle' });

    const sender = `Tamu Uji ${Date.now().toString().slice(-4)}`;
    await page.locator('#gb-name').fill(sender);
    await page.locator('#gb-role').fill('Alumni');
    await page.locator('#gb-message').fill('Semangat terus kelas IX-H SPENSARI!');
    await page.getByRole('button', { name: /Kirim Pesan/i }).click();
    await expect(page.locator('[role="status"]')).toBeVisible();

    await loginAdmin(page);

    await page.getByRole('button', { name: /Buku Tamu/i }).click();
    await expect(page.getByText(sender)).toBeVisible();
    await page.getByRole('button', { name: /Setujui/i }).first().click();

    await page.goto(`${E2E_BASE_URL}/buku-tamu`, { waitUntil: 'networkidle' });
    await expect(page.getByText(sender)).toBeVisible();
  });

  test('aksesibilitas drawer mobile admin: Tab/Shift+Tab focus trap, Escape & backdrop klik', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAdmin(page);

    const menuBtn = page.getByRole('button', { name: 'Buka menu navigasi admin' });
    await expect(menuBtn).toBeVisible();
    await menuBtn.click();

    const drawer = page.locator('#admin-mobile-drawer');
    await expect(drawer).toBeVisible();
    await expect(page.locator('button[aria-controls="admin-mobile-drawer"]')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    // Saat drawer modal terbuka, elemen di belakang drawer otomatis disembunyikan dari accessibility tree
    await expect(menuBtn).toHaveCount(0);

    // Tab berulang -> fokus wajib tetap di dalam drawer
    for (let i = 0; i < 16; i++) {
      await page.keyboard.press('Tab');
      const insideDrawer = await page.evaluate(() => {
        const el = document.activeElement;
        const d = document.getElementById('admin-mobile-drawer');
        return Boolean(el && d && d.contains(el));
      });
      expect(insideDrawer).toBe(true);
    }

    // Shift+Tab -> fokus tetap di dalam drawer
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Shift+Tab');
      const insideDrawer = await page.evaluate(() => {
        const el = document.activeElement;
        const d = document.getElementById('admin-mobile-drawer');
        return Boolean(el && d && d.contains(el));
      });
      expect(insideDrawer).toBe(true);
    }

    // Escape menutup drawer dan mengembalikan fokus ke tombol pembuka
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(menuBtn).toBeFocused();

    // Buka ulang dan tutup lewat klik backdrop di kanan drawer
    await menuBtn.click();
    await expect(drawer).toBeVisible();
    await page.mouse.click(375, 420);
    await expect(drawer).toBeHidden();
  });

  test('siswa (satuan PATCH + unggah massal), berita (buat-sunting-terbit-hapus), agenda & galeri, pengaturan tabs + backup/restore, serta logout', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await loginAdmin(page);

    // 1. Direktori 32 Siswa: simpan nama + unggah foto satuan (PATCH) + unggah massal
    await page.getByRole('button', { name: 'Direktori 32 Siswa' }).click();
    const studentNameInput = page.getByPlaceholder('Nama lengkap siswa #01');
    await studentNameInput.fill('Ahmad E2E IX-H');
    await page.getByRole('button', { name: 'Simpan Perubahan' }).click();
    await expect(page.getByRole('button', { name: 'Simpan 32 Data' })).toBeVisible();

    const singleUploadInput = page
      .locator('input[type="file"][accept="image/jpeg,image/png,image/webp,image/gif"]:not([multiple])')
      .first();
    await singleUploadInput.setInputFiles({
      name: '01-ahmad.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });
    await expect(page.getByText(/Foto 1\/32/)).toBeVisible({ timeout: 10_000 });

    const bulkUploadInput = page.locator('input[type="file"][multiple]').first();
    await bulkUploadInput.setInputFiles([
      { name: '02-budi.png', mimeType: 'image/png', buffer: TINY_PNG_BUFFER },
      { name: '03-citra.png', mimeType: 'image/png', buffer: TINY_PNG_BUFFER },
    ]);
    await expect(page.getByText(/Antrean Unggah Foto Massal \(2 foto\)/)).toBeVisible();
    await page.getByRole('button', { name: /Unggah & Simpan \(2 foto\)/i }).click();
    await expect(page.getByText(/Foto 3\/32/)).toBeVisible({ timeout: 15_000 });

    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Direktori 32 Siswa' }).click();
    await expect(page.getByPlaceholder('Nama lengkap siswa #01')).toHaveValue('Ahmad E2E IX-H');
    await expect(page.getByText(/Foto 3\/32/)).toBeVisible();

    // 2. Berita & Pengumuman: buat draf -> sunting -> terbitkan -> cek publik -> hapus via AlertDialog
    await page.getByRole('button', { name: 'Berita & Pengumuman' }).click();
    await page.getByRole('button', { name: 'Buat Artikel' }).click();
    const articleTitle = `Laporan Uji E2E IX-H ${Date.now().toString().slice(-4)}`;
    await page.locator('#art-title').fill(articleTitle);
    await page.locator('#art-excerpt').fill('Ringkasan singkat artikel uji E2E resmi kelas IX-H SPENSARI.');
    await page.getByRole('button', { name: 'Simpan Draf' }).click();
    await expect(page.getByRole('heading', { name: articleTitle })).toBeVisible();

    const articleRow = page.locator('div', { hasText: articleTitle }).filter({ has: page.getByRole('button', { name: 'Sunting' }) }).last();
    await articleRow.getByRole('button', { name: 'Sunting' }).click();
    const editorBody = page.locator('.ProseMirror').first();
    await editorBody.click();
    await page.keyboard.type('Isi berita lengkap kelas IX-H SMPN 1 Bojongsari untuk verifikasi alur publikasi editorial.');
    await page.locator('#art-status').selectOption('published');
    await page.getByRole('button', { name: 'Terbitkan' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();

    // Cek artikel tampil di halaman publik /berita dan detail /berita/:slug + JSON-LD server <head>
    await page.goto(`${E2E_BASE_URL}/berita`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('link', { name: articleTitle, exact: true }).first()).toBeVisible();
    await page.getByRole('link', { name: articleTitle, exact: true }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: articleTitle })).toBeVisible();
    await expect(page.getByText(/Isi berita lengkap kelas IX-H SMPN 1 Bojongsari/)).toBeVisible();
    await expect(page.locator('article script[type="application/ld+json"]')).toHaveCount(0);
    await page.reload({ waitUntil: 'networkidle' });
    const headJsonLd = await page.locator('head script[type="application/ld+json"]').textContent();
    expect(headJsonLd).toContain('NewsArticle');

    await page.goto(`${E2E_BASE_URL}/admin`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Berita & Pengumuman' }).click();
    await page.getByRole('button', { name: `Hapus ${articleTitle}` }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.getByRole('button', { name: /Ya, Hapus/i }).click();
    await expect(page.getByRole('heading', { name: articleTitle })).toBeHidden();

    // 3. Agenda & Acara: buat agenda lalu hapus via AlertDialog
    await page.getByRole('button', { name: 'Agenda & Acara' }).click();
    const eventTitle = `Rapat Kelas E2E ${Date.now().toString().slice(-4)}`;
    await page.getByPlaceholder('Nama acara *').fill(eventTitle);
    await page.locator('input[type="date"]').fill('2026-12-20');
    await page.getByPlaceholder('Lokasi').fill('Ruang IX-H');
    await page.getByRole('button', { name: 'Terbitkan Agenda' }).click();
    await expect(page.getByText(eventTitle)).toBeVisible();

    const eventRow = page.locator('div', { hasText: eventTitle }).filter({ has: page.getByRole('button', { name: 'Hapus' }) }).last();
    await eventRow.getByRole('button', { name: 'Hapus' }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.getByRole('button', { name: /Ya, Hapus/i }).click();
    await expect(page.getByRole('alertdialog')).toBeHidden();
    await expect(page.getByText(eventTitle, { exact: true })).toBeHidden();

    // 4. Galeri & Media: unggah foto, tambahkan ke galeri, lalu hapus via AlertDialog
    await page.getByRole('button', { name: 'Galeri & Media' }).click();
    const galTitle = `Dokumentasi E2E ${Date.now().toString().slice(-4)}`;
    const galleryUploadInput = page.locator('input[type="file"][accept="image/jpeg,image/png,image/webp"]').first();
    await galleryUploadInput.setInputFiles({
      name: 'galeri-e2e.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });
    const galUrlInput = page.getByPlaceholder('URL Foto (atau pilih dari Media terunggah) *');
    await expect(galUrlInput).toHaveValue(/\/uploads\//, { timeout: 10_000 });
    await page.getByPlaceholder('Judul foto (opsional)').fill(galTitle);
    await page.getByRole('button', { name: 'Tambahkan ke Galeri' }).click();
    await expect(page.getByText(galTitle, { exact: true })).toBeVisible();

    const galCard = page.locator('div', { hasText: galTitle }).filter({ has: page.getByRole('button', { name: 'Hapus' }) }).last();
    await galCard.getByRole('button', { name: 'Hapus' }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.getByRole('button', { name: /Ya, Hapus/i }).click();
    await expect(page.getByRole('alertdialog')).toBeHidden();
    await expect(page.getByText(galTitle, { exact: true })).toBeHidden();

    // 5. Pengaturan Tabs + Backup & Restore melalui AlertDialog
    await page.getByRole('button', { name: 'Pengaturan Situs' }).click();
    const schoolInput = page.locator('label:has-text("Nama Sekolah") + input');
    await schoolInput.fill('SMPN 1 Bojongsari Backup V1');
    await page.getByRole('button', { name: 'Simpan Pengaturan' }).click();

    await page.getByRole('tab', { name: /Cadangan Data/i }).click();
    await page.getByRole('button', { name: /Buat Cadangan Sekarang/i }).click();
    await expect(page.getByRole('button', { name: 'Pulihkan Snapshot' })).toBeVisible();

    await page.getByRole('tab', { name: /Identitas Kelas/i }).click();
    await schoolInput.fill('SMPN 1 Bojongsari Sementara V2');
    await page.getByRole('button', { name: 'Simpan Pengaturan' }).click();

    await page.getByRole('tab', { name: /Cadangan Data/i }).click();
    await page.getByRole('button', { name: 'Pulihkan Snapshot' }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.getByRole('button', { name: /Ya, Pulihkan Sekarang/i }).click();
    await expect(page.getByRole('alertdialog')).toBeHidden();

    await page.getByRole('tab', { name: /Identitas Kelas/i }).click();
    await expect(schoolInput).toHaveValue('SMPN 1 Bojongsari Backup V1');

    // 6. Logout admin
    await page.getByRole('button', { name: /Keluar/i }).click();
    await expect(page.getByRole('heading', { name: /Masuk Panel Admin IX-H/i })).toBeVisible();
  });

  test('video galeri (YouTube random + MP4 stream), Google Maps link, dan Media Sosial showcase di beranda', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await loginAdmin(page);

    // 1. Tambah video YouTube kategori Random & uji consent wajib sebelum publish
    await page.getByRole('button', { name: 'Galeri & Media' }).click();
    await page.getByRole('radio', { name: 'Video' }).click();
    const ytTitle = `Momen Random E2E ${Date.now().toString().slice(-4)}`;
    await page.locator('#gal-video-title').fill(ytTitle);
    await page.locator('#gal-video-category').selectOption('random');
    await page.locator('#gal-video-date').fill('2026-10-14');
    await page.locator('#gal-youtube-url').fill('https://youtu.be/dQw4w9WgXcQ');
    await page.getByLabel(/Semua orang yang tampil di video telah menyetujui/i).check();
    await page.getByRole('button', { name: 'Terbitkan Video ke Galeri' }).click();
    await expect(page.getByText(ytTitle, { exact: true })).toBeVisible({ timeout: 10_000 });

    // 2. Unggah video MP4 (mock buffer dengan header magic bytes ftyp) & terbitkan
    const mp4Buf = Buffer.alloc(128);
    mp4Buf.writeUInt32BE(20, 0);
    mp4Buf.write('ftypisom', 4, 'ascii');
    await page.getByRole('button', { name: 'Unggah File (MP4/WebM)' }).click();
    const mp4Title = `Klip MP4 E2E ${Date.now().toString().slice(-4)}`;
    await page.locator('#gal-video-title').fill(mp4Title);
    await page.locator('#gal-video-category').selectOption('kegiatan');
    await page.locator('input[type="file"][accept="video/mp4,video/webm,.mp4,.webm"]').setInputFiles({
      name: 'klip-e2e.mp4',
      mimeType: 'video/mp4',
      buffer: mp4Buf,
    });
    await expect(page.getByText(/Video siap: \/uploads\/videos\/.+\.mp4/)).toBeVisible({
      timeout: 10_000,
    });
    await page.getByLabel(/Semua orang yang tampil di video telah menyetujui/i).check();
    await page.getByRole('button', { name: 'Terbitkan Video ke Galeri' }).click();
    await expect(page.getByText(mp4Title, { exact: true })).toBeVisible({ timeout: 10_000 });

    // Ambil URL MP4 untuk verifikasi HTTP 206 Range nanti
    const uploadedMp4Path = await page.evaluate(async () => {
      const res = await fetch('/api/public/site');
      const json = (await res.json()) as {
        gallery: Array<{ title: string; videoUrl?: string }>;
      };
      return json.gallery.find((g) => g.videoUrl)?.videoUrl ?? '';
    });
    expect(uploadedMp4Path).toMatch(/^\/uploads\/videos\/.+\.mp4$/);

    // Verifikasi HTTP 206 Partial Content pada file video terunggah
    const rangeRes = await page.request.get(`${E2E_BASE_URL}${uploadedMp4Path}`, {
      headers: { Range: 'bytes=0-31' },
    });
    expect(rangeRes.status()).toBe(206);
    expect(rangeRes.headers()['x-content-type-options']).toBe('nosniff');

    // 3. Pengaturan: set Google Maps URL + unggah screenshot Instagram Showcase
    await page.getByRole('button', { name: 'Pengaturan Situs' }).click();
    await page.locator('#settings-maps-url').fill('https://maps.app.goo.gl/ixhBojongsariE2E');

    await page.getByRole('tab', { name: /Media Sosial/i }).click();
    await page.locator('#showcase-url-instagram').fill('https://www.instagram.com/9h_spendaboj/');
    const igCard = page.locator('div.rounded-2xl', { has: page.locator('#showcase-url-instagram') });
    await igCard.getByLabel('Tampilkan di Beranda').check();
    await igCard.locator('input[type="file"][accept="image/jpeg,image/png,image/webp"]').setInputFiles({
      name: 'ig-showcase-e2e.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });
    await expect(igCard.getByRole('button', { name: /Hapus Gambar/i })).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Simpan Pengaturan' }).click();
    await expect(page.getByText(/Pengaturan situs berhasil disimpan/i).first()).toBeVisible({ timeout: 10_000 });

    // 4. Cek Halaman Publik: /galeri (filter Video + Camcorder ● REC + ShareControl) & HomePage (Maps + Media Sosial)
    await page.goto(`${E2E_BASE_URL}/galeri`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /^Video \(/i }).click();
    await expect(page.getByText(ytTitle)).toBeVisible();
    await expect(page.getByText(mp4Title)).toBeVisible();

    await page.getByRole('button', { name: new RegExp(`Lihat video: ${ytTitle}`, 'i') }).click();
    const lightbox = page.getByRole('dialog');
    await expect(lightbox).toBeVisible();
    await expect(lightbox.getByText('REC')).toBeVisible();
    await expect(lightbox.getByRole('button', { name: /Salin tautan/i })).toBeVisible();
    await lightbox.getByRole('button', { name: 'Tutup lightbox' }).click();

    // Cek Beranda: Media Sosial section & tombol Google Maps
    await page.goto(`${E2E_BASE_URL}/`, { waitUntil: 'networkidle' });
    await expect(page.locator('#media-sosial')).toBeVisible();
    await expect(page.locator('#media-sosial').getByText(/Tangkapan layar per/i)).toBeVisible();
    await expect(page.getByRole('link', { name: /Buka di Google Maps/i }).first()).toHaveAttribute(
      'href',
      'https://maps.app.goo.gl/ixhBojongsariE2E',
    );

    // 5. Bersihkan item video uji di admin
    await page.goto(`${E2E_BASE_URL}/admin`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Galeri & Media' }).click();
    for (const t of [ytTitle, mp4Title]) {
      const card = page.locator('div', { hasText: t }).filter({ has: page.getByRole('button', { name: 'Hapus' }) }).last();
      await card.getByRole('button', { name: 'Hapus' }).click();
      await page.getByRole('button', { name: /Ya, Hapus/i }).click();
      await expect(page.getByText(t, { exact: true })).toBeHidden();
    }
  });
});
