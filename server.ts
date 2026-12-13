import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import multer from 'multer';

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const TEMP_ROOT = path.resolve(os.tmpdir(), 'leo-media-tools-tmp');
const SAMPLE_ROOT = path.resolve(os.tmpdir(), 'leo-media-tools-samples');

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB
const MAX_REMOTE_BYTES = 150 * 1024 * 1024; // 150 MB
const FILE_TTL_MS = 15 * 60 * 1000; // 15 minutes automatic deletion

const VIDEO_EXTS = new Set(['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a']);
const ALL_SUPPORTED_EXTS = new Set([...VIDEO_EXTS, ...AUDIO_EXTS]);

const TARGET_VIDEO_FORMATS = new Set(['mp4', 'webm', 'mov']);
const TARGET_AUDIO_FORMATS = new Set(['mp3', 'wav', 'aac', 'ogg']);
const ALL_TARGET_FORMATS = new Set([...TARGET_VIDEO_FORMATS, ...TARGET_AUDIO_FORMATS]);

const RESTRICTED_DRM_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'music.youtube.com',
  'netflix.com',
  'www.netflix.com',
  'disneyplus.com',
  'www.disneyplus.com',
  'hulu.com',
  'www.hulu.com',
  'primevideo.com',
  'www.primevideo.com',
  'spotify.com',
  'open.spotify.com',
  'music.apple.com',
  'tv.apple.com',
  'tiktok.com',
  'www.tiktok.com',
  'instagram.com',
  'www.instagram.com',
  'facebook.com',
  'www.facebook.com',
  'fb.watch',
  'twitch.tv',
  'www.twitch.tv',
  'vimeo.com',
  'player.vimeo.com',
  'soundcloud.com',
  'www.soundcloud.com',
  'max.com',
  'www.max.com',
  'hbomax.com',
  'crunchyroll.com',
  'www.crunchyroll.com',
  'paramountplus.com',
  'peacocktv.com',
]);

interface StoredFileRecord {
  id: string;
  filePath: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  expiresAt: number;
  thumbnailPath?: string;
}

interface JobRecord {
  jobId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number;
  inputFilename: string;
  outputFilename?: string;
  targetFormat: string;
  outputFileId?: string;
  outputSizeBytes?: number;
  durationSeconds?: number;
  expiresAt: number;
  error?: string;
  deleted?: boolean;
}

interface ProbeSummary {
  formatName: string;
  durationSeconds: number;
  bitrate?: number;
  videoStream?: {
    codec: string;
    width?: number;
    height?: number;
    fps?: string;
    bitrate?: number;
  };
  audioStream?: {
    codec: string;
    sampleRate?: number;
    channels?: number;
    bitrate?: number;
  };
}

interface AnalysisRecord {
  analysisId: string;
  status: 'processing' | 'ready' | 'failed';
  httpStatus?: number;
  error?: string;
  result?: {
    analysisId: string;
    sourceUrl: string;
    title: string;
    filename: string;
    mediaType: 'video' | 'audio';
    format: string;
    mimeType: string;
    durationSeconds: number;
    fileSizeBytes: number;
    thumbnailUrl?: string;
    videoStream?: ProbeSummary['videoStream'];
    audioStream?: ProbeSummary['audioStream'];
    permittedFormats: string[];
    expiresAt: number;
  };
  expiresAt: number;
}

const storedFiles = new Map<string, StoredFileRecord>();
const jobs = new Map<string, JobRecord>();
const analyses = new Map<string, AnalysisRecord>();
let ffmpegAvailable = false;

function ensureDirSync(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
}

function confineToTemp(targetPath: string, rootDir: string = TEMP_ROOT): string {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(rootDir + path.sep)) {
    throw new Error('Invalid file path boundary');
  }
  return resolved;
}

function sanitizeFilename(rawName: string, fallbackExt = 'bin'): string {
  const base = path.basename(rawName || `media.${fallbackExt}`);
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^\.+/, '');
  return cleaned.slice(0, 120) || `media.${fallbackExt}`;
}

function getExt(filename: string): string {
  const ext = path.extname(filename).toLowerCase().replace('.', '');
  return ext;
}

function getMimeForFormat(fmt: string): string {
  switch (fmt.toLowerCase()) {
    case 'mp4':
      return 'video/mp4';
    case 'webm':
      return 'video/webm';
    case 'mov':
      return 'video/quicktime';
    case 'mp3':
      return 'audio/mpeg';
    case 'wav':
      return 'audio/wav';
    case 'aac':
      return 'audio/aac';
    case 'ogg':
      return 'audio/ogg';
    default:
      return 'application/octet-stream';
  }
}

async function safeUnlink(filePath?: string): Promise<void> {
  if (!filePath) return;
  try {
    const safePath = confineToTemp(filePath, TEMP_ROOT);
    await fsPromises.unlink(safePath);
  } catch {
    // Already deleted or non-existent
  }
}

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA fc00::/7
    if (lower.startsWith('fe80:') || lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return true; // Link-local fe80::/10
    }
    if (lower.startsWith('::ffff:')) {
      const v4 = lower.replace('::ffff:', '');
      return isPrivateOrReservedIp(v4);
    }
    return false;
  }
  return true;
}

function isRestrictedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (RESTRICTED_DRM_HOSTS.has(host)) return true;
  for (const restricted of RESTRICTED_DRM_HOSTS) {
    if (host.endsWith(`.${restricted}`)) return true;
  }
  return false;
}

