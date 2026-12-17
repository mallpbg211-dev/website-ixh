import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const SESSION_COOKIE_NAME = 'ixh_admin_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

const DEV_EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
const PLACEHOLDER_USERNAMES = new Set(['admin-ixh']);
const PLACEHOLDER_PASSWORDS = new Set(['ixh-spensari-admin-change-me', 'ixh-spensari-admin']);
const PLACEHOLDER_SECRETS = new Set(['replace-with-random-64-char-secret-in-production']);

export function validateProductionAuthConfig(
  env: Record<string, string | undefined> = process.env,
  isProd: boolean = env.NODE_ENV === 'production',
): { ok: true } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const username = (env.ADMIN_USERNAME ?? '').trim();
  const password = env.ADMIN_PASSWORD ?? '';
  const secret = env.ADMIN_SESSION_SECRET ?? '';

  if (!username) {
    errors.push('ADMIN_USERNAME wajib diisi.');
  } else if (isProd && PLACEHOLDER_USERNAMES.has(username)) {
    errors.push('ADMIN_USERNAME di production tidak boleh memakai nilai contoh dari .env.example.');
  }

  if (!password) {
    errors.push('ADMIN_PASSWORD wajib diisi.');
  } else if (isProd && PLACEHOLDER_PASSWORDS.has(password)) {
    errors.push('ADMIN_PASSWORD di production tidak boleh memakai nilai contoh dari .env.example.');
  }

  if (!secret) {
    errors.push('ADMIN_SESSION_SECRET wajib diisi.');
  } else if (isProd && PLACEHOLDER_SECRETS.has(secret)) {
    errors.push('ADMIN_SESSION_SECRET di production tidak boleh memakai nilai contoh.');
  } else if (secret.length < 32) {
    errors.push('ADMIN_SESSION_SECRET minimal harus 32 karakter.');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true };
}

export function assertAdminAuthConfigOnStartup(
  env: Record<string, string | undefined> = process.env,
): void {
  const isProd = env.NODE_ENV === 'production';
  const result = validateProductionAuthConfig(env, isProd);
  if (result.ok) return;

  if (isProd) {
    console.warn('[PERINGATAN PROD] Autentikasi admin dinonaktifkan sampai konfigurasi berikut lengkap dan aman:');
    for (const msg of result.errors) {
      console.warn(`  - ${msg}`);
    }
    return;
  }

  const credsConfigured = getAdminCredentials(env) !== null;
  if (!credsConfigured) {
    console.warn(
      '[PERINGATAN DEV] Autentikasi admin DINONAKTIFKAN sampai ADMIN_USERNAME dan ADMIN_PASSWORD diisi pada berkas .env:',
    );
  } else {
    console.warn('[PERINGATAN DEV] Catatan konfigurasi autentikasi admin (secret sesi sementara aktif):');
  }
  for (const msg of result.errors) {
    console.warn(`  - ${msg}`);
  }
}

function getSessionSecret(): string {
  const envSecret = process.env.ADMIN_SESSION_SECRET;
  if (process.env.NODE_ENV === 'production') {
    if (!envSecret || envSecret.length < 32) {
      throw new Error('ADMIN_SESSION_SECRET production tidak terkonfigurasi.');
    }
    return envSecret;
  }
  return envSecret && envSecret.length >= 32 ? envSecret : DEV_EPHEMERAL_SECRET;
}

