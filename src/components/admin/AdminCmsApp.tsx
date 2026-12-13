import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Images,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Settings,
  Shield,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { createEmptyTipTapDoc, isoToWibInputValue, toWibIsoString } from '../../lib/articleDoc';
import {
  buildTree,
  formatIndonesianDate,
  slugify,
  type OrgTreeNode,
} from '../../lib/cmsLogic';
import { AppLink } from '../../lib/router';
import type {
  AdminDashboardPayload,
  ArticleRecord,
  ClassOfficerRecord,
  EventRecord,
  GalleryItemRecord,
  MediaAsset,
  SiteSettings,
  StudentRecord,
} from '../../lib/types';
import { BrandMark } from '../BrandMark';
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
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '../ui/sheet';
import { AdminSettingsPanel } from './AdminSettingsPanel';
import { StudentsManager } from './StudentsManager';

const LazyArticleEditorModal = lazy(() =>
  import('./ArticleEditorModal').then((m) => ({ default: m.ArticleEditorModal })),
);

type AdminTab =
  | 'dashboard'
  | 'articles'
  | 'events'
  | 'students'
  | 'structure'
  | 'gallery'
  | 'guestbook'
  | 'seo'
  | 'settings';

export function AdminCmsApp({ onPublicDataChanged }: { onPublicDataChanged: () => void }) {
  const [authChecked, setAuthChecked] = useState(false);
  const [authConfigured, setAuthConfigured] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [csrfToken, setCsrfToken] = useState('');
  const [adminUser, setAdminUser] = useState('');

  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [cleaningOrphans, setCleaningOrphans] = useState(false);

  const [dashboard, setDashboard] = useState<AdminDashboardPayload | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mobileMenuBtnRef = useRef<HTMLButtonElement | null>(null);

  const [articleFilter, setArticleFilter] = useState<'all' | 'berita' | 'pengumuman' | 'draft' | 'archived'>('all');
  const [editingArticle, setEditingArticle] = useState<ArticleRecord | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    kind: 'article' | 'event' | 'gallery' | 'guestbook';
    id: string;
    label: string;
  } | null>(null);
  const [deletingItem, setDeletingItem] = useState(false);

  const [studentRows, setStudentRows] = useState<StudentRecord[]>([]);
  const [studentsUpdatedAt, setStudentsUpdatedAt] = useState<string | undefined>(undefined);
  const [structureRows, setStructureRows] = useState<ClassOfficerRecord[]>([]);
  const [settingsForm, setSettingsForm] = useState<SiteSettings | null>(null);

  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDate, setNewEventDate] = useState('');
  const [newEventVenue, setNewEventVenue] = useState('SMPN 1 Bojongsari');
  const [newEventDesc, setNewEventDesc] = useState('');

  const [galTitle, setGalTitle] = useState('');
  const [galCategory, setGalCategory] = useState('');
  const [galCaption, setGalCaption] = useState('');
  const [galAlt, setGalAlt] = useState('');
  const [galUrl, setGalUrl] = useState('');

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    meta.id = 'admin-noindex-meta';
    document.head.appendChild(meta);
    return () => {
      document.getElementById('admin-noindex-meta')?.remove();
    };
  }, []);

  const loadDashboard = useCallback(async () => {
    const res = await fetch('/api/admin/dashboard', { cache: 'no-store' });
    if (res.status === 401) {
      setAuthenticated(false);
      return;
    }
    if (!res.ok) throw new Error('Gagal memuat dashboard CMS.');
    const json = (await res.json()) as AdminDashboardPayload;
    setDashboard(json);
    setStudentRows(json.students);
    setStudentsUpdatedAt(json.studentsUpdatedAt);
    setStructureRows(json.structure);
    setSettingsForm(json.settings);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/admin/session', { cache: 'no-store' });
        const json = (await res.json()) as {
          authenticated: boolean;
          authConfigured?: boolean;
          username?: string;
          csrfToken?: string;
        };
        setAuthConfigured(json.authConfigured !== false);
        if (json.authenticated && json.csrfToken) {
          setAuthenticated(true);
          setAdminUser(json.username || '');
          setCsrfToken(json.csrfToken);
          await loadDashboard();
        }
      } finally {
        setAuthChecked(true);
      }
    })();
  }, [loadDashboard]);

  const adminFetch = async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers || {});
    headers.set('Content-Type', 'application/json');
    if (csrfToken) {
      headers.set('X-CSRF-Token', csrfToken);
    }
    const res = await fetch(url, { ...init, headers });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const err = new Error(String(json.error || 'Permintaan admin gagal.')) as Error & {
        status?: number;
        payload?: Record<string, unknown>;
      };
      err.status = res.status;
      err.payload = json;
      throw err;
    }
    return json;
  };

  const notifyError = (msg: string) => {
    setErrorBanner(msg);
    toast.error(msg);
  };

  const notifySuccess = (msg: string) => {
    setErrorBanner(null);
    toast.success(msg);
    onPublicDataChanged();
    void loadDashboard();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUsername, password: loginPassword }),
      });
      const json = (await res.json()) as {
        authenticated?: boolean;
        username?: string;
        csrfToken?: string;
        error?: string;
      };
      if (!res.ok || !json.authenticated || !json.csrfToken) {
        throw new Error(json.error || 'Login gagal.');
      }
      setAuthenticated(true);
      setAdminUser(json.username || '');
      setCsrfToken(json.csrfToken);
      setLoginPassword('');
      await loadDashboard();
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Login gagal.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/logout', {
      method: 'POST',
      headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : undefined,
    });
    setAuthenticated(false);
    setDashboard(null);
    setCsrfToken('');
  };

  const uploadMediaFast = async (
    file: File,
    altText: string,
    credit: string,
    overrideDataUrl?: string,
    overrideFilename?: string,
  ): Promise<MediaAsset> => {
    const dataUrl =
      overrideDataUrl ||
      (await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
        reader.readAsDataURL(file);
      }));
    const res = await adminFetch('/api/admin/media', {
      method: 'POST',
      body: JSON.stringify({
        filename: overrideFilename || file.name,
        dataUrl,
        altText,
        credit,
      }),
    });
    return res.asset as MediaAsset;
  };

  const uploadMediaFile = async (file: File, altText: string, credit: string): Promise<MediaAsset> => {
    const asset = await uploadMediaFast(file, altText, credit);
    await loadDashboard();
    return asset;
  };

  const uploadFileToServer = async (file: File): Promise<MediaAsset> => {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Gagal membaca berkas dokumen.'));
      reader.readAsDataURL(file);
    });
    const res = await adminFetch('/api/admin/files', {
      method: 'POST',
      body: JSON.stringify({
        filename: file.name,
        dataUrl,
      }),
    });
    await loadDashboard();
    return res.asset as MediaAsset;
  };

  const openNewArticle = () => {
    if (!dashboard) return;
    const nowWib = toWibIsoString(isoToWibInputValue(new Date().toISOString()));
    setEditingArticle({
      id: '',
      kind: 'berita',
      title: '',
      slug: '',
      excerpt: '',
      category: 'Kegiatan Sekolah',
      author: 'Tim Redaksi IX-H',
      authorName: 'Tim Redaksi IX-H',
      editorName: '',
      photographer: '',
      tags: [],
      readingMinutes: 1,
      status: 'draft',
      publishedAt: nowWib,
      updatedAt: nowWib,
      featured: true,
      featuredImage: '',
      featuredImageAlt: '',
      featuredImageCaption: '',
      featuredImageCredit: '',
      blocks: [],
      body: createEmptyTipTapDoc(),
      bodyVersion: 2,
      seo: {
        seoTitle: '',
        metaDescription: '',
        canonicalUrl: `${dashboard.settings.siteOrigin.replace(/\/+$/, '')}/berita`,
        ogTitle: '',
        ogDescription: '',
        ogImage: '',
        noIndex: false,
      },
      revisions: [],
    });
  };

  const handleSaveArticle = async (article: ArticleRecord) => {
    await adminFetch('/api/admin/articles', {
      method: 'POST',
      body: JSON.stringify(article),
    });
    setEditingArticle(null);
    notifySuccess(`Artikel "${article.title}" berhasil disimpan (${article.status}).`);
  };

  const handleDuplicateArticle = async (article: ArticleRecord) => {
    const copy: ArticleRecord = {
      ...article,
      id: '',
      title: `${article.title} (Salinan)`,
      slug: `${article.slug}-salinan-${Date.now().toString().slice(-4)}`,
      status: 'draft',
      revisions: [],
    };
    await adminFetch('/api/admin/articles', {
      method: 'POST',
      body: JSON.stringify(copy),
    });
    notifySuccess(`Artikel diduplikasi sebagai draft.`);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeletingItem(true);
    try {
      if (pendingDelete.kind === 'article') {
        await adminFetch(`/api/admin/articles/${pendingDelete.id}`, { method: 'DELETE' });
        notifySuccess(`Artikel "${pendingDelete.label}" dihapus.`);
      } else if (pendingDelete.kind === 'event') {
        await adminFetch(`/api/admin/events/${pendingDelete.id}`, { method: 'DELETE' });
        notifySuccess(`Agenda "${pendingDelete.label}" dihapus.`);
      } else if (pendingDelete.kind === 'gallery') {
        await adminFetch(`/api/admin/gallery/${pendingDelete.id}`, { method: 'DELETE' });
        notifySuccess(`Foto galeri "${pendingDelete.label}" dihapus.`);
      } else if (pendingDelete.kind === 'guestbook') {
        await adminFetch(`/api/admin/guestbook/${pendingDelete.id}`, { method: 'DELETE' });
        notifySuccess(`Pesan dari "${pendingDelete.label}" dihapus.`);
      }
      setPendingDelete(null);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Gagal menghapus data.');
    } finally {
      setDeletingItem(false);
    }
  };

  const handleToggleArchiveArticle = async (article: ArticleRecord) => {
    const nextStatus = article.status === 'archived' ? 'draft' : 'archived';
    await adminFetch('/api/admin/articles', {
      method: 'POST',
      body: JSON.stringify({ ...article, status: nextStatus }),
    });
    notifySuccess(`Status artikel diubah menjadi ${nextStatus}.`);
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEventTitle.trim() || !newEventDate) {
      setErrorBanner('Nama agenda dan tanggal wajib diisi.');
      return;
    }
    const payload: Partial<EventRecord> = {
      title: newEventTitle.trim(),
      slug: slugify(newEventTitle),
      startDate: new Date(`${newEventDate}T08:00:00`).toISOString(),
      venue: newEventVenue.trim() || 'SMPN 1 Bojongsari',
      organizer: 'Kelas IX-H',
      description: newEventDesc.trim(),
      eventStatus: 'scheduled',
      publishStatus: 'published',
    };
    await adminFetch('/api/admin/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setNewEventTitle('');
    setNewEventDesc('');
    notifySuccess('Agenda baru berhasil diterbitkan.');
  };

  const handleSaveStudents = async (rowsToSave: StudentRecord[] = studentRows, customMsg?: string) => {
    try {
      const json = await adminFetch('/api/admin/students', {
        method: 'PUT',
        body: JSON.stringify({
          students: rowsToSave,
          expectedUpdatedAt: studentsUpdatedAt,
        }),
      });
      if (typeof json.updatedAt === 'string') {
        setStudentsUpdatedAt(json.updatedAt);
      }
      notifySuccess(customMsg || 'Daftar 32 siswa berhasil disimpan.');
    } catch (err) {
      const apiErr = err as Error & { status?: number; payload?: Record<string, unknown> };
      if (apiErr.status === 409 && Array.isArray(apiErr.payload?.students)) {
        setStudentRows(apiErr.payload.students as StudentRecord[]);
        if (typeof apiErr.payload.currentUpdatedAt === 'string') {
          setStudentsUpdatedAt(apiErr.payload.currentUpdatedAt);
        }
      }
      notifyError(err instanceof Error ? err.message : 'Gagal menyimpan daftar siswa.');
      throw err;
    }
  };

  const handlePatchStudent = async (
    studentId: string,
    patch: Partial<StudentRecord>,
    customMsg?: string,
  ) => {
    try {
      const json = await adminFetch(`/api/admin/students/${encodeURIComponent(studentId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          student: patch,
          expectedUpdatedAt: studentsUpdatedAt,
        }),
      });
      if (Array.isArray(json.students)) {
        setStudentRows(json.students as StudentRecord[]);
      }
      if (typeof json.updatedAt === 'string') {
        setStudentsUpdatedAt(json.updatedAt);
      }
      notifySuccess(customMsg || 'Data siswa berhasil diperbarui.');
    } catch (err) {
      const apiErr = err as Error & { status?: number; payload?: Record<string, unknown> };
      if (apiErr.status === 409 && Array.isArray(apiErr.payload?.students)) {
        setStudentRows(apiErr.payload.students as StudentRecord[]);
        if (typeof apiErr.payload.currentUpdatedAt === 'string') {
          setStudentsUpdatedAt(apiErr.payload.currentUpdatedAt);
        }
      }
      notifyError(err instanceof Error ? err.message : 'Gagal memperbarui data siswa.');
      throw err;
    }
  };

  const handleSaveStructure = async () => {
    try {
      await adminFetch('/api/admin/structure', {
        method: 'PUT',
        body: JSON.stringify({ structure: structureRows }),
      });
      notifySuccess('Struktur kelas berhasil diperbarui.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Gagal menyimpan struktur kelas.');
    }
  };

  const moveStructureRow = (index: number, delta: -1 | 1) => {
    setStructureRows((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy.map((item, idx) => ({ ...item, order: idx + 1 }));
    });
  };

  const handleCreateGalleryItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!galUrl.trim()) {
      setErrorBanner('URL foto wajib diisi atau pilih berkas gambar terlebih dahulu.');
      return;
    }
    try {
      await adminFetch('/api/admin/gallery', {
        method: 'POST',
        body: JSON.stringify({
          title: galTitle.trim(),
          category: galCategory.trim(),
          caption: galCaption.trim(),
          imageUrl: galUrl.trim(),
          imageAlt: galAlt.trim() || galTitle.trim() || 'Dokumentasi kelas IX-H',
          published: true,
          featured: true,
        } satisfies Partial<GalleryItemRecord>),
      });
      setGalTitle('');
      setGalCategory('');
      setGalCaption('');
      setGalAlt('');
      setGalUrl('');
      notifySuccess('Foto berhasil ditambahkan ke galeri publik.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Gagal menambahkan foto galeri.');
    }
  };

  const handleCleanupOrphanMedia = async () => {
    setCleaningOrphans(true);
    try {
      const json = (await adminFetch('/api/admin/media/cleanup', {
        method: 'POST',
        body: JSON.stringify({ dryRun: false }),
      })) as {
        deletedFiles?: string[];
        freedBytes?: number;
      };
      const count = Array.isArray(json.deletedFiles) ? json.deletedFiles.length : 0;
      const freedKb = Math.round(((json.freedBytes ?? 0) / 1024) * 10) / 10;
      if (count === 0) {
        toast.success('Tidak ada berkas media yatim (orphan) yang perlu dibersihkan.');
      } else {
        notifySuccess(`Membersihkan ${count} berkas orphan (${freedKb} KB dibebaskan).`);
      }
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Gagal membersihkan media orphan.');
    } finally {
      setCleaningOrphans(false);
    }
  };

  const handleModerateGuestbook = async (id: string, status: 'approved' | 'rejected') => {
    await adminFetch(`/api/admin/guestbook/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    notifySuccess(status === 'approved' ? 'Pesan buku tamu disetujui dan tampil publik.' : 'Pesan buku tamu ditolak.');
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    try {
      await adminFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settingsForm),
      });
      notifySuccess('Pengaturan situs berhasil disimpan.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan situs.');
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#EAF1F8] flex items-center justify-center p-6">
        <p className="text-sm font-bold text-[#17365D]">Memeriksa sesi administrator...</p>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-[#17365D] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-[32px] bg-white p-8 sm:p-10 ixh-shadow-card">
          <div className="flex items-center justify-between mb-6">
            <BrandMark variant="light" />
            <span className="rounded-full bg-[#EAF1F8] px-3 py-1 font-mono text-[11px] font-bold text-[#17365D]">
              PRIVATE CMS
            </span>
          </div>

          <h1 className="text-2xl font-extrabold text-[#17365D]">Masuk Panel Admin IX-H</h1>
          <p className="mt-2 text-sm text-[#334155]">
            Akses khusus satu administrator resmi kelas IX-H. Tidak ada pendaftaran publik.
          </p>

          {!authConfigured && (
            <div
              role="alert"
              className="mt-4 rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs font-semibold text-amber-900 leading-relaxed"
            >
              Autentikasi admin belum aktif. Lengkapi variabel <code>ADMIN_USERNAME</code>,{' '}
              <code>ADMIN_PASSWORD</code>, dan <code>ADMIN_SESSION_SECRET</code> di berkas{' '}
              <code>.env</code> lalu mulai ulang server.
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="adm-user" className="block text-xs font-bold uppercase tracking-wider text-[#17365D] mb-1.5">
                Username Admin
              </label>
              <input
                id="adm-user"
                type="text"
                required
                autoComplete="username"
                disabled={!authConfigured}
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-[#17365D] focus:outline-2 focus:outline-[#3978B9] disabled:bg-slate-100"
              />
            </div>

            <div>
              <label htmlFor="adm-pass" className="block text-xs font-bold uppercase tracking-wider text-[#17365D] mb-1.5">
                Kata Sandi
              </label>
              <input
                id="adm-pass"
                type="password"
                required
                autoComplete="current-password"
                disabled={!authConfigured}
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-sm text-[#17365D] focus:outline-2 focus:outline-[#3978B9] disabled:bg-slate-100"
              />
            </div>

            {loginError && (
              <div role="alert" className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-semibold text-red-700">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn || !authConfigured}
              className="w-full rounded-full bg-[#F5A31A] hover:bg-[#e5940d] disabled:opacity-50 text-[#17365D] h-12 text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Lock size={15} aria-hidden="true" />
              <span>{loggingIn ? 'Memverifikasi...' : 'Masuk ke CMS'}</span>
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <AppLink href="/" className="inline-flex items-center gap-1.5 font-semibold text-[#3978B9] hover:underline">
              <ArrowLeft size={14} /> Kembali ke Situs Publik
            </AppLink>
            <span className="font-mono">noindex</span>
          </div>
        </div>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="min-h-screen bg-[#EAF1F8] flex items-center justify-center p-6">
        <p className="text-sm font-bold text-[#17365D]">Memuat workspace CMS...</p>
      </div>
    );
  }

  const filteredArticles = dashboard.articles.filter((a) => {
    if (articleFilter === 'all') return true;
    if (articleFilter === 'berita') return a.kind === 'berita';
    if (articleFilter === 'pengumuman') return a.kind === 'pengumuman';
    if (articleFilter === 'draft') return a.status === 'draft' || a.status === 'review';
    if (articleFilter === 'archived') return a.status === 'archived';
    return true;
  });

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={17} /> },
    { id: 'articles', label: 'Berita & Pengumuman', icon: <FileText size={17} /> },
    { id: 'events', label: 'Agenda & Acara', icon: <Calendar size={17} /> },
    { id: 'students', label: 'Direktori 32 Siswa', icon: <Users size={17} /> },
    { id: 'structure', label: 'Struktur Kelas', icon: <Shield size={17} /> },
    { id: 'gallery', label: 'Galeri & Media', icon: <Images size={17} /> },
    {
      id: 'guestbook',
      label: `Buku Tamu (${dashboard.counts.pendingGuestbook})`,
      icon: <MessageSquare size={17} />,
    },
    { id: 'seo', label: 'SEO & Search Console', icon: <Globe size={17} /> },
    { id: 'settings', label: 'Pengaturan Situs', icon: <Settings size={17} /> },
  ];

  const activeNavItem = navItems.find((item) => item.id === activeTab) ?? navItems[0];

  const selectTab = (tabId: AdminTab) => {
    setActiveTab(tabId);
    setMobileNavOpen(false);
  };

  const renderSidebarContent = (isDrawer = false) => (
    <div className="flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <BrandMark variant="dark" />
          {isDrawer && (
            <SheetClose asChild>
              <button
                type="button"
                aria-label="Tutup menu admin"
                className="rounded-xl p-2 text-white/85 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#F5A31A] cursor-pointer"
              >
                <X size={20} />
              </button>
            </SheetClose>
          )}
        </div>
        <p className="mt-3 font-mono text-[11px] text-white/65">
          Admin: {adminUser}
        </p>

        <nav
          aria-label={isDrawer ? 'Menu CMS Admin Mobile' : 'Menu CMS Admin'}
          className="mt-5 space-y-1"
        >
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              aria-current={activeTab === item.id ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === item.id
                  ? 'bg-[#F5A31A] text-[#17365D]'
                  : 'text-white/85 hover:bg-white/10'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </div>

      <div className="mt-8 pt-5 border-t border-white/10 space-y-2">
        <AppLink
          href="/"
          className="w-full flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-white/10 hover:bg-white/20 text-white"
        >
          <ExternalLink size={15} /> Lihat Situs Publik
        </AppLink>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider text-white/75 hover:bg-white/10 cursor-pointer"
        >
          <LogOut size={15} /> Keluar
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#EAF1F8] flex flex-col lg:flex-row">
      <Toaster position="bottom-right" richColors closeButton />

      {/* Mobile Top Bar (< lg) — ringkas, tidak mendorong konten ke bawah */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#17365D] text-white px-4 py-3 flex items-center justify-between gap-3 border-b border-white/10 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <button
            ref={mobileMenuBtnRef}
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-expanded={mobileNavOpen}
            aria-controls="admin-mobile-drawer"
            aria-label="Buka menu navigasi admin"
            className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F5A31A]"
          >
            <Menu size={20} />
          </button>
          <div className="min-w-0">
            <p className="text-[11px] font-mono text-[#F5A31A] uppercase tracking-wider leading-none">
              CMS IX-H
            </p>
            <p className="text-sm font-bold text-white truncate mt-0.5">
              {activeNavItem.label}
            </p>
          </div>
        </div>

        <AppLink
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-bold text-white shrink-0"
        >
          <ExternalLink size={13} />
          <span>Situs</span>
        </AppLink>
      </header>

      {/* Mobile Navigation Drawer/Sheet (Radix Dialog-backed focus trap, Escape, inert background & focus restore) */}
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent
          id="admin-mobile-drawer"
          side="left"
          aria-label="Navigasi Panel Admin"
          onCloseAutoFocus={(e) => {
            if (mobileMenuBtnRef.current) {
              e.preventDefault();
              mobileMenuBtnRef.current.focus();
            }
          }}
          className="lg:hidden"
        >
          <SheetTitle className="sr-only">Navigasi Panel Admin</SheetTitle>
          <SheetDescription className="sr-only">
            Pilih modul manajemen konten website kelas IX-H atau keluar dari panel admin.
          </SheetDescription>
          {renderSidebarContent(true)}
        </SheetContent>
      </Sheet>

      {/* Desktop Sidebar (>= lg) */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-[#17365D] text-white p-5 shrink-0 lg:sticky lg:top-0 lg:h-screen overflow-y-auto">
        {renderSidebarContent(false)}
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 p-4 sm:p-6 lg:p-10 overflow-y-auto">
        {errorBanner && (
          <div role="alert" className="mb-6 rounded-2xl bg-red-50 border border-red-200 px-5 py-3.5 text-sm font-semibold text-red-800 flex items-center justify-between">
            <span>{errorBanner}</span>
            <button type="button" onClick={() => setErrorBanner(null)} className="text-xs underline cursor-pointer">
              Tutup
            </button>
          </div>
        )}

        {/* DASHBOARD TAB */}
        {activeTab === 'dashboard' && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#17365D]">
                  Dashboard Editorial IX-H
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Ringkasan kondisi konten nyata di repositori lokal (tanpa angka rekayasa).
                </p>
              </div>
              <button
                type="button"
                onClick={openNewArticle}
                className="inline-flex items-center gap-2 rounded-full bg-[#F5A31A] text-[#17365D] px-6 py-3 text-xs font-bold uppercase tracking-wider cursor-pointer shadow-sm hover:bg-[#e5940d]"
              >
                <Plus size={16} /> Tulis Berita Baru
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
              {[
                { label: 'Artikel Terbit', val: dashboard.counts.publishedArticles },
                { label: 'Draft & Review', val: dashboard.counts.draftArticles },
                { label: 'Agenda Mendatang', val: dashboard.counts.upcomingEvents },
                { label: 'Buku Tamu Menunggu', val: dashboard.counts.pendingGuestbook },
                { label: 'Siswa Terpublikasi', val: `${dashboard.counts.verifiedStudents} / 32` },
                { label: 'Foto Galeri', val: dashboard.counts.galleryItems },
                { label: 'Artikel Terjadwal', val: dashboard.counts.scheduledArticles },
                {
                  label: 'Google Search Console',
                  val: dashboard.settings.searchConsoleConnected ? 'Terhubung' : 'Belum Terhubung',
                },
              ].map((stat, idx) => (
                <div key={idx} className="rounded-2xl bg-white p-5 ixh-shadow-card">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {stat.label}
                  </p>
                  <p className="mt-2 text-2xl font-extrabold text-[#17365D] tabular-nums">
                    {stat.val}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-3xl bg-white p-6 ixh-shadow-card">
              <h2 className="text-lg font-extrabold text-[#17365D] mb-4">Pembaruan Terakhir</h2>
              {dashboard.recentEdits.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Belum ada riwayat suntingan artikel atau agenda.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {dashboard.recentEdits.map((item) => (
                    <li key={item.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-bold text-sm text-[#17365D]">{item.title}</p>
                        <p className="text-xs text-slate-500">
                          {item.type} · {formatIndonesianDate(item.updatedAt)}
                        </p>
                      </div>
                      <span className="font-mono text-xs uppercase px-3 py-1 rounded-full bg-[#EAF1F8] text-[#17365D]">
                        {item.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* ARTICLES TAB */}
        {activeTab === 'articles' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h1 className="text-2xl font-extrabold text-[#17365D]">
                Manajemen Berita &amp; Pengumuman
              </h1>
              <button
                type="button"
                onClick={openNewArticle}
                className="inline-flex items-center gap-2 rounded-full bg-[#F5A31A] text-[#17365D] px-6 py-3 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                <Plus size={16} /> Buat Artikel
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all', label: 'Semua' },
                { id: 'berita', label: 'Berita' },
                { id: 'pengumuman', label: 'Pengumuman' },
                { id: 'draft', label: 'Draft' },
                { id: 'archived', label: 'Arsip' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setArticleFilter(f.id as typeof articleFilter)}
                  className={`px-4 py-2 rounded-full text-xs font-bold uppercase cursor-pointer ${
                    articleFilter === f.id
                      ? 'bg-[#17365D] text-white'
                      : 'bg-white text-[#17365D]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="rounded-3xl bg-white p-6 ixh-shadow-card">
              {filteredArticles.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-8">
                  Belum ada artikel pada filter ini. Klik &ldquo;Buat Artikel&rdquo; untuk menulis berita atau pengumuman pertama.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredArticles.map((art) => (
                    <div
                      key={art.id}
                      className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="rounded-full bg-[#EAF1F8] text-[#17365D] px-2.5 py-0.5 font-bold uppercase">
                            {art.kind}
                          </span>
                          <span className="rounded-full bg-[#F5A31A]/20 text-[#17365D] px-2.5 py-0.5 font-mono font-bold uppercase">
                            {art.status}
                          </span>
                          <span className="font-mono text-slate-500">
                            {formatIndonesianDate(art.publishedAt)}
                          </span>
                        </div>
                        <h2 className="mt-1.5 text-base font-extrabold text-[#17365D] truncate">
                          {art.title}
                        </h2>
                        <p className="font-mono text-xs text-slate-500">/berita/{art.slug}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditingArticle(art)}
                          className="rounded-full bg-[#17365D] text-white px-4 py-2 text-xs font-bold cursor-pointer"
                        >
                          Sunting
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateArticle(art)}
                          aria-label={`Duplikasi ${art.title}`}
                          className="rounded-full bg-[#EAF1F8] text-[#17365D] px-3 py-2 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy size={13} /> Duplikasi
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleArchiveArticle(art)}
                          className="rounded-full bg-slate-100 text-slate-700 px-3 py-2 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Archive size={13} /> {art.status === 'archived' ? 'Pulihkan' : 'Arsipkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDelete({ kind: 'article', id: art.id, label: art.title })
                          }
                          aria-label={`Hapus ${art.title}`}
                          className="rounded-full bg-red-50 text-red-700 px-3 py-2 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* EVENTS TAB */}
        {activeTab === 'events' && (
          <div className="space-y-6">
            <h1 className="text-2xl font-extrabold text-[#17365D]">Agenda &amp; Acara IX-H</h1>
            <form onSubmit={handleCreateEvent} className="rounded-3xl bg-white p-6 ixh-shadow-card space-y-4">
              <h2 className="text-base font-extrabold text-[#17365D]">Tambah Agenda Baru</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <input
                  type="text"
                  value={newEventTitle}
                  onChange={(e) => setNewEventTitle(e.target.value)}
                  placeholder="Nama acara *"
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="date"
                  value={newEventDate}
                  onChange={(e) => setNewEventDate(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="text"
                  value={newEventVenue}
                  onChange={(e) => setNewEventVenue(e.target.value)}
                  placeholder="Lokasi"
                  className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>
              <textarea
                rows={2}
                value={newEventDesc}
                onChange={(e) => setNewEventDesc(e.target.value)}
                placeholder="Deskripsi singkat agenda..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="rounded-full bg-[#F5A31A] text-[#17365D] px-6 py-2.5 text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Terbitkan Agenda
              </button>
            </form>

            <div className="rounded-3xl bg-white p-6 ixh-shadow-card space-y-3">
              {dashboard.events.length === 0 ? (
                <p className="text-sm text-slate-500">Belum ada agenda tersimpan.</p>
              ) : (
                dashboard.events.map((ev) => (
                  <div key={ev.id} className="flex items-center justify-between gap-4 py-3 border-b border-slate-100 last:border-0">
                    <div>
                      <p className="font-bold text-sm text-[#17365D]">{ev.title}</p>
                      <p className="text-xs text-slate-500">
                        {formatIndonesianDate(ev.startDate)} · {ev.venue} · {ev.eventStatus}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingDelete({ kind: 'event', id: ev.id, label: ev.title })
                      }
                      className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* STUDENTS 32 ROSTER TAB */}
        {activeTab === 'students' && (
          <StudentsManager
            studentRows={studentRows}
            onChangeStudents={setStudentRows}
            onSaveStudents={handleSaveStudents}
            onPatchStudent={handlePatchStudent}
            onUploadMediaFast={uploadMediaFast}
            onFinishBatchRefresh={loadDashboard}
            onError={notifyError}
          />
        )}

        {/* STRUCTURE TAB */}
        {activeTab === 'structure' && (() => {
          const treePreview = buildTree(structureRows);
          const assignedStudentIds = new Map<string, string>();
          for (const row of structureRows) {
            if (row.studentId?.trim()) {
              assignedStudentIds.set(row.studentId.trim(), row.id);
            }
          }

          const renderPreviewNode = (node: OrgTreeNode): React.ReactNode => (
            <li key={node.officer.id} className="space-y-1.5">
              <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-[#EAF1F8]/60 px-3 py-1.5 text-xs">
                <span className="font-bold text-[#17365D]">
                  {node.officer.name || '(Belum diisi)'}
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#245A92]">
                  {node.officer.role}
                </span>
                {node.officer.isHomeroom && (
                  <span className="rounded-full bg-[#F5A31A] px-2 py-0.5 text-[10px] font-bold text-[#17365D]">
                    Root
                  </span>
                )}
              </div>
              {node.children.length > 0 && (
                <ul className="ml-5 pl-3 border-l-2 border-[#17365D]/20 space-y-1.5">
                  {node.children.map((child) => renderPreviewNode(child))}
                </ul>
              )}
            </li>
          );

          return (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-extrabold text-[#17365D]">Struktur Kelas IX-H</h1>
                  <p className="text-xs text-slate-600 mt-1">
                    Atur hirarki atasan, tautan siswa agar foto dan nomor sinkron, serta urutan tampil di pohon struktur.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setStructureRows((prev) => [
                        ...prev,
                        {
                          id: `officer-${Date.now()}`,
                          name: '',
                          role: 'Pengurus Kelas',
                          isHomeroom: false,
                          parentId: prev.find((r) => r.isHomeroom)?.id || '',
                          studentId: '',
                          order: prev.length + 1,
                          published: true,
                        },
                      ])
                    }
                    className="rounded-full bg-[#17365D] text-white px-5 py-2.5 text-xs font-bold uppercase cursor-pointer"
                  >
                    + Tambah Pengurus
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveStructure}
                    className="rounded-full bg-[#F5A31A] text-[#17365D] px-6 py-2.5 text-xs font-bold uppercase cursor-pointer"
                  >
                    Simpan Struktur
                  </button>
                </div>
              </div>

              {/* Pratinjau Pohon Kecil */}
              <div className="rounded-3xl bg-white p-6 ixh-shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <h2 className="text-base font-extrabold text-[#17365D]">
                    Pratinjau Pohon Struktur
                  </h2>
                  {treePreview.hasCycles && (
                    <span className="rounded-full bg-red-100 text-red-700 px-3 py-1 text-xs font-bold">
                      Peringatan: Ada siklus atasan melingkar
                    </span>
                  )}
                </div>
                {treePreview.roots.length === 0 ? (
                  <p className="text-xs text-slate-500">Belum ada pengurus pada struktur.</p>
                ) : (
                  <ul className="space-y-2">{treePreview.roots.map((root) => renderPreviewNode(root))}</ul>
                )}
              </div>

              <div className="rounded-3xl bg-white p-6 ixh-shadow-card space-y-4">
                {structureRows.map((row, idx) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start py-4 border-b border-slate-100 last:border-0"
                  >
                    <div className="md:col-span-3 space-y-2">
                      <input
                        type="text"
                        value={row.name}
                        onChange={(e) => {
                          const next = [...structureRows];
                          next[idx] = { ...row, name: e.target.value };
                          setStructureRows(next);
                        }}
                        placeholder="Nama"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
                      />
                      <input
                        type="text"
                        value={row.role}
                        onChange={(e) => {
                          const next = [...structureRows];
                          next[idx] = { ...row, role: e.target.value };
                          setStructureRows(next);
                        }}
                        placeholder="Jabatan"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>

                    <div className="md:col-span-3 space-y-2">
                      <label className="block">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                          Atasan
                        </span>
                        <select
                          disabled={row.isHomeroom}
                          value={row.parentId ?? ''}
                          onChange={(e) => {
                            const next = [...structureRows];
                            next[idx] = { ...row, parentId: e.target.value };
                            setStructureRows(next);
                          }}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white disabled:bg-slate-100"
                        >
                          <option value="">
                            {row.isHomeroom ? 'Puncak (Wali Kelas)' : 'Langsung di bawah Wali Kelas'}
                          </option>
                          {structureRows
                            .filter((candidate) => candidate.id !== row.id)
                            .map((candidate) => (
                              <option key={candidate.id} value={candidate.id}>
                                {candidate.name || candidate.role} ({candidate.role})
                              </option>
                            ))}
                        </select>
                      </label>

                      {!row.isHomeroom && (
                        <label className="block">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Tautkan ke siswa
                          </span>
                          <select
                            value={row.studentId ?? ''}
                            onChange={(e) => {
                              const selectedId = e.target.value;
                              const linkedStu = studentRows.find((s) => s.id === selectedId);
                              const next = [...structureRows];
                              next[idx] = {
                                ...row,
                                studentId: selectedId,
                                name: row.name.trim() ? row.name : linkedStu?.name || row.name,
                              };
                              setStructureRows(next);
                            }}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs bg-white"
                          >
                            <option value="">Tanpa tautan siswa</option>
                            {studentRows.map((stu) => {
                              const usedBy = assignedStudentIds.get(stu.id);
                              const usedElsewhere = Boolean(usedBy && usedBy !== row.id);
                              return (
                                <option key={stu.id} value={stu.id} disabled={usedElsewhere}>
                                  #{String(stu.number).padStart(2, '0')} - {stu.name || 'Belum diisi'}
                                  {usedElsewhere ? ' (Sudah tertaut)' : ''}
                                </option>
                              );
                            })}
                          </select>
                        </label>
                      )}
                    </div>

                    <div className="md:col-span-3 space-y-2">
                      <input
                        type="text"
                        value={row.photoUrl ?? ''}
                        onChange={(e) => {
                          const next = [...structureRows];
                          next[idx] = { ...row, photoUrl: e.target.value };
                          setStructureRows(next);
                        }}
                        placeholder="URL foto (kosongkan jika ikut siswa)"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono"
                      />
                      <input
                        type="text"
                        value={row.note ?? ''}
                        onChange={(e) => {
                          const next = [...structureRows];
                          next[idx] = { ...row, note: e.target.value };
                          setStructureRows(next);
                        }}
                        placeholder="Catatan singkat"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      />
                    </div>

                    <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-col gap-1.5">
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#17365D]">
                          <input
                            type="checkbox"
                            checked={row.published}
                            onChange={(e) => {
                              const next = [...structureRows];
                              next[idx] = { ...row, published: e.target.checked };
                              setStructureRows(next);
                            }}
                          />
                          <span>Aktif</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                          <input
                            type="checkbox"
                            checked={row.isHomeroom}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              const next = [...structureRows];
                              next[idx] = {
                                ...row,
                                isHomeroom: checked,
                                parentId: checked ? '' : row.parentId,
                                studentId: checked ? '' : row.studentId,
                              };
                              setStructureRows(next);
                            }}
                          />
                          <span>Wali Kelas</span>
                        </label>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveStructureRow(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Naikkan urutan"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveStructureRow(idx, 1)}
                          disabled={idx === structureRows.length - 1}
                          aria-label="Turunkan urutan"
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setStructureRows((prev) => prev.filter((_, i) => i !== idx))}
                          className="ml-1 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* GALLERY & MEDIA TAB */}
        {activeTab === 'gallery' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h1 className="text-2xl font-extrabold text-[#17365D]">Galeri Foto &amp; Pustaka Media</h1>
              <button
                type="button"
                disabled={cleaningOrphans}
                onClick={() => void handleCleanupOrphanMedia()}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white hover:bg-[#EAF1F8] disabled:opacity-50 px-4 py-2 text-xs font-bold text-[#17365D] transition-colors cursor-pointer"
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>{cleaningOrphans ? 'Membersihkan...' : 'Bersihkan Media Orphan'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleCreateGalleryItem} className="rounded-3xl bg-white p-6 ixh-shadow-card space-y-4">
                <h2 className="text-base font-extrabold text-[#17365D]">Tambah Foto ke Galeri Publik</h2>
                <input
                  type="text"
                  value={galTitle}
                  onChange={(e) => setGalTitle(e.target.value)}
                  placeholder="Judul foto (opsional)"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="text"
                  value={galCategory}
                  onChange={(e) => setGalCategory(e.target.value)}
                  placeholder="Kategori (opsional, mis. Kegiatan Kelas)"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="text"
                  value={galUrl}
                  onChange={(e) => setGalUrl(e.target.value)}
                  placeholder="URL Foto (atau pilih dari Media terunggah) *"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs"
                />
                <input
                  type="text"
                  value={galAlt}
                  onChange={(e) => setGalAlt(e.target.value)}
                  placeholder="Alt text deskriptif (opsional)"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="text"
                  value={galCaption}
                  onChange={(e) => setGalCaption(e.target.value)}
                  placeholder="Keterangan singkat (opsional)"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
                <div>
                  <button
                    type="submit"
                    className="rounded-full bg-[#F5A31A] text-[#17365D] px-6 py-2.5 text-xs font-bold uppercase cursor-pointer"
                  >
                    Tambahkan ke Galeri
                  </button>
                </div>
              </form>

              <div className="rounded-3xl bg-white p-6 ixh-shadow-card space-y-4">
                <h2 className="text-base font-extrabold text-[#17365D]">Unggah Berkas Gambar (JPG/PNG/WebP)</h2>
                <p className="text-xs text-slate-600">
                  Server memverifikasi tipe berkas asli (magic bytes) dan menolak berkas eksekusi maupun SVG/HTML. Maksimal 5 MB.
                </p>
                <label className="inline-flex items-center gap-2 rounded-full bg-[#17365D] text-white px-5 py-2.5 text-xs font-bold uppercase cursor-pointer">
                  <Upload size={14} />
                  <span>Pilih Berkas Gambar</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const alt = galAlt.trim() || file.name.replace(/\.[^.]+$/, '');
                      try {
                        const asset = await uploadMediaFile(file, alt, 'Dokumentasi IX-H');
                        setGalUrl(asset.url);
                        if (!galAlt) setGalAlt(asset.altText);
                        notifySuccess(`Gambar "${asset.filename}" berhasil diunggah.`);
                      } catch (err) {
                        setErrorBanner(err instanceof Error ? err.message : 'Upload gagal.');
                      }
                    }}
                  />
                </label>

                <div className="grid grid-cols-3 gap-3 pt-2">
                  {dashboard.media
                    .filter((m) => m.kind !== 'file')
                    .map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setGalUrl(m.url);
                          setGalAlt(m.altText);
                        }}
                        className="rounded-xl overflow-hidden border border-slate-200 hover:border-[#F5A31A] text-left cursor-pointer"
                      >
                        <img src={m.thumbUrl || m.url} alt={m.altText} className="w-full h-20 object-cover" />
                        <p className="p-1.5 text-xs font-mono truncate">{m.filename}</p>
                      </button>
                    ))}
                </div>
              </div>
            </div>

            <div className="rounded-3xl bg-white p-6 ixh-shadow-card">
              <h2 className="text-base font-extrabold text-[#17365D] mb-4">
                Daftar Foto Galeri ({dashboard.gallery.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {dashboard.gallery.map((g) => (
                  <div key={g.id} className="rounded-2xl border border-slate-200 overflow-hidden">
                    <img src={g.thumbUrl || g.imageUrl} alt={g.imageAlt} className="w-full h-36 object-cover" />
                    <div className="p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#17365D] truncate">{g.title || 'Tanpa judul'}</p>
                        <p className="text-xs text-slate-500">{g.category || 'Tanpa kategori'}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingDelete({
                            kind: 'gallery',
                            id: g.id,
                            label: g.title || 'Foto galeri',
                          })
                        }
                        className="text-xs font-bold text-red-600 cursor-pointer"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* GUESTBOOK MODERATION TAB */}
        {activeTab === 'guestbook' && (
          <div className="space-y-6">
            <h1 className="text-2xl font-extrabold text-[#17365D]">Moderasi Buku Tamu</h1>
            <div className="rounded-3xl bg-white p-6 ixh-shadow-card space-y-4">
              {dashboard.guestbook.length === 0 ? (
                <p className="text-sm text-slate-500">Belum ada kiriman buku tamu.</p>
              ) : (
                dashboard.guestbook.map((msg) => (
                  <div
                    key={msg.id}
                    className="rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[#17365D]">{msg.senderName}</span>
                        <span className="text-xs text-slate-500">({msg.senderRole || 'Pengunjung'})</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            msg.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : msg.status === 'rejected'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {msg.status}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-[#334155]">&ldquo;{msg.message}&rdquo;</p>
                      <p className="mt-1 font-mono text-[11px] text-slate-400">
                        {formatIndonesianDate(msg.createdAt)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {msg.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => handleModerateGuestbook(msg.id, 'approved')}
                          className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 text-white px-4 py-2 text-xs font-bold cursor-pointer"
                        >
                          <Check size={14} /> Setujui
                        </button>
                      )}
                      {msg.status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => handleModerateGuestbook(msg.id, 'rejected')}
                          className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 text-slate-800 px-4 py-2 text-xs font-bold cursor-pointer"
                        >
                          <XCircle size={14} /> Tolak
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setPendingDelete({
                            kind: 'guestbook',
                            id: msg.id,
                            label: msg.senderName,
                          })
                        }
                        aria-label="Hapus pesan"
                        className="rounded-full bg-red-50 text-red-700 p-2 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* SEO & GOOGLE SEARCH CONSOLE TAB */}
        {activeTab === 'seo' && (
          <div className="space-y-6">
            <h1 className="text-2xl font-extrabold text-[#17365D]">
              SEO Teknis &amp; Google Search Console
            </h1>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-3xl bg-white p-6 ixh-shadow-card space-y-3">
                <h2 className="text-base font-extrabold text-[#17365D]">Kesehatan Sitemap &amp; Robots</h2>
                <p className="text-sm text-[#334155]">
                  <code>/sitemap.xml</code> dihasilkan secara otomatis dari artikel berstatus <code>published</code> dan tidak bertanda <code>noindex</code>. Rute <code>/admin</code> selalu dikecualikan.
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  <a
                    href="/sitemap.xml"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full bg-[#17365D] text-white px-5 py-2 text-xs font-bold uppercase inline-flex items-center gap-2"
                  >
                    Buka sitemap.xml <ExternalLink size={13} />
                  </a>
                  <a
                    href="/robots.txt"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full bg-[#EAF1F8] text-[#17365D] px-5 py-2 text-xs font-bold uppercase inline-flex items-center gap-2"
                  >
                    Buka robots.txt <ExternalLink size={13} />
                  </a>
                </div>
              </div>

              <div className="rounded-3xl bg-white p-6 ixh-shadow-card space-y-3">
                <h2 className="text-base font-extrabold text-[#17365D]">
                  Status Google Search Console
                </h2>
                <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#245A92]">
                  {dashboard.settings.searchConsoleConnected
                    ? 'Terhubung'
                    : 'Belum Terhubung (Mode Dokumentasi)'}
                </p>
                <p className="text-sm text-[#334155] leading-relaxed">
                  Search Console adalah alat diagnostik eksternal dan bukan basis data situs. Pengajuan sitemap atau URL Inspection manual membantu Google menemukan halaman baru, tetapi Google tetap menentukan apakah suatu halaman layak dirayapi dan diindeks.
                </p>
                <a
                  href="https://search.google.com/search-console"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-xs font-bold text-[#3978B9] hover:underline"
                >
                  Buka Google Search Console <ExternalLink size={13} />
                </a>
              </div>
            </div>
          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === 'settings' && settingsForm && (
          <AdminSettingsPanel
            settingsForm={settingsForm}
            onChangeSettings={setSettingsForm}
            onSaveSettings={handleSaveSettings}
            csrfToken={csrfToken}
            onNotifySuccess={notifySuccess}
            onNotifyError={notifyError}
            onAfterRestore={() => {
              onPublicDataChanged();
              void loadDashboard();
            }}
          />
        )}
      </main>

      <AlertDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open && !deletingItem) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Konfirmasi Penghapusan</AlertDialogTitle>
            <AlertDialogDescription>
              Anda akan menghapus &ldquo;{pendingDelete?.label}&rdquo;. Tindakan ini tidak dapat dibatalkan setelah dijalankan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingItem}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={deletingItem}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDelete();
              }}
            >
              {deletingItem ? 'Menghapus...' : 'Ya, Hapus'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {editingArticle && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 bg-[#0F2542]/60 flex items-center justify-center p-6">
              <div className="rounded-3xl bg-white px-8 py-6 text-sm font-bold text-[#17365D] ixh-shadow-card">
                Memuat editor artikel...
              </div>
            </div>
          }
        >
          <LazyArticleEditorModal
            initialArticle={editingArticle}
            allArticles={dashboard.articles}
            settings={dashboard.settings}
            siteOrigin={dashboard.settings.siteOrigin}
            mediaLibrary={dashboard.media}
            csrfToken={csrfToken}
            onUploadMedia={uploadMediaFile}
            onUploadFile={uploadFileToServer}
            onSave={handleSaveArticle}
            onClose={() => setEditingArticle(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