function normalizeUrlInput(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/samples/')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$|\?)/.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  const normalized = normalizeUrlInput(rawUrl);
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new Error('Please enter a valid HTTP or HTTPS media URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS media URLs are supported.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded credentials are not permitted.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Private or local network URLs are not permitted.');
  }

  if (isRestrictedHost(hostname)) {
    throw new Error(
      'This platform uses DRM or restricted streaming controls. Leo Media Tools only processes direct, publicly authorized media files and never bypasses platform restrictions.'
    );
  }

  const lowerPath = parsed.pathname.toLowerCase();
  if (lowerPath.endsWith('.m3u8') || lowerPath.endsWith('.mpd') || lowerPath.endsWith('.ism')) {
    throw new Error(
      'Adaptive or encrypted streaming manifests (.m3u8, .mpd) are not supported. Please provide a direct media file URL (.mp4, .webm, .mp3, .wav, .ogg, .aac).'
    );
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Access to private or internal IP addresses is blocked.');
    }
  } else {
    let records: Array<{ address: string }>;
    try {
      records = await dns.lookup(hostname, { all: true });
    } catch {
      throw new Error('Could not resolve the media host domain.');
    }
    if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
      throw new Error('Resolved host points to a restricted or private network address.');
    }
  }

  return parsed;
}

function resolveBuiltinSamplePath(rawUrl: string): string | null {
  try {
    const trimmed = rawUrl.trim();
    let pathname = trimmed;
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const parsed = new URL(trimmed);
      pathname = parsed.pathname;
    }
    if (pathname === '/api/samples/demo-video.mp4') {
      return path.join(SAMPLE_ROOT, 'demo-video.mp4');
    }
    if (pathname === '/api/samples/demo-audio.wav') {
      return path.join(SAMPLE_ROOT, 'demo-audio.wav');
    }
  } catch {
    return null;
  }
  return null;
}

