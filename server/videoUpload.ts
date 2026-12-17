import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Readable } from 'node:stream';
import type { Request, Response } from 'express';
import { slugify } from '../src/lib/cmsLogic';
import { validateVideoMagicBytes } from './auth';

export const ALLOWED_VIDEO_FILENAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{1,180}\.(mp4|webm)$/;

export function buildCspDirectives(isProd: boolean) {
  return {
    defaultSrc: ["'self'"],
    scriptSrc: isProd
      ? ["'self'", 'https://www.youtube.com']
      : ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'https://www.youtube.com'],
    styleSrc: ["'self'", "'unsafe-inline'"],
    fontSrc: ["'self'", 'data:'],
    imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
    mediaSrc: ["'self'"],
    frameSrc: ["'self'", 'https://www.youtube-nocookie.com'],
    connectSrc: isProd ? ["'self'"] : ["'self'", 'ws:', 'wss:'],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
  };
}

export type StreamVideoResult =
  | {
      ok: true;
      filename: string;
      url: string;
      mimeType: 'video/mp4' | 'video/webm';
      sizeBytes: number;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

export async function streamVideoUploadToDisk(params: {
  stream: Readable;
  uploadRoot: string;
  maxBytes: number;
  originalFilename?: string;
}): Promise<StreamVideoResult> {
  const { stream, uploadRoot, maxBytes, originalFilename = 'video-ixh.mp4' } = params;
  const videosDir = path.resolve(uploadRoot, 'videos');
  fs.mkdirSync(videosDir, { recursive: true });

  const tmpName = `.tmp-${process.pid}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  const tmpPath = path.join(videosDir, tmpName);

  const safeUnlinkTmp = () => {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // ignore cleanup error
    }
  };

  return new Promise<StreamVideoResult>((resolve) => {
    const writeStream = fs.createWriteStream(tmpPath, { flags: 'wx' });
    let bytesReceived = 0;
    let headerBuf = Buffer.alloc(0);
    let settled = false;

    const finishWithError = (status: number, error: string, destroyInput = false) => {
      if (settled) return;
      settled = true;
      stream.removeListener('data', onData);
      stream.removeListener('end', onEnd);
      stream.removeListener('aborted', onAborted);
      stream.removeListener('error', onStreamError);
      if (destroyInput && typeof stream.destroy === 'function') {
        stream.destroy();
      }
      writeStream.destroy();
      safeUnlinkTmp();
      resolve({ ok: false, status, error });
    };

    const onData = (chunk: Buffer | string) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytesReceived += buf.length;

      if (bytesReceived > maxBytes) {
        const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
        finishWithError(
          413,
          `Ukuran berkas video melebihi batas maksimal server (${maxMb} MB).`,
          true,
        );
        return;
      }

      if (headerBuf.length < 16) {
        const needed = 16 - headerBuf.length;
        headerBuf = Buffer.concat([headerBuf, buf.subarray(0, needed)]);
      }

      const canContinue = writeStream.write(buf);
      if (!canContinue) {
        stream.pause();
        writeStream.once('drain', () => {
          if (!settled) stream.resume();
        });
      }
    };

    const onEnd = () => {
      if (settled) return;
      writeStream.end(() => {
        if (settled) return;
        if (bytesReceived === 0) {
          finishWithError(400, 'Berkas video kosong.');
          return;
        }
        const magic = validateVideoMagicBytes(headerBuf);
        if (!magic.valid) {
          finishWithError(400, magic.error);
          return;
        }

        try {
          const slugBase =
            slugify(originalFilename.replace(/\.[^.]+$/, '')).slice(0, 40) || 'video-ixh';
          const finalFilename = `${slugBase}-${crypto.randomBytes(8).toString('hex')}.${magic.ext}`;
          const finalPath = path.join(videosDir, finalFilename);
          fs.renameSync(tmpPath, finalPath);
          settled = true;
          resolve({
            ok: true,
            filename: finalFilename,
            url: `/uploads/videos/${finalFilename}`,
            mimeType: magic.mime,
            sizeBytes: bytesReceived,
          });
        } catch (err) {
          finishWithError(
            500,
            err instanceof Error ? err.message : 'Gagal menyimpan berkas video ke penyimpanan.',
          );
        }
      });
    };

    const onAborted = () => {
      finishWithError(499, 'Unggahan video dibatalkan sebelum selesai.');
    };

    const onStreamError = (err: unknown) => {
      finishWithError(
        400,
        err instanceof Error ? err.message : 'Gagal membaca stream unggahan video.',
      );
    };

    writeStream.on('error', (err) => {
      finishWithError(500, err instanceof Error ? err.message : 'Gagal menulis berkas sementara.');
    });

    stream.on('data', onData);
    stream.on('end', onEnd);
    stream.on('aborted', onAborted);
    stream.on('error', onStreamError);
  });
}

export function serveUploadedVideoFile(req: Request, res: Response, uploadRoot: string): void {
  const filename = String(req.params.filename ?? '').trim();
  if (!ALLOWED_VIDEO_FILENAME_RE.test(filename)) {
    res.status(404).end();
    return;
  }

  const videosDir = path.resolve(uploadRoot, 'videos');
  const filePath = path.resolve(videosDir, filename);
  if (!filePath.startsWith(videosDir + path.sep) || !fs.existsSync(filePath)) {
    res.status(404).end();
    return;
  }

  let stat: fs.Stats;
  try {
    const lstat = fs.lstatSync(filePath);
    if (lstat.isSymbolicLink() || !lstat.isFile()) {
      res.status(404).end();
      return;
    }
    stat = lstat;
  } catch {
    res.status(404).end();
    return;
  }

  const totalSize = stat.size;
  const contentType = filename.endsWith('.webm') ? 'video/webm' : 'video/mp4';

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400');

  const rangeHeader = req.headers.range;
  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match || (match[1] === '' && match[2] === '')) {
      res.setHeader('Content-Range', `bytes */${totalSize}`);
      res.status(416).end();
      return;
    }

    let start: number;
    let end: number;
    if (match[1] === '' && match[2] !== '') {
      const suffixLen = Number.parseInt(match[2], 10);
      if (!Number.isFinite(suffixLen) || suffixLen <= 0 || totalSize === 0) {
        res.setHeader('Content-Range', `bytes */${totalSize}`);
        res.status(416).end();
        return;
      }
      start = Math.max(0, totalSize - suffixLen);
      end = totalSize - 1;
    } else {
      start = Number.parseInt(match[1], 10);
      end = match[2] ? Math.min(Number.parseInt(match[2], 10), totalSize - 1) : totalSize - 1;
    }

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end < start ||
      start >= totalSize
    ) {
      res.setHeader('Content-Range', `bytes */${totalSize}`);
      res.status(416).end();
      return;
    }

    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
    res.setHeader('Content-Length', String(end - start + 1));

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const readStream = fs.createReadStream(filePath, { start, end });
    readStream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    });
    readStream.pipe(res);
    return;
  }

  res.status(200);
  res.setHeader('Content-Length', String(totalSize));
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const readStream = fs.createReadStream(filePath);
  readStream.on('error', () => {
    if (!res.headersSent) res.status(500).end();
    else res.destroy();
  });
  readStream.pipe(res);
}
