import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  ExternalLink,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
  Save,
  School,
  Share2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatFileSize } from '../../lib/articleDoc';
import {
  formatIndonesianDate,
  formatShowcaseUpdatedMonthYear,
  getDefaultShowcaseAltText,
  validateGoogleMapsUrl,
  validateSocialShowcaseInput,
} from '../../lib/cmsLogic';
import type {
  BackupStatusSummary,
  MediaAsset,
  PageBannerKey,
  SiteSettings,
  SocialShowcaseConfig,
} from '../../lib/types';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../ui/alert-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';

type SettingsSection = 'identity' | 'appearance' | 'banners' | 'social' | 'backup';

interface AdminSettingsPanelProps {
  settingsForm: SiteSettings;
  onChangeSettings: (next: SiteSettings) => void;
  onSaveSettings: (e: React.FormEvent) => Promise<void> | void;
  csrfToken: string;
  onUploadMediaFile: (file: File, altText: string, credit: string) => Promise<MediaAsset>;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
  onAfterRestore?: () => void;
}

export function AdminSettingsPanel({
  settingsForm,
  onChangeSettings,
  onSaveSettings,
  csrfToken,
  onUploadMediaFile,
  onNotifySuccess,
  onNotifyError,
  onAfterRestore,
}: AdminSettingsPanelProps) {
  const [section, setSection] = useState<SettingsSection>('identity');
  const [saving, setSaving] = useState(false);

  const [backupSummary, setBackupSummary] = useState<BackupStatusSummary | null>(null);
  const [loadingBackup, setLoadingBackup] = useState(false);
  const [runningBackup, setRunningBackup] = useState(false);

  const [restoreDate, setRestoreDate] = useState('');
  const [restoreMedia, setRestoreMedia] = useState(true);
  const [includeVideosBackup, setIncludeVideosBackup] = useState(false);
  const [restoreDialogOpen, setRestoreDialogOpen] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);

  const [uploadingShowcase, setUploadingShowcase] = useState<'instagram' | 'tiktok' | null>(null);
  const [pendingClearShowcase, setPendingClearShowcase] = useState<'instagram' | 'tiktok' | null>(
    null,
  );

  const syncRestoreDefaults = (summary: BackupStatusSummary) => {
    const firstDate = summary.availableDates[0] ?? '';
    setRestoreDate((prev) => (prev && summary.availableDates.includes(prev) ? prev : firstDate));
    const target = prevOrFirst(restoreDate, summary.availableDates);
    setRestoreMedia(target ? summary.mediaDates.includes(target) : false);
  };

  function prevOrFirst(current: string, list: string[]): string {
    return current && list.includes(current) ? current : (list[0] ?? '');
  }

  const loadBackupSummary = async () => {
    setLoadingBackup(true);
    try {
      const res = await fetch('/api/admin/backups', { cache: 'no-store' });
      if (!res.ok) throw new Error('Gagal memuat status cadangan.');
      const json = (await res.json()) as BackupStatusSummary;
      setBackupSummary(json);
      syncRestoreDefaults(json);
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Gagal memuat status cadangan.');
    } finally {
      setLoadingBackup(false);
    }
  };

  useEffect(() => {
    if (section === 'backup' && !backupSummary && !loadingBackup) {
      void loadBackupSummary();
    }
  }, [section]);

  const handleRunManualBackup = async () => {
    setRunningBackup(true);
    try {
      const headers = new Headers({ 'Content-Type': 'application/json' });
      if (csrfToken) headers.set('X-CSRF-Token', csrfToken);
      const res = await fetch('/api/admin/backups', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          includeMedia: true,
          includeVideos: includeVideosBackup,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        record?: {
          status: string;
          jsonFiles: number;
          mediaFiles: number;
          mediaIncluded?: boolean;
          videosIncluded?: boolean;
          error?: string;
        };
        summary?: BackupStatusSummary;
      };
      if (!res.ok) {
        throw new Error(json.error || 'Gagal membuat cadangan.');
      }
      if (json.summary) {
        setBackupSummary(json.summary);
        syncRestoreDefaults(json.summary);
      }
      if (json.record?.status === 'failed' || json.record?.status === 'partial') {
        onNotifyError(`Cadangan gagal disimpan: ${json.record.error || 'periksa riwayat log.'}`);
      } else {
        const videoNote = json.record?.videosIncluded ? ' + video' : '';
        const mediaText = json.record?.mediaIncluded === false
          ? 'cadangan media dinonaktifkan'
          : `${json.record?.mediaFiles ?? 0} media${videoNote} tersimpan`;
        onNotifySuccess(
          `Cadangan selesai: ${json.record?.jsonFiles ?? 0} berkas JSON (${mediaText}).`,
        );
      }
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Gagal menjalankan cadangan manual.');
    } finally {
      setRunningBackup(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreDate) return;
    setRestoringBackup(true);
    try {
      const headers = new Headers({ 'Content-Type': 'application/json' });
      if (csrfToken) headers.set('X-CSRF-Token', csrfToken);
      const hasMediaSnapshot = Boolean(backupSummary?.mediaDates.includes(restoreDate));
      const res = await fetch('/api/admin/backups/restore', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          dateKey: restoreDate,
          restoreMedia: hasMediaSnapshot && restoreMedia,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        result?: {
          dateKey: string;
          restoredJsonFiles: number;
          restoredMediaFiles: number;
        };
        summary?: BackupStatusSummary;
      };
      if (!res.ok) {
        throw new Error(json.error || 'Pemulihan snapshot gagal.');
      }
      if (json.summary) {
        setBackupSummary(json.summary);
        syncRestoreDefaults(json.summary);
      }
      setRestoreDialogOpen(false);
      onNotifySuccess(
        `Snapshot ${json.result?.dateKey ?? restoreDate} berhasil dipulihkan (${json.result?.restoredJsonFiles ?? 0} JSON, ${json.result?.restoredMediaFiles ?? 0} media).`,
      );
      onAfterRestore?.();
    } catch (err) {
      onNotifyError(
        err instanceof Error
          ? err.message
          : 'Pemulihan snapshot gagal dan data aktif dikembalikan seperti semula.',
      );
    } finally {
      setRestoringBackup(false);
    }
  };

  const getShowcaseConfig = (platform: 'instagram' | 'tiktok'): SocialShowcaseConfig => {
    const existing =
      platform === 'instagram' ? settingsForm.instagramShowcase : settingsForm.tiktokShowcase;
    return {
      enabled: existing?.enabled ?? false,
      profileUrl:
        existing?.profileUrl ??
        (platform === 'instagram' ? settingsForm.instagramUrl || '' : settingsForm.tiktokUrl || ''),
      screenshotUrl: existing?.screenshotUrl ?? '',
      altText: existing?.altText ?? getDefaultShowcaseAltText(platform),
      screenshotUpdatedAt: existing?.screenshotUpdatedAt ?? '',
    };
  };

  const updateShowcaseConfig = (
    platform: 'instagram' | 'tiktok',
    patch: Partial<SocialShowcaseConfig>,
  ) => {
    const current = getShowcaseConfig(platform);
    const next: SocialShowcaseConfig = { ...current, ...patch };
    if (platform === 'instagram') {
      onChangeSettings({ ...settingsForm, instagramShowcase: next });
    } else {
      onChangeSettings({ ...settingsForm, tiktokShowcase: next });
    }
  };

  const handleUploadShowcaseScreenshot = async (
    platform: 'instagram' | 'tiktok',
    file: File | undefined,
  ) => {
    if (!file) return;
    setUploadingShowcase(platform);
    try {
      const current = getShowcaseConfig(platform);
      const altText = current.altText?.trim() || getDefaultShowcaseAltText(platform);
      const asset = await onUploadMediaFile(
        file,
        altText,
        platform === 'instagram' ? 'Feed Instagram IX-H' : 'Feed TikTok IX-H',
      );
      updateShowcaseConfig(platform, {
        screenshotUrl: asset.url,
        altText,
        screenshotUpdatedAt: new Date().toISOString(),
      });
      toast.success(
        `Tangkapan layar ${platform === 'instagram' ? 'Instagram' : 'TikTok'} terunggah. Klik "Simpan Pengaturan" untuk menerapkan.`,
      );
    } catch (err) {
      onNotifyError(err instanceof Error ? err.message : 'Gagal mengunggah tangkapan layar.');
    } finally {
      setUploadingShowcase(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const mapsCheck = validateGoogleMapsUrl(settingsForm.mapsUrl);
    if (!mapsCheck.valid) {
      onNotifyError(mapsCheck.error);
      return;
    }
    const igCheck = validateSocialShowcaseInput('instagram', settingsForm.instagramShowcase);
    if (!igCheck.valid) {
      onNotifyError(igCheck.error);
      return;
    }
    const ttCheck = validateSocialShowcaseInput('tiktok', settingsForm.tiktokShowcase);
    if (!ttCheck.valid) {
      onNotifyError(ttCheck.error);
      return;
    }
    setSaving(true);
    try {
      await onSaveSettings(e);
    } finally {
      setSaving(false);
    }
  };

  const mapsPreviewCheck = validateGoogleMapsUrl(settingsForm.mapsUrl);

  const tabs: Array<{ id: SettingsSection; label: string; icon: React.ReactNode }> = [
    { id: 'identity', label: 'Identitas Kelas', icon: <School size={14} /> },
    { id: 'appearance', label: 'Tampilan & Visi', icon: <Sparkles size={14} /> },
    { id: 'banners', label: 'Banner Halaman', icon: <ImageIcon size={14} /> },
    { id: 'social', label: 'Media Sosial', icon: <Share2 size={14} /> },
    { id: 'backup', label: 'Cadangan Data', icon: <DatabaseBackup size={14} /> },
  ];

  const selectedDateHasMedia = Boolean(
    restoreDate && backupSummary?.mediaDates.includes(restoreDate),
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#17365D]">Pengaturan Situs IX-H</h1>
          <p className="text-xs text-slate-600 mt-1">
            Pengaturan dikelompokkan berdasarkan fungsi agar mudah dikelola tanpa menggulir halaman terlalu panjang.
          </p>
        </div>
        {section !== 'backup' && (
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-[#F5A31A] hover:bg-[#e5940d] text-[#17365D] px-6 py-3 text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors disabled:opacity-60"
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        )}
      </div>

      <Tabs
        value={section}
        onValueChange={(value) => setSection(value as SettingsSection)}
        className="space-y-6"
      >
        <TabsList aria-label="Kelompok Pengaturan Situs" className="w-fit">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id}>
              {tab.icon}
              <span>{tab.label}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        {/* 1. IDENTITAS KELAS */}
        <TabsContent value="identity">
        <section className="rounded-3xl bg-white p-6 ixh-shadow-card space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-extrabold text-[#17365D]">Identitas &amp; Kontak Kelas</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Informasi dasar sekolah, wali kelas, periode akademik, dan penghitung hari kebersamaan kelas.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold text-[#17365D] mb-1">Nama Sekolah</label>
              <input
                type="text"
                value={settingsForm.schoolName}
                onChange={(e) => onChangeSettings({ ...settingsForm, schoolName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#17365D] mb-1">Wali Kelas</label>
              <input
                type="text"
                value={settingsForm.homeroomTeacher}
                onChange={(e) =>
                  onChangeSettings({ ...settingsForm, homeroomTeacher: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#17365D] mb-1">Email Kelas</label>
              <input
                type="email"
                value={settingsForm.classEmail}
                onChange={(e) => onChangeSettings({ ...settingsForm, classEmail: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#17365D] mb-1">Periode Akademik</label>
              <input
                type="text"
                value={settingsForm.academicPeriod}
                onChange={(e) =>
                  onChangeSettings({ ...settingsForm, academicPeriod: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="settings-class-start-date"
                className="block text-xs font-bold text-[#17365D] mb-1"
              >
                Tanggal Mulai Kebersamaan Kelas (Opsional)
              </label>
              <input
                id="settings-class-start-date"
                type="date"
                value={settingsForm.classStartDate ?? ''}
                onChange={(e) =>
                  onChangeSettings({ ...settingsForm, classStartDate: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Jika diisi, statistik &ldquo;Hari Bersama IX-H&rdquo; akan dihitung otomatis di beranda.
              </p>
            </div>
            <div>
              <label
                htmlFor="settings-maps-url"
                className="block text-xs font-bold text-[#17365D] mb-1"
              >
                Tautan Google Maps Sekolah
              </label>
              <div className="relative">
                <input
                  id="settings-maps-url"
                  type="url"
                  value={settingsForm.mapsUrl ?? ''}
                  onChange={(e) => onChangeSettings({ ...settingsForm, mapsUrl: e.target.value })}
                  placeholder="https://maps.app.goo.gl/... atau https://www.google.com/maps/..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-mono pr-10"
                />
                <MapPin
                  size={16}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                  aria-hidden="true"
                />
              </div>
              {!mapsPreviewCheck.valid ? (
                <p className="mt-1 text-[11px] font-semibold text-rose-600">
                  {mapsPreviewCheck.error}
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-slate-500">
                  Ditampilkan sebagai tombol tautan langsung (tanpa embed iframe peta). Kosongkan untuk menyembunyikan tombol.
                </p>
              )}
            </div>
          </div>
        </section>
        </TabsContent>

        {/* 2. TAMPILAN & VISI */}
        <TabsContent value="appearance">
        <section className="rounded-3xl bg-white p-6 ixh-shadow-card space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-extrabold text-[#17365D]">Tampilan Hero, Motto &amp; Visi</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mengatur animasi motto, kalimat pembuka di halaman depan, dan pernyataan visi kelas.
            </p>
          </div>

          <div className="space-y-5">
            <label className="inline-flex items-center gap-2.5 text-xs font-bold text-[#17365D] rounded-2xl bg-[#EAF1F8]/60 px-4 py-3 border border-[#17365D]/10">
              <input
                type="checkbox"
                checked={settingsForm.mottoAnimationEnabled !== false}
                onChange={(e) =>
                  onChangeSettings({ ...settingsForm, mottoAnimationEnabled: e.target.checked })
                }
              />
              <span>Aktifkan animasi ketik &amp; pergantian motto di beranda</span>
            </label>

            <div>
              <label className="block text-xs font-bold text-[#17365D] mb-1">Paragraf Intro Hero</label>
              <textarea
                rows={3}
                value={settingsForm.heroIntro}
                onChange={(e) => onChangeSettings({ ...settingsForm, heroIntro: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#17365D] mb-1">Visi Kelas</label>
              <textarea
                rows={3}
                value={settingsForm.vision}
                onChange={(e) => onChangeSettings({ ...settingsForm, vision: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="pt-2 border-t border-slate-100">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-[#17365D]">
                <input
                  type="checkbox"
                  checked={settingsForm.copyApproved}
                  onChange={(e) =>
                    onChangeSettings({ ...settingsForm, copyApproved: e.target.checked })
                  }
                />
                <CheckCircle2 size={15} className="text-emerald-600" />
                <span>Teks draft Lampiran A telah disetujui final oleh pemilik kelas</span>
              </label>
            </div>
          </div>
        </section>
        </TabsContent>

        {/* 3. BANNER HALAMAN DALAM */}
        <TabsContent value="banners">
        <section className="rounded-3xl bg-white p-6 ixh-shadow-card space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-extrabold text-[#17365D]">Banner Halaman Dalam (Opsional)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Kosongkan untuk memakai foto hero utama. Gunakan path internal (mis. <code>/uploads/...</code> atau <code>/assets/...</code>).
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {([
              { key: 'about', label: 'Tentang Kami' },
              { key: 'students', label: 'Anggota Kelas' },
              { key: 'structure', label: 'Struktur Kelas' },
              { key: 'gallery', label: 'Galeri Foto' },
              { key: 'news', label: 'Arsip Berita' },
              { key: 'events', label: 'Agenda & Acara' },
              { key: 'guestbook', label: 'Buku Tamu' },
            ] as Array<{ key: PageBannerKey; label: string }>).map(({ key, label }) => (
              <div key={key}>
                <label className="block text-xs font-bold text-[#17365D] mb-1">
                  {label}
                </label>
                <input
                  type="text"
                  value={settingsForm.pageBanners?.[key] ?? ''}
                  onChange={(e) =>
                    onChangeSettings({
                      ...settingsForm,
                      pageBanners: {
                        ...(settingsForm.pageBanners ?? {}),
                        [key]: e.target.value,
                      },
                    })
                  }
                  placeholder="/uploads/banner-opsional.jpg"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
            ))}
          </div>
        </section>
        </TabsContent>

        {/* 4. MEDIA SOSIAL SHOWCASE */}
        <TabsContent value="social">
        <section className="rounded-3xl bg-white p-6 ixh-shadow-card space-y-6">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-extrabold text-[#17365D]">
              Showcase Media Sosial (Instagram &amp; TikTok)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tampilkan pratinjau visual profil Instagram &amp; TikTok IX-H di beranda memakai tangkapan layar yang diunggah ke server lokal (tanpa embed skrip pihak ketiga).
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3.5 flex items-start gap-3 text-xs text-amber-950">
            <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold">Pengingat Privasi Tangkapan Layar</p>
              <p className="mt-0.5 leading-relaxed">
                Pastikan tangkapan layar sudah di-crop rapi dan tidak memuat DM, notifikasi pribadi, maupun informasi sensitif siswa sebelum diunggah.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {(['instagram', 'tiktok'] as const).map((platform) => {
              const cfg = getShowcaseConfig(platform);
              const label = platform === 'instagram' ? 'Instagram' : 'TikTok';
              const placeholderUrl =
                platform === 'instagram'
                  ? 'https://instagram.com/9h_spendaboj'
                  : 'https://www.tiktok.com/@9h_spendaboj';
              const validation = validateSocialShowcaseInput(platform, cfg);
              const dateCaption = formatShowcaseUpdatedMonthYear(cfg.screenshotUpdatedAt);

              return (
                <div
                  key={platform}
                  className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#17365D]">Kartu {label}</h3>
                      <p className="text-[11px] text-slate-500">
                        Aktifkan &amp; isi URL profil + tangkapan layar agar tampil di beranda.
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 px-3 py-1.5 text-xs font-bold text-[#17365D] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.enabled}
                        onChange={(e) => updateShowcaseConfig(platform, { enabled: e.target.checked })}
                      />
                      <span>Tampilkan di Beranda</span>
                    </label>
                  </div>

                  <div>
                    <label
                      htmlFor={`showcase-url-${platform}`}
                      className="block text-xs font-bold text-[#17365D] mb-1"
                    >
                      URL Profil {label}
                    </label>
                    <input
                      id={`showcase-url-${platform}`}
                      type="url"
                      value={cfg.profileUrl}
                      onChange={(e) => updateShowcaseConfig(platform, { profileUrl: e.target.value })}
                      placeholder={placeholderUrl}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`showcase-alt-${platform}`}
                      className="block text-xs font-bold text-[#17365D] mb-1"
                    >
                      Teks Alternatif (Alt Text)
                    </label>
                    <input
                      id={`showcase-alt-${platform}`}
                      type="text"
                      value={cfg.altText ?? ''}
                      onChange={(e) => updateShowcaseConfig(platform, { altText: e.target.value })}
                      placeholder={getDefaultShowcaseAltText(platform)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs"
                    />
                  </div>

                  {!validation.valid && (
                    <p className="text-xs font-semibold text-rose-600">{validation.error}</p>
                  )}

                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-2 rounded-full bg-[#17365D] hover:bg-[#1E477A] text-white px-4 py-2 text-xs font-bold cursor-pointer transition-colors">
                        {uploadingShowcase === platform ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Upload size={14} />
                        )}
                        <span>
                          {uploadingShowcase === platform
                            ? 'Mengunggah...'
                            : cfg.screenshotUrl
                              ? 'Ganti Tangkapan Layar'
                              : 'Unggah Tangkapan Layar'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={uploadingShowcase !== null}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.currentTarget.value = '';
                            void handleUploadShowcaseScreenshot(platform, file);
                          }}
                          className="sr-only"
                        />
                      </label>

                      {cfg.screenshotUrl && (
                        <button
                          type="button"
                          onClick={() => setPendingClearShowcase(platform)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors"
                        >
                          <Trash2 size={13} />
                          <span>Hapus Gambar</span>
                        </button>
                      )}
                    </div>

                    {cfg.screenshotUrl ? (
                      <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2">
                        <div className="aspect-[4/5] max-h-64 w-full overflow-hidden rounded-xl bg-slate-100">
                          <img
                            src={cfg.screenshotUrl}
                            alt={cfg.altText || getDefaultShowcaseAltText(platform)}
                            className="w-full h-full object-cover object-top"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
                          <span>{dateCaption || 'Baru diunggah (simpan pengaturan untuk menerapkan)'}</span>
                          {cfg.profileUrl && validation.valid && (
                            <a
                              href={cfg.profileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-bold text-[#245A92] hover:underline"
                            >
                              <span>Cek profil</span>
                              <ExternalLink size={11} />
                            </a>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-xs text-slate-500">
                        Belum ada tangkapan layar {label}. Kartu ini tidak akan tampil di beranda sampai gambar &amp; tautan diisi.
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        </TabsContent>

        {/* 5. CADANGAN DATA & MEDIA */}
        <TabsContent value="backup">
        <section className="rounded-3xl bg-white p-6 ixh-shadow-card space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-extrabold text-[#17365D]">
                Cadangan Data Konten &amp; Berkas Unggahan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Snapshot harian otomatis mencadangkan data JSON dan berkas unggahan secara terpisah dengan proteksi anti-timpa bila gagal. Secara bawaan cadangan video dinonaktifkan agar snapshot tetap ringan.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#17365D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeVideosBackup}
                  onChange={(e) => setIncludeVideosBackup(e.target.checked)}
                />
                <span>Sertakan video unggahan</span>
              </label>
              <button
                type="button"
                onClick={() => void loadBackupSummary()}
                disabled={loadingBackup}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-[#17365D] hover:bg-slate-50 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw size={13} className={loadingBackup ? 'animate-spin' : ''} />
                <span>Muat Ulang</span>
              </button>
              <button
                type="button"
                onClick={() => void handleRunManualBackup()}
                disabled={runningBackup}
                className="inline-flex items-center gap-2 rounded-full bg-[#17365D] hover:bg-[#1E477A] text-white px-5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {runningBackup ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <HardDrive size={14} />
                )}
                <span>{runningBackup ? 'Mencadangkan...' : 'Buat Cadangan Sekarang'}</span>
              </button>
            </div>
          </div>

          {loadingBackup && !backupSummary ? (
            <p className="text-sm text-slate-500">Memeriksa riwayat cadangan...</p>
          ) : backupSummary ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-[#EAF1F8]/60 p-4 border border-[#17365D]/10">
                  <p className="text-[11px] font-bold text-slate-500">Status Terakhir</p>
                  <p className="mt-1 text-base font-extrabold text-[#17365D] tabular-nums">
                    {backupSummary.latestRun
                      ? backupSummary.latestRun.status === 'ok'
                        ? 'Berhasil'
                        : backupSummary.latestRun.status === 'partial'
                          ? 'Sebagian'
                          : 'Gagal'
                      : 'Belum ada'}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#EAF1F8]/60 p-4 border border-[#17365D]/10">
                  <p className="text-[11px] font-bold text-slate-500">Snapshot Tersedia</p>
                  <p className="mt-1 text-base font-extrabold text-[#17365D] tabular-nums">
                    {backupSummary.availableDates.length} hari
                  </p>
                </div>
                <div className="rounded-2xl bg-[#EAF1F8]/60 p-4 border border-[#17365D]/10">
                  <p className="text-[11px] font-bold text-slate-500">Retensi Harian</p>
                  <p className="mt-1 text-base font-extrabold text-[#17365D] tabular-nums">
                    {backupSummary.retentionDays} hari
                  </p>
                </div>
                <div className="rounded-2xl bg-[#EAF1F8]/60 p-4 border border-[#17365D]/10">
                  <p className="text-[11px] font-bold text-slate-500">Media Terakhir</p>
                  <p className="mt-1 text-base font-extrabold text-[#17365D] tabular-nums">
                    {backupSummary.latestRun
                      ? backupSummary.latestRun.mediaIncluded === false
                        ? 'Tidak dicadangkan'
                        : `${backupSummary.latestRun.mediaFiles} file (${formatFileSize(backupSummary.latestRun.mediaBytes)})`
                      : '—'}
                  </p>
                </div>
              </div>

              {backupSummary.availableDates.length > 0 && (
                <div className="rounded-2xl border border-[#17365D]/15 bg-[#EAF1F8]/40 p-5 space-y-4">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#17365D]">
                      Pulihkan Snapshot (Restore dengan Rollback Otomatis)
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Seluruh manifest dan berkas JSON divalidasi lebih dulu di staging. Jika gagal di tengah proses, data aktif otomatis dikembalikan.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-end gap-4">
                    <div className="min-w-[200px]">
                      <label
                        htmlFor="backup-restore-date"
                        className="block text-xs font-bold text-[#17365D] mb-1"
                      >
                        Tanggal Snapshot Terverifikasi
                      </label>
                      <select
                        id="backup-restore-date"
                        value={restoreDate}
                        onChange={(e) => {
                          const nextDate = e.target.value;
                          setRestoreDate(nextDate);
                          setRestoreMedia(backupSummary.mediaDates.includes(nextDate));
                        }}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono text-[#17365D]"
                      >
                        {backupSummary.availableDates.map((d) => (
                          <option key={d} value={d}>
                            {d} {backupSummary.mediaDates.includes(d) ? '(JSON + Media)' : '(JSON saja)'}
                          </option>
                        ))}
                      </select>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs font-bold text-[#17365D] pb-2">
                      <input
                        type="checkbox"
                        disabled={!selectedDateHasMedia}
                        checked={selectedDateHasMedia && restoreMedia}
                        onChange={(e) => setRestoreMedia(e.target.checked)}
                      />
                      <span>
                        {selectedDateHasMedia
                          ? 'Pulihkan juga berkas media unggahan (uploads)'
                          : 'Media tidak tersedia pada snapshot ini'}
                      </span>
                    </label>

                    <button
                      type="button"
                      disabled={!restoreDate || restoringBackup}
                      onClick={() => setRestoreDialogOpen(true)}
                      className="sm:ml-auto inline-flex items-center gap-2 rounded-full bg-[#F5A31A] hover:bg-[#e5940d] text-[#17365D] px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw size={14} />
                      <span>Pulihkan Snapshot</span>
                    </button>
                  </div>
                </div>
              )}

              {backupSummary.history.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Riwayat Aktivitas Cadangan Terbaru
                  </h3>
                  <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 overflow-hidden">
                    {backupSummary.history.slice(0, 6).map((run, idx) => (
                      <div
                        key={`${run.timestamp}-${idx}`}
                        className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-white"
                      >
                        <div className="space-y-0.5">
                          <p className="font-bold text-[#17365D] tabular-nums">
                            Snapshot {run.dateKey} ({run.scope === 'manual' ? 'Manual' : 'Harian'})
                          </p>
                          <p className="text-slate-500">
                            {formatIndonesianDate(run.timestamp)} · {run.jsonFiles} JSON ·{' '}
                            {run.mediaIncluded === false
                              ? 'media dinonaktifkan'
                              : `${run.mediaFiles} media (${formatFileSize(run.mediaBytes)})`}
                          </p>
                          {run.error && (
                            <p className="text-rose-700 font-semibold">{run.error}</p>
                          )}
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-bold ${
                            run.status === 'ok'
                              ? 'bg-emerald-50 text-emerald-700'
                              : run.status === 'partial'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {run.status === 'ok' ? 'Lengkap' : run.status === 'partial' ? 'Sebagian' : 'Gagal'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-xs text-slate-500 leading-relaxed">
                Direktori cadangan tersimpan secara privat di server dan selalu diblokir dari akses publik maupun paket deploy. Panduan pemulihan (restore) lengkap tersedia di <code className="bg-slate-100 px-1 rounded">docs/DEPLOYMENT.md</code>.
              </p>
            </div>
          ) : null}
        </section>
        </TabsContent>
      </Tabs>

      <AlertDialog
        open={restoreDialogOpen}
        onOpenChange={(open) => {
          if (!restoringBackup) setRestoreDialogOpen(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Pulihkan Snapshot {restoreDate}?</AlertDialogTitle>
            <AlertDialogDescription>
              Data JSON aktif{selectedDateHasMedia && restoreMedia ? ' beserta folder unggahan media' : ''} akan diganti dengan salinan snapshot tanggal {restoreDate}. File tambahan di folder terkelola yang belum ada saat snapshot dibuat akan dibersihkan (draft terpisah tetap aman). Jika terjadi kegagalan, rollback otomatis ke kondisi sebelum pemulihan akan dijalankan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={restoringBackup}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={restoringBackup}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmRestore();
              }}
              className="bg-[#17365D] hover:bg-[#1E477A] text-white"
            >
              {restoringBackup ? 'Memulihkan...' : 'Ya, Pulihkan Sekarang'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog
        open={Boolean(pendingClearShowcase)}
        onOpenChange={(open) => {
          if (!open) setPendingClearShowcase(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Hapus Tangkapan Layar {pendingClearShowcase === 'instagram' ? 'Instagram' : 'TikTok'}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Gambar tangkapan layar akan dilepas dari kartu {pendingClearShowcase === 'instagram' ? 'Instagram' : 'TikTok'} dan kartu otomatis disembunyikan dari beranda setelah Anda menekan &ldquo;Simpan Pengaturan&rdquo;.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingClearShowcase) {
                  updateShowcaseConfig(pendingClearShowcase, {
                    screenshotUrl: '',
                    screenshotUpdatedAt: '',
                  });
                }
                setPendingClearShowcase(null);
              }}
              className="bg-rose-600 hover:bg-rose-700 text-white"
            >
              Ya, Hapus Gambar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