export function getAdminCredentials(
  env: Record<string, string | undefined> = process.env,
): { username: string; password: string } | null {
  if (env.NODE_ENV === 'production' && !validateProductionAuthConfig(env, true).ok) {
    return null;
  }
  const username = (env.ADMIN_USERNAME ?? '').trim();
  const password = env.ADMIN_PASSWORD ?? '';
  if (!username || !password) return null;
  return { username, password };
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyAdminCredentials(
  username: string,
  password: string,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const expected = getAdminCredentials(env);
  if (!expected) return false;
  const userOk = safeEqual(username.trim(), expected.username);
  const passOk = safeEqual(password, expected.password);
  return userOk && passOk;
}

export interface SessionPayload {
  sid: string;
  user: string;
  exp: number;
  csrf: string;
}

// Daftar sesi aktif di sisi server (sid -> expiry timestamp) agar logout langsung mencabut token lama.
const activeSessions = new Map<string, number>();

export function createSessionToken(username: string): { token: string; csrf: string; sid: string } {
  const sid = crypto.randomBytes(16).toString('hex');
  const csrf = crypto.randomBytes(16).toString('hex');
  const exp = Date.now() + SESSION_TTL_MS;
  const payload: SessionPayload = {
    sid,
    user: username,
    exp,
    csrf,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  activeSessions.set(sid, exp);
  return { token: `${encoded}.${sig}`, csrf, sid };
}

export function revokeSessionById(sid: string | undefined): boolean {
  if (!sid) return false;
  return activeSessions.delete(sid);
}

export function revokeSessionToken(token: string | undefined): boolean {
  if (!token || !token.includes('.')) return false;
  const [encoded] = token.split('.');
  if (!encoded) return false;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<SessionPayload>;
    if (typeof parsed.sid === 'string' && parsed.sid) {
      return activeSessions.delete(parsed.sid);
    }
  } catch {
    // ignore malformed token
  }
  return false;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  if (process.env.NODE_ENV === 'production' && !validateProductionAuthConfig(process.env, true).ok) {
    return null;
  }
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  if (!safeEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (
      !parsed.sid ||
      !parsed.user ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      if (parsed.sid) activeSessions.delete(parsed.sid);
      return null;
    }
    const activeExp = activeSessions.get(parsed.sid);
    if (!activeExp || activeExp < Date.now()) {
      activeSessions.delete(parsed.sid);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function isHttpsPreviewHost(req?: Request): boolean {
  if (!req) return false;
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  const isHttps = req.secure || proto.includes('https');
  if (!isHttps) return false;
  const host = String(req.hostname || req.headers.host || '').toLowerCase();
  return (
    host.endsWith('.run.app') ||
    host.endsWith('.googleusercontent.com') ||
    host.endsWith('.usercontent.goog')
  );
}

export function setAdminSessionCookie(res: Response, token: string, req?: Request): void {
  const isProd = process.env.NODE_ENV === 'production';
  const useCrossSiteFrame = isHttpsPreviewHost(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    useCrossSiteFrame ? 'SameSite=None' : 'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isProd || useCrossSiteFrame) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearAdminSessionCookie(res: Response, req?: Request): void {
  const isProd = process.env.NODE_ENV === 'production';
  const useCrossSiteFrame = isHttpsPreviewHost(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    useCrossSiteFrame ? 'SameSite=None' : 'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isProd || useCrossSiteFrame) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function getAdminSession(req: Request): SessionPayload | null {
  const cookies = parseCookies(req.headers.cookie);
  return verifySessionToken(cookies[SESSION_COOKIE_NAME]);
}

export function revokeAdminSession(req: Request): boolean {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  const session = verifySessionToken(token);
  if (session) {
    return revokeSessionById(session.sid);
  }
  return revokeSessionToken(token);
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Cache-Control', 'no-store');

  const session = getAdminSession(req);
  if (!session) {
    res.status(401).json({ error: 'Autentikasi admin diperlukan.' });
    return;
  }

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const csrfHeader = req.headers['x-csrf-token'];
    const csrfStr = Array.isArray(csrfHeader) ? csrfHeader[0] : csrfHeader;
    if (!csrfStr || !safeEqual(csrfStr, session.csrf)) {
      res.status(403).json({ error: 'Token CSRF tidak valid.' });
      return;
    }
  }

  next();
}

const GUESTBOOK_WINDOW_MS = 60_000;
const GUESTBOOK_MAX_REQUESTS = 5;
const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_MAX_FAILURES = 5;
const VIDEO_UPLOAD_WINDOW_MS = 15 * 60_000;
const VIDEO_UPLOAD_MAX_REQUESTS = 10;

const guestbookHits = new Map<string, number[]>();
const loginFailures = new Map<string, number[]>();
const videoUploadHits = new Map<string, number[]>();

export function checkVideoUploadRateLimit(ip: string, now: number = Date.now()): boolean {
  const recent = (videoUploadHits.get(ip) ?? []).filter(
    (ts) => now - ts < VIDEO_UPLOAD_WINDOW_MS,
  );
  if (recent.length >= VIDEO_UPLOAD_MAX_REQUESTS) {
    videoUploadHits.set(ip, recent);
    return false;
  }
  recent.push(now);
  videoUploadHits.set(ip, recent);
  return true;
}

export function getVideoUploadMaxMb(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = Number(env.VIDEO_MAX_MB);
  if (!Number.isFinite(raw) || raw < 1) return 50;
  return Math.min(500, Math.floor(raw));
}

export function getVideoUploadMaxBytes(
  env: Record<string, string | undefined> = process.env,
): number {
  return getVideoUploadMaxMb(env) * 1024 * 1024;
}

export function checkGuestbookRateLimit(ip: string, now: number = Date.now()): boolean {
  const recent = (guestbookHits.get(ip) ?? []).filter((ts) => now - ts < GUESTBOOK_WINDOW_MS);
  if (recent.length >= GUESTBOOK_MAX_REQUESTS) {
    guestbookHits.set(ip, recent);
    return false;
  }
  recent.push(now);
  guestbookHits.set(ip, recent);
  return true;
}

export function checkLoginRateLimit(
  ip: string,
  now: number = Date.now(),
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const recent = (loginFailures.get(ip) ?? []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  if (recent.length > 0) {
    loginFailures.set(ip, recent);
  } else {
    loginFailures.delete(ip);
  }

  if (recent.length >= LOGIN_MAX_FAILURES) {
    const oldest = recent[0];
    const remainingMs = Math.max(1000, LOGIN_WINDOW_MS - (now - oldest));
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(remainingMs / 1000),
    };
  }
  return { allowed: true };
}

export function recordLoginFailure(ip: string, now: number = Date.now()): void {
  const recent = (loginFailures.get(ip) ?? []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  recent.push(now);
  loginFailures.set(ip, recent);
}

export function resetLoginFailures(ip: string): void {
  loginFailures.delete(ip);
}

export function cleanupRateLimitMaps(now: number = Date.now()): void {
  for (const [ip, timestamps] of guestbookHits.entries()) {
    const active = timestamps.filter((ts) => now - ts < GUESTBOOK_WINDOW_MS);
    if (active.length === 0) guestbookHits.delete(ip);
    else guestbookHits.set(ip, active);
  }
  for (const [ip, timestamps] of loginFailures.entries()) {
    const active = timestamps.filter((ts) => now - ts < LOGIN_WINDOW_MS);
    if (active.length === 0) loginFailures.delete(ip);
    else loginFailures.set(ip, active);
  }
  for (const [ip, timestamps] of videoUploadHits.entries()) {
    const active = timestamps.filter((ts) => now - ts < VIDEO_UPLOAD_WINDOW_MS);
    if (active.length === 0) videoUploadHits.delete(ip);
    else videoUploadHits.set(ip, active);
  }
  for (const [sid, exp] of activeSessions.entries()) {
    if (exp < now) activeSessions.delete(sid);
  }
}

const cleanupInterval = setInterval(() => {
  cleanupRateLimitMaps();
}, 5 * 60_000);
cleanupInterval.unref();

export function validateUploadedImageBuffer(
  buffer: Buffer,
  claimedMime: string,
): { valid: true; ext: 'jpg' | 'png' | 'webp'; mime: string } | { valid: false; error: string } {
  const MAX_BYTES = 5 * 1024 * 1024;
  if (buffer.length === 0 || buffer.length > MAX_BYTES) {
    return { valid: false, error: 'Ukuran gambar harus antara 1 byte dan 5 MB.' };
  }

  // JPEG: FF D8 FF
  const isJpeg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  // WebP: RIFF....WEBP
  const isWebp =
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP';

  if (isJpeg && (claimedMime === 'image/jpeg' || claimedMime === 'image/jpg' || !claimedMime)) {
    return { valid: true, ext: 'jpg', mime: 'image/jpeg' };
  }
  if (isPng && (claimedMime === 'image/png' || !claimedMime)) {
    return { valid: true, ext: 'png', mime: 'image/png' };
  }
  if (isWebp && (claimedMime === 'image/webp' || !claimedMime)) {
    return { valid: true, ext: 'webp', mime: 'image/webp' };
  }

  return {
    valid: false,
    error: 'Format gambar tidak didukung atau tidak cocok. Hanya JPG, PNG, dan WebP yang diizinkan.',
  };
}

const ALLOWED_DOC_EXTS = new Set(['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx']);
const DOC_EXT_TO_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

export function validateUploadedDocumentBuffer(
  buffer: Buffer,
  filename: string,
): { valid: true; ext: string; mime: string } | { valid: false; error: string } {
  const MAX_BYTES = 10 * 1024 * 1024;
  if (buffer.length === 0 || buffer.length > MAX_BYTES) {
    return { valid: false, error: 'Ukuran berkas lampiran harus antara 1 byte dan 10 MB.' };
  }

  const extMatch = /\.([a-zA-Z0-9]+)$/.exec(filename.trim());
  const ext = extMatch ? extMatch[1].toLowerCase() : '';
  if (!ALLOWED_DOC_EXTS.has(ext)) {
    return {
      valid: false,
      error: 'Jenis berkas tidak didukung. Hanya PDF, DOC, DOCX, XLS, XLSX, PPT, dan PPTX yang diizinkan.',
    };
  }

  // PDF: %PDF-
  const isPdf = buffer.length >= 5 && buffer.toString('ascii', 0, 5) === '%PDF-';
  // OOXML (docx/xlsx/pptx): PK\x03\x04
  const isZip =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;
  // Legacy OLE Office (doc/xls/ppt): D0 CF 11 E0 A1 B1 1A E1
  const isOle =
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0;

  if (ext === 'pdf' && isPdf) {
    return { valid: true, ext: 'pdf', mime: DOC_EXT_TO_MIME.pdf };
  }
  if ((ext === 'docx' || ext === 'xlsx' || ext === 'pptx') && isZip) {
    return { valid: true, ext, mime: DOC_EXT_TO_MIME[ext] };
  }
  if ((ext === 'doc' || ext === 'xls' || ext === 'ppt') && isOle) {
    return { valid: true, ext, mime: DOC_EXT_TO_MIME[ext] };
  }

  return {
    valid: false,
    error: 'Isi berkas tidak cocok dengan ekstensi dokumen yang dipilih.',
  };
}

export function validateVideoMagicBytes(
  buffer: Buffer,
): { valid: true; ext: 'mp4' | 'webm'; mime: 'video/mp4' | 'video/webm' } | { valid: false; error: string } {
  // WebM: EBML header 1A 45 DF A3
  const isWebm =
    buffer.length >= 4 &&
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3;

  if (isWebm) {
    return { valid: true, ext: 'webm', mime: 'video/webm' };
  }

  // MP4: 'ftyp' at byte offset 4..8
  const isMp4 = buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp';
  if (isMp4) {
    return { valid: true, ext: 'mp4', mime: 'video/mp4' };
  }

  return {
    valid: false,
    error: 'Format berkas video tidak valid. Hanya berkas MP4 atau WebM asli yang diizinkan.',
  };
}