function extractDirectMediaFromHtml(html: string, baseUrl: URL): { mediaUrl: string; pageTitle?: string } | null {
  const titleMatch = html.match(/<title[^>]*>([^<]{1,180})<\/title>/i);
  const pageTitle = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : undefined;

  const patterns = [
    /<meta[^>]+property=["']og:video:secure_url["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:video:secure_url["']/i,
    /<meta[^>]+property=["']og:video:url["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:video:url["']/i,
    /<meta[^>]+property=["']og:video["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:video["']/i,
    /<meta[^>]+property=["']og:audio["'][^>]+content=["']([^"']+)["']/i,
    /<video[^>]+src=["']([^"']+)["']/i,
    /<audio[^>]+src=["']([^"']+)["']/i,
    /<source[^>]+src=["']([^"']+)["'][^>]+type=["'](?:video|audio)\/[^"']+["']/i,
    /<source[^>]+type=["'](?:video|audio)\/[^"']+["'][^>]+src=["']([^"']+)["']/i,
    /<source[^>]+src=["']([^"']+\.(?:mp4|webm|mov|mp3|wav|ogg|aac|m4a)(?:\?[^"']*)?)["']/i,
  ];

  for (const regex of patterns) {
    const match = html.match(regex);
    if (match?.[1]) {
      const candidate = match[1].replace(/&amp;/g, '&').trim();
      if (!candidate || candidate.startsWith('blob:') || candidate.startsWith('data:')) continue;
      try {
        const resolved = new URL(candidate, baseUrl);
        if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
          return { mediaUrl: resolved.toString(), pageTitle };
        }
      } catch {
        continue;
      }
    }
  }
  return null;
}

async function fetchWithValidatedRedirects(rawUrl: string): Promise<{ response: globalThis.Response; finalUrl: URL }> {
  let currentUrl = normalizeUrlInput(rawUrl);

  for (let hop = 0; hop < 4; hop++) {
    const validated = await validateExternalUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);

    try {
      const res = await fetch(validated.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'video/*,audio/*,text/html;q=0.9,*/*;q=0.8',
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          throw new Error('Remote server returned an invalid redirect.');
        }
        currentUrl = new URL(location, validated).toString();
        continue;
      }

      if (!res.ok) {
        throw new Error(`Remote server responded with status ${res.status}.`);
      }

      return { response: res, finalUrl: validated };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Unable to reach the media URL after redirects.');
}

async function fetchSafeRemoteFile(
  rawUrl: string,
  destPath: string,
  allowHtmlExtraction = true
): Promise<{ filename: string; mimeType: string; sizeBytes: number; pageTitle?: string }> {
  const { response, finalUrl } = await fetchWithValidatedRedirects(rawUrl);

  if (!response.body) {
    throw new Error('Unable to read media stream from the provided URL.');
  }

  const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const contentLenHeader = response.headers.get('content-length');
  if (contentLenHeader && Number(contentLenHeader) > MAX_REMOTE_BYTES) {
    throw new Error('Remote media file exceeds the 150 MB maximum limit.');
  }

  // If the user pasted an open public webpage, inspect up to 512 KB for an unencrypted direct <video>/<audio>/og:video tag
  if (allowHtmlExtraction && (contentType === 'text/html' || contentType === 'application/xhtml+xml')) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let htmlBytes = 0;
    const MAX_HTML_BYTES = 512 * 1024;
    while (htmlBytes < MAX_HTML_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      htmlBytes += value.byteLength;
    }
    await reader.cancel().catch(() => {});
    const htmlText = Buffer.concat(chunks).toString('utf8');
    const extracted = extractDirectMediaFromHtml(htmlText, finalUrl);
    if (!extracted) {
      throw new Error(
        'No direct, unencrypted video or audio file was found on this webpage. Please paste a direct media file URL (.mp4, .webm, .mp3, .wav, .ogg, .aac).'
      );
    }
    const nested = await fetchSafeRemoteFile(extracted.mediaUrl, destPath, false);
    return {
      ...nested,
      pageTitle: extracted.pageTitle,
    };
  }

  const allowedRemoteMime =
    contentType.startsWith('video/') ||
    contentType.startsWith('audio/') ||
    contentType === 'application/octet-stream' ||
    contentType === 'binary/octet-stream' ||
    contentType === '';

  if (!allowedRemoteMime) {
    throw new Error(
      `Unsupported remote content type (${contentType}). Provide a direct video or audio file URL rather than a restricted webpage.`
    );
  }

  const safeDest = confineToTemp(destPath, TEMP_ROOT);
  const fileStream = fs.createWriteStream(safeDest, { mode: 0o600 });
  let totalBytes = 0;

  try {
    const reader = response.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_REMOTE_BYTES) {
        await reader.cancel();
        throw new Error('Remote media stream exceeded the 150 MB maximum limit.');
      }
      await new Promise<void>((resolve, reject) => {
        fileStream.write(Buffer.from(value), (err) => (err ? reject(err) : resolve()));
      });
    }
  } catch (err) {
    fileStream.destroy();
    await safeUnlink(safeDest);
    throw err;
  }

  await new Promise<void>((resolve, reject) => {
    fileStream.end((err?: Error | null) => (err ? reject(err) : resolve()));
  });

  const baseFromPath = path.basename(finalUrl.pathname) || 'remote-media.mp4';
  return {
    filename: sanitizeFilename(baseFromPath),
    mimeType: contentType || 'application/octet-stream',
    sizeBytes: totalBytes,
  };
}

async function probeMediaFile(filePath: string): Promise<ProbeSummary> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'quiet',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    filePath,
  ]);

  const parsed = JSON.parse(stdout) as {
    format?: { format_name?: string; duration?: string; bit_rate?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      width?: number;
      height?: number;
      r_frame_rate?: string;
      sample_rate?: string;
      channels?: number;
      bit_rate?: string;
    }>;
  };

  if (!parsed.streams || parsed.streams.length === 0) {
    throw new Error('No valid audio or video streams were detected in this file.');
  }

  const video = parsed.streams.find((s) => s.codec_type === 'video' && s.codec_name !== 'mjpeg' && s.codec_name !== 'png');
  const audio = parsed.streams.find((s) => s.codec_type === 'audio');

  if (!video && !audio) {
    throw new Error('File does not contain supported video or audio streams.');
  }

  let fpsStr: string | undefined;
  if (video?.r_frame_rate && video.r_frame_rate.includes('/')) {
    const [num, den] = video.r_frame_rate.split('/').map(Number);
    if (den > 0) {
      fpsStr = (num / den).toFixed(2).replace(/\.00$/, '');
    }
  }

  return {
    formatName: (parsed.format?.format_name || 'media').split(',')[0],
    durationSeconds: Number(parsed.format?.duration || 0),
    bitrate: parsed.format?.bit_rate ? Number(parsed.format.bit_rate) : undefined,
    videoStream: video
      ? {
          codec: video.codec_name || 'unknown',
          width: video.width,
          height: video.height,
          fps: fpsStr,
          bitrate: video.bit_rate ? Number(video.bit_rate) : undefined,
        }
      : undefined,
    audioStream: audio
      ? {
          codec: audio.codec_name || 'unknown',
          sampleRate: audio.sample_rate ? Number(audio.sample_rate) : undefined,
          channels: audio.channels,
          bitrate: audio.bit_rate ? Number(audio.bit_rate) : undefined,
        }
      : undefined,
  };
}

async function generateVideoThumbnail(videoPath: string, thumbPath: string, durationSeconds: number): Promise<boolean> {
  try {
    const seekSec = durationSeconds > 2 ? '00:00:01' : '00:00:00';
    await execFileAsync('ffmpeg', [
      '-y',
      '-ss',
      seekSec,
      '-i',
      videoPath,
      '-vframes',
      '1',
      '-vf',
      'scale=640:-2',
      '-q:v',
      '3',
      thumbPath,
    ]);
    return fs.existsSync(thumbPath);
  } catch {
    return false;
  }
}

function buildFfmpegArgs(
  inputPath: string,
  outputPath: string,
  targetFormat: string,
  options: { audioBitrate?: string; videoResolution?: string; hasVideo?: boolean }
): string[] {
  const args = ['-y', '-i', inputPath, '-progress', 'pipe:1', '-nostats'];
  const bitrate = ['128k', '192k', '256k', '320k'].includes(options.audioBitrate || '')
    ? options.audioBitrate!
    : '192k';

  if (TARGET_AUDIO_FORMATS.has(targetFormat)) {
    args.push('-vn');
    if (targetFormat === 'mp3') {
      args.push('-c:a', 'libmp3lame', '-b:a', bitrate);
    } else if (targetFormat === 'wav') {
      args.push('-c:a', 'pcm_s16le');
    } else if (targetFormat === 'aac') {
      args.push('-c:a', 'aac', '-b:a', bitrate, '-f', 'adts');
    } else if (targetFormat === 'ogg') {
      args.push('-c:a', 'libvorbis', '-b:a', bitrate);
    }
    args.push(outputPath);
    return args;
  }

  // Video output formats
  if (!options.hasVideo) {
    throw new Error('Cannot convert an audio-only file into a video container.');
  }

  const scaleFilter =
    options.videoResolution === '1080p'
      ? 'scale=-2:min(1080\\,ih)'
      : options.videoResolution === '720p'
        ? 'scale=-2:min(720\\,ih)'
        : options.videoResolution === '480p'
          ? 'scale=-2:min(480\\,ih)'
          : null;

  if (scaleFilter) {
    args.push('-vf', scaleFilter);
  }

  if (targetFormat === 'mp4' || targetFormat === 'mov') {
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', bitrate);
    if (targetFormat === 'mp4') {
      args.push('-movflags', '+faststart');
    }
  } else if (targetFormat === 'webm') {
    args.push('-c:v', 'libvpx', '-b:v', '1M', '-c:a', 'libvorbis', '-b:a', bitrate);
  }

  args.push(outputPath);
  return args;
}

function startFfmpegJob(params: {
  inputPath: string;
  deleteInputOnFinish: boolean;
  inputFilename: string;
  targetFormat: string;
  durationSeconds: number;
  hasVideo: boolean;
  audioBitrate?: string;
  videoResolution?: string;
}): JobRecord {
  const jobId = crypto.randomUUID();
  const outputFileId = crypto.randomUUID();
  const baseName = sanitizeFilename(path.basename(params.inputFilename, path.extname(params.inputFilename)), params.targetFormat);
  const outputFilename = `${baseName}.${params.targetFormat}`;
  const outputPath = confineToTemp(path.join(TEMP_ROOT, `${outputFileId}.${params.targetFormat}`), TEMP_ROOT);
  const expiresAt = Date.now() + FILE_TTL_MS;

  const job: JobRecord = {
    jobId,
    status: 'processing',
    progress: 2,
    inputFilename: params.inputFilename,
    outputFilename,
    targetFormat: params.targetFormat,
    outputFileId,
    durationSeconds: params.durationSeconds,
    expiresAt,
  };
  jobs.set(jobId, job);

  let ffmpegArgs: string[];
  try {
    ffmpegArgs = buildFfmpegArgs(params.inputPath, outputPath, params.targetFormat, {
      audioBitrate: params.audioBitrate,
      videoResolution: params.videoResolution,
      hasVideo: params.hasVideo,
    });
  } catch (err) {
    job.status = 'failed';
    job.error = err instanceof Error ? err.message : 'Invalid conversion parameters.';
    if (params.deleteInputOnFinish) {
      void safeUnlink(params.inputPath);
    }
    return job;
  }

  const proc = spawn('ffmpeg', ffmpegArgs, { shell: false });
  let stderrTail = '';

  proc.stdout.on('data', (chunk: Buffer) => {
    const text = chunk.toString();
    const match = text.match(/out_time_us=(\d+)/) || text.match(/out_time_ms=(\d+)/);
    if (match && params.durationSeconds > 0) {
      const us = Number(match[1]);
      const pct = Math.min(97, Math.max(5, Math.round((us / (params.durationSeconds * 1_000_000)) * 100)));
      job.progress = pct;
    }
  });

  proc.stderr.on('data', (chunk: Buffer) => {
    stderrTail = (stderrTail + chunk.toString()).slice(-1200);
  });

  proc.on('error', async (err) => {
    job.status = 'failed';
    job.error = `Conversion engine error: ${err.message}`;
    await safeUnlink(outputPath);
    if (params.deleteInputOnFinish) {
      await safeUnlink(params.inputPath);
    }
  });

  proc.on('close', async (code) => {
    if (params.deleteInputOnFinish) {
      await safeUnlink(params.inputPath);
    }

    if (code === 0 && fs.existsSync(outputPath)) {
      const stat = await fsPromises.stat(outputPath);
      storedFiles.set(outputFileId, {
        id: outputFileId,
        filePath: outputPath,
        filename: outputFilename,
        mimeType: getMimeForFormat(params.targetFormat),
        sizeBytes: stat.size,
        expiresAt,
      });
      job.status = 'completed';
      job.progress = 100;
      job.outputSizeBytes = stat.size;
    } else {
      await safeUnlink(outputPath);
      job.status = 'failed';
      job.error = 'Media conversion failed. Ensure the source file is not corrupted and uses standard codecs.';
    }
  });

  return job;
}

async function initEnvironment(): Promise<void> {
  ensureDirSync(TEMP_ROOT);
  ensureDirSync(SAMPLE_ROOT);

  try {
    await execFileAsync('ffmpeg', ['-version']);
    await execFileAsync('ffprobe', ['-version']);
    ffmpegAvailable = true;
  } catch {
    ffmpegAvailable = false;
  }

  if (ffmpegAvailable) {
    const sampleVideo = path.join(SAMPLE_ROOT, 'demo-video.mp4');
    const sampleAudio = path.join(SAMPLE_ROOT, 'demo-audio.wav');

    if (!fs.existsSync(sampleVideo)) {
      try {
        await execFileAsync('ffmpeg', [
          '-y',
          '-f',
          'lavfi',
          '-i',
          'testsrc2=size=1280x720:rate=30:duration=4',
          '-f',
          'lavfi',
          '-i',
          'sine=frequency=440:sample_rate=44100:duration=4',
          '-c:v',
          'libx264',
          '-preset',
          'ultrafast',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          sampleVideo,
        ]);
      } catch {
        // Non-fatal
      }
    }

    if (!fs.existsSync(sampleAudio)) {
      try {
        await execFileAsync('ffmpeg', [
          '-y',
          '-f',
          'lavfi',
          '-i',
          'sine=frequency=523.25:sample_rate=44100:duration=5',
          '-ac',
          '2',
          '-c:a',
          'pcm_s16le',
          sampleAudio,
        ]);
      } catch {
        // Non-fatal
      }
    }
  }
}

async function startServer(): Promise<void> {
  await initEnvironment();

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: false,
      crossOriginResourcePolicy: false,
      originAgentCluster: false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      xFrameOptions: false,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  // Periodic automatic cleanup of expired temporary files
  setInterval(() => {
    const now = Date.now();
    for (const [id, record] of storedFiles.entries()) {
      if (record.expiresAt <= now) {
        void safeUnlink(record.filePath);
        if (record.thumbnailPath) {
          void safeUnlink(record.thumbnailPath);
        }
        storedFiles.delete(id);
      }
    }
    for (const [jobId, job] of jobs.entries()) {
      if (job.expiresAt <= now) {
        jobs.delete(jobId);
      }
    }
    for (const [analysisId, rec] of analyses.entries()) {
      if (rec.expiresAt <= now) {
        analyses.delete(analysisId);
      }
    }
  }, 30_000);

  const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please wait a few minutes and try again.' },
  });

  const processingLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Processing rate limit reached. Please wait a few minutes before starting another conversion.' },
  });

  const contactLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 8,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many contact submissions. Please try again later.' },
  });

  app.use('/api', generalLimiter);

  const upload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, TEMP_ROOT),
      filename: (_req, file, cb) => {
        const ext = getExt(file.originalname);
        const safeExt = ALL_SUPPORTED_EXTS.has(ext) ? ext : 'bin';
        cb(null, `${crypto.randomUUID()}.${safeExt}`);
      },
    }),
    limits: {
      fileSize: MAX_UPLOAD_BYTES,
      files: 1,
    },
    fileFilter: (_req, file, cb) => {
      const ext = getExt(file.originalname);
      if (!ALL_SUPPORTED_EXTS.has(ext)) {
        cb(new Error('Unsupported file extension. Supported formats: MP4, WebM, MOV, MKV, AVI, MP3, WAV, AAC, OGG, FLAC, M4A.'));
        return;
      }
      cb(null, true);
    },
  });

  // SEO endpoints: robots.txt and dynamic sitemap.xml
  app.get('/robots.txt', (req: Request, res: Response) => {
    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        `Sitemap: ${baseUrl.replace(/\/$/, '')}/sitemap.xml`,
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    const routes = [
      '/',
      '/video-tools',
      '/audio-tools',
      '/file-converter',
      '/about',
      '/contact',
      '/privacy-policy',
      '/terms',
      '/disclaimer',
      '/copyright-policy',
    ];
    const lastmod = new Date().toISOString().split('T')[0];
    const urls = routes
      .map(
        (route) =>
          `  <url>\n    <loc>${baseUrl}${route}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>${route === '/' ? '1.0' : '0.8'}</priority>\n  </url>`
      )
      .join('\n');

    res
      .type('application/xml')
      .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`);
  });

  // Capabilities endpoint
  app.get('/api/capabilities', (_req: Request, res: Response) => {
    res.json({
      ffmpegAvailable,
      maxUploadBytes: MAX_UPLOAD_BYTES,
      maxRemoteBytes: MAX_REMOTE_BYTES,
      retentionMinutes: Math.round(FILE_TTL_MS / 60000),
      supportedVideoFormats: ['mp4', 'webm', 'mov'],
      supportedAudioFormats: ['mp3', 'wav', 'aac', 'ogg'],
    });
  });

  // Built-in sample media endpoints (for safe, immediate testing)
  app.get('/api/samples/:name', (req: Request, res: Response) => {
    const name = String(req.params.name || '');
    if (name !== 'demo-video.mp4' && name !== 'demo-audio.wav') {
      res.status(404).json({ error: 'Sample not found' });
      return;
    }
    const samplePath = path.join(SAMPLE_ROOT, name);
    if (!fs.existsSync(samplePath)) {
      res.status(404).json({ error: 'Sample media unavailable' });
      return;
    }
    res.sendFile(samplePath);
  });

  function decodeMediaTarget(body: Record<string, unknown> | undefined): string {
    if (!body) return '';
    if (typeof body.encodedTarget === 'string' && body.encodedTarget.trim()) {
      try {
        const b64 = body.encodedTarget.trim().replace(/-/g, '+').replace(/_/g, '/');
        return Buffer.from(b64, 'base64').toString('utf8').trim();
      } catch {
        return '';
      }
    }
    return typeof body.url === 'string' ? body.url.trim() : '';
  }

  function decodeBase64UrlParam(val: unknown): string {
    if (typeof val !== 'string' || !val.trim()) return '';
    try {
      const b64 = val.trim().replace(/-/g, '+').replace(/_/g, '/');
      return Buffer.from(b64, 'base64').toString('utf8').trim();
    } catch {
      return '';
    }
  }

  async function handleUrlAnalyzeRequest(rawUrl: string, res: Response): Promise<void> {
    if (!ffmpegAvailable) {
      res.status(503).json({
        error: 'Media inspection engine is not configured on this server.',
      });
      return;
    }

    if (!rawUrl) {
      res.status(400).json({ error: 'Please provide a media URL to analyze.' });
      return;
    }

    const analysisId = crypto.randomUUID();
    const tempFilePath = confineToTemp(path.join(TEMP_ROOT, `${analysisId}.media`), TEMP_ROOT);
    const thumbPath = confineToTemp(path.join(TEMP_ROOT, `${analysisId}.jpg`), TEMP_ROOT);
    const record: AnalysisRecord = {
      analysisId,
      status: 'processing',
      expiresAt: Date.now() + FILE_TTL_MS,
    };
    analyses.set(analysisId, record);

    const runAnalysis = async (): Promise<void> => {
      try {
        let filename = 'media-file';
        let mimeType = 'application/octet-stream';
        let sizeBytes = 0;
        let pageTitle: string | undefined;

        const builtinSample = resolveBuiltinSamplePath(rawUrl);
        if (builtinSample && fs.existsSync(builtinSample)) {
          await fsPromises.copyFile(builtinSample, tempFilePath);
          const stat = await fsPromises.stat(tempFilePath);
          filename = path.basename(builtinSample);
          mimeType = filename.endsWith('.wav') ? 'audio/wav' : 'video/mp4';
          sizeBytes = stat.size;
        } else {
          const fetched = await fetchSafeRemoteFile(rawUrl, tempFilePath);
          filename = fetched.filename;
          mimeType = fetched.mimeType;
          sizeBytes = fetched.sizeBytes;
          pageTitle = fetched.pageTitle;
        }

        const probe = await probeMediaFile(tempFilePath);
        const isVideo = Boolean(probe.videoStream);
        let hasThumb = false;
        if (isVideo) {
          hasThumb = await generateVideoThumbnail(tempFilePath, thumbPath, probe.durationSeconds);
        }

        const expiresAt = Date.now() + FILE_TTL_MS;
        storedFiles.set(analysisId, {
          id: analysisId,
          filePath: tempFilePath,
          filename,
          mimeType,
          sizeBytes,
          expiresAt,
          thumbnailPath: hasThumb ? thumbPath : undefined,
        });

        const permittedFormats = isVideo
          ? ['original', 'mp4', 'webm', 'mov', 'mp3', 'wav']
          : ['original', 'mp3', 'wav', 'aac', 'ogg'];

        record.status = 'ready';
        record.expiresAt = expiresAt;
        record.result = {
          analysisId,
          sourceUrl: rawUrl,
          title: pageTitle || path.basename(filename, path.extname(filename)).replace(/[_-]+/g, ' '),
          filename,
          mediaType: isVideo ? 'video' : 'audio',
          format: probe.formatName,
          mimeType,
          durationSeconds: probe.durationSeconds,
          fileSizeBytes: sizeBytes,
          thumbnailUrl: hasThumb ? `/api/files/${analysisId}/thumbnail` : undefined,
          videoStream: probe.videoStream,
          audioStream: probe.audioStream,
          permittedFormats,
          expiresAt,
        };
      } catch (err) {
        await safeUnlink(tempFilePath);
        await safeUnlink(thumbPath);
        let message = err instanceof Error ? err.message : 'Could not analyze the provided URL.';
        if (err instanceof Error && err.name === 'AbortError') {
          message = 'Remote media server timed out while responding.';
        }
        const status = message.includes('DRM') || message.includes('restricted') ? 403 : 422;
        record.status = 'failed';
        record.httpStatus = status;
        record.error = message;
      }
    };

    const analysisPromise = runAnalysis();
    const raceOutcome = await Promise.race([
      analysisPromise.then(() => 'finished' as const),
      new Promise<'pending'>((resolve) => setTimeout(() => resolve('pending'), 8000)),
    ]);

    if (raceOutcome === 'pending') {
      res.status(202).json({
        pending: true,
        analysisId,
      });
      return;
    }

    if (record.status === 'ready' && record.result) {
      res.json(record.result);
      return;
    }

    res.status(record.httpStatus || 422).json({
      error: record.error || 'Could not analyze the provided URL.',
    });
  }

  // Video / Media URL Analyzer (POST + GET fallback)
  app.post('/api/video/analyze', processingLimiter, async (req: Request, res: Response) => {
    const rawUrl = decodeMediaTarget(req.body as Record<string, unknown> | undefined);
    await handleUrlAnalyzeRequest(rawUrl, res);
  });

  app.get('/api/video/inspect', processingLimiter, async (req: Request, res: Response) => {
    const rawUrl = decodeBase64UrlParam(req.query?.t);
    await handleUrlAnalyzeRequest(rawUrl, res);
  });

  // Poll pending URL analysis
  app.get('/api/video/analyze/:analysisId', (req: Request, res: Response) => {
    const record = analyses.get(String(req.params.analysisId || ''));
    if (!record) {
      res.status(404).json({ error: 'Analysis session expired or not found.' });
      return;
    }
    if (record.status === 'processing') {
      res.json({ status: 'processing', analysisId: record.analysisId });
      return;
    }
    if (record.status === 'ready' && record.result) {
      res.json({ status: 'ready', ...record.result });
      return;
    }
    res.status(record.httpStatus || 422).json({
      status: 'failed',
      error: record.error || 'Could not analyze the provided URL.',
    });
  });

  async function handlePrepareDownload(
    params: { analysisId: string; targetFormat: string; audioBitrate: string; videoResolution: string },
    res: Response
  ): Promise<void> {
    const record = storedFiles.get(params.analysisId);
    if (!record || !fs.existsSync(record.filePath)) {
      res.status(404).json({ error: 'Analyzed media session expired or not found. Please analyze the URL again.' });
      return;
    }

    if (params.targetFormat === 'original') {
      res.json({
        mode: 'direct',
        downloadUrl: `/api/files/${record.id}/download`,
        filename: record.filename,
        sizeBytes: record.sizeBytes,
        expiresAt: record.expiresAt,
      });
      return;
    }

    if (!ALL_TARGET_FORMATS.has(params.targetFormat)) {
      res.status(400).json({ error: 'Unsupported target format requested.' });
      return;
    }

    try {
      const probe = await probeMediaFile(record.filePath);
      const job = startFfmpegJob({
        inputPath: record.filePath,
        deleteInputOnFinish: false,
        inputFilename: record.filename,
        targetFormat: params.targetFormat,
        durationSeconds: probe.durationSeconds,
        hasVideo: Boolean(probe.videoStream),
        audioBitrate: params.audioBitrate || '192k',
        videoResolution: params.videoResolution || 'original',
      });
      res.json({
        mode: 'job',
        jobId: job.jobId,
      });
    } catch (err) {
      res.status(422).json({
        error: err instanceof Error ? err.message : 'Unable to prepare requested format.',
      });
    }
  }

  // Download or transcode an analyzed remote media file (POST + GET fallback)
  app.post('/api/video/prepare-download', processingLimiter, async (req: Request, res: Response) => {
    await handlePrepareDownload(
      {
        analysisId: typeof req.body?.analysisId === 'string' ? req.body.analysisId : '',
        targetFormat: typeof req.body?.targetFormat === 'string' ? req.body.targetFormat.toLowerCase() : 'original',
        audioBitrate: typeof req.body?.audioBitrate === 'string' ? req.body.audioBitrate : '192k',
        videoResolution: typeof req.body?.videoResolution === 'string' ? req.body.videoResolution : 'original',
      },
      res
    );
  });

  app.get('/api/video/prepare', processingLimiter, async (req: Request, res: Response) => {
    await handlePrepareDownload(
      {
        analysisId: typeof req.query?.a === 'string' ? req.query.a : '',
        targetFormat: typeof req.query?.f === 'string' ? req.query.f.toLowerCase() : 'original',
        audioBitrate: typeof req.query?.b === 'string' ? req.query.b : '192k',
        videoResolution: typeof req.query?.r === 'string' ? req.query.r : 'original',
      },
      res
    );
  });

  // Audio Tools: Process uploaded file OR analyzed URL
  app.post('/api/audio/process', processingLimiter, upload.single('file'), async (req: Request, res: Response) => {
    if (!ffmpegAvailable) {
      if (req.file?.path) await safeUnlink(req.file.path);
      res.status(503).json({ error: 'Audio conversion engine is not configured on this server.' });
      return;
    }

    const targetFormat = typeof req.body?.targetFormat === 'string' ? req.body.targetFormat.toLowerCase() : 'mp3';
    const audioBitrate = typeof req.body?.audioBitrate === 'string' ? req.body.audioBitrate : '192k';
    const remoteUrl = decodeMediaTarget(req.body as Record<string, unknown> | undefined);

    if (!TARGET_AUDIO_FORMATS.has(targetFormat)) {
      if (req.file?.path) await safeUnlink(req.file.path);
      res.status(400).json({ error: 'Supported audio output formats are MP3, WAV, AAC, and OGG.' });
      return;
    }

    let inputPath = '';
    let inputFilename = 'audio-input';

    try {
      if (req.file) {
        inputPath = confineToTemp(req.file.path, TEMP_ROOT);
        inputFilename = sanitizeFilename(req.file.originalname);
      } else if (remoteUrl) {
        const tempId = crypto.randomUUID();
        inputPath = confineToTemp(path.join(TEMP_ROOT, `${tempId}.remote`), TEMP_ROOT);
        const builtinSample = resolveBuiltinSamplePath(remoteUrl);
        if (builtinSample && fs.existsSync(builtinSample)) {
          await fsPromises.copyFile(builtinSample, inputPath);
          inputFilename = path.basename(builtinSample);
        } else {
          const fetched = await fetchSafeRemoteFile(remoteUrl, inputPath);
          inputFilename = fetched.filename;
        }
      } else {
        res.status(400).json({ error: 'Please upload an audio file or provide a valid direct media URL.' });
        return;
      }

      const probe = await probeMediaFile(inputPath);
      if (!probe.audioStream) {
        await safeUnlink(inputPath);
        res.status(422).json({ error: 'No audio track was found in the provided media.' });
        return;
      }

      const job = startFfmpegJob({
        inputPath,
        deleteInputOnFinish: true,
        inputFilename,
        targetFormat,
        durationSeconds: probe.durationSeconds,
        hasVideo: Boolean(probe.videoStream),
        audioBitrate,
      });

      res.json({
        jobId: job.jobId,
        sourceInfo: {
          filename: inputFilename,
          format: probe.formatName,
          durationSeconds: probe.durationSeconds,
          codec: probe.audioStream.codec,
          sampleRate: probe.audioStream.sampleRate,
          channels: probe.audioStream.channels,
          bitrate: probe.audioStream.bitrate,
        },
      });
    } catch (err) {
      await safeUnlink(inputPath);
      const message = err instanceof Error ? err.message : 'Unable to process the provided audio.';
      res.status(422).json({ error: message });
    }
  });

  // File Converter: Upload and convert Video or Audio
  app.post('/api/convert', processingLimiter, upload.single('file'), async (req: Request, res: Response) => {
    if (!ffmpegAvailable) {
      if (req.file?.path) await safeUnlink(req.file.path);
      res.status(503).json({ error: 'Conversion engine is not configured on this server.' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Please upload a valid media file to convert.' });
      return;
    }

    const inputPath = confineToTemp(req.file.path, TEMP_ROOT);
    const inputFilename = sanitizeFilename(req.file.originalname);
    const targetFormat = typeof req.body?.targetFormat === 'string' ? req.body.targetFormat.toLowerCase() : '';
    const audioBitrate = typeof req.body?.audioBitrate === 'string' ? req.body.audioBitrate : '192k';
    const videoResolution = typeof req.body?.videoResolution === 'string' ? req.body.videoResolution : 'original';

    if (!ALL_TARGET_FORMATS.has(targetFormat)) {
      await safeUnlink(inputPath);
      res.status(400).json({ error: 'Unsupported target conversion format.' });
      return;
    }

    try {
      const probe = await probeMediaFile(inputPath);

      if (TARGET_VIDEO_FORMATS.has(targetFormat) && !probe.videoStream) {
        await safeUnlink(inputPath);
        res.status(422).json({ error: 'Audio-only source files cannot be converted to a video format. Select MP3, WAV, AAC, or OGG.' });
        return;
      }

      if (TARGET_AUDIO_FORMATS.has(targetFormat) && !probe.audioStream) {
        await safeUnlink(inputPath);
        res.status(422).json({ error: 'This video file contains no audio track to extract.' });
        return;
      }

      const job = startFfmpegJob({
        inputPath,
        deleteInputOnFinish: true,
        inputFilename,
        targetFormat,
        durationSeconds: probe.durationSeconds,
        hasVideo: Boolean(probe.videoStream),
        audioBitrate,
        videoResolution,
      });

      res.json({
        jobId: job.jobId,
        sourceInfo: {
          filename: inputFilename,
          sizeBytes: req.file.size,
          format: probe.formatName,
          durationSeconds: probe.durationSeconds,
          videoStream: probe.videoStream,
          audioStream: probe.audioStream,
        },
      });
    } catch (err) {
      await safeUnlink(inputPath);
      res.status(422).json({
        error: err instanceof Error ? err.message : 'Uploaded file could not be verified as valid media.',
      });
    }
  });

  // Poll conversion job status
  app.get('/api/jobs/:jobId', (req: Request, res: Response) => {
    const job = jobs.get(String(req.params.jobId || ''));
    if (!job) {
      res.status(404).json({ error: 'Conversion job not found or expired.' });
      return;
    }

    res.json({
      jobId: job.jobId,
      status: job.status,
      progress: job.progress,
      inputFilename: job.inputFilename,
      outputFilename: job.outputFilename,
      targetFormat: job.targetFormat,
      outputSizeBytes: job.outputSizeBytes,
      durationSeconds: job.durationSeconds,
      downloadUrl: job.status === 'completed' && !job.deleted && job.outputFileId ? `/api/files/${job.outputFileId}/download` : undefined,
      expiresAt: job.expiresAt,
      error: job.error,
      deleted: job.deleted,
    });
  });

  // Serve thumbnail safely
  app.get('/api/files/:id/thumbnail', (req: Request, res: Response) => {
    const record = storedFiles.get(String(req.params.id || ''));
    if (!record || !record.thumbnailPath || !fs.existsSync(record.thumbnailPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.type('image/jpeg').sendFile(confineToTemp(record.thumbnailPath, TEMP_ROOT));
  });

  // Download processed or analyzed file safely
  app.get('/api/files/:id/download', (req: Request, res: Response) => {
    const record = storedFiles.get(String(req.params.id || ''));
    if (!record || !fs.existsSync(record.filePath)) {
      res.status(404).json({ error: 'This temporary file has expired or was deleted.' });
      return;
    }

    const safePath = confineToTemp(record.filePath, TEMP_ROOT);
    const safeDownloadName = sanitizeFilename(record.filename);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
    res.type(record.mimeType);
    res.sendFile(safePath);
  });

  // Manual file purge
  app.delete('/api/files/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const record = storedFiles.get(id);
    if (record) {
      await safeUnlink(record.filePath);
      if (record.thumbnailPath) await safeUnlink(record.thumbnailPath);
      storedFiles.delete(id);
    }
    for (const job of jobs.values()) {
      if (job.outputFileId === id || job.jobId === id) {
        if (job.outputFileId) {
          const outRec = storedFiles.get(job.outputFileId);
          if (outRec) {
            await safeUnlink(outRec.filePath);
            storedFiles.delete(job.outputFileId);
          }
        }
        job.deleted = true;
      }
    }
    res.json({ ok: true });
  });

  // Contact form handler
  app.post('/api/contact', contactLimiter, (req: Request, res: Response) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : 'General Inquiry';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

    if (name.length < 2 || name.length > 100) {
      res.status(400).json({ error: 'Please enter your name (2 to 100 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (message.length < 10 || message.length > 3000) {
      res.status(400).json({ error: 'Please provide a message between 10 and 3000 characters.' });
      return;
    }

    const referenceId = `LMT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    res.json({
      ok: true,
      referenceId,
      receivedAt: new Date().toISOString(),
      topic,
    });
  });

  // Global Multer / API error handler
  app.use('/api', (err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'Uploaded file exceeds the 100 MB maximum limit.' });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }
    res.status(400).json({ error: err.message || 'Invalid request.' });
  });

  // Health check endpoint for Render
  app.get('/healthz', (_req: Request, res: Response) => {
    res.json({ ok: true, ffmpegAvailable });
  });

  // Unknown API routes return JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (IS_PROD) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Leo Media Tools server listening on http://0.0.0.0:${PORT} (FFmpeg: ${ffmpegAvailable ? 'ready' : 'unavailable'})`);
  });
}

void startServer();
