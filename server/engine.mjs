import { spawn } from 'node:child_process';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { ensureYtdlp, getFfmpegPath } from './sidecars.mjs';
import {
  isWithinDirectory,
  renderTemplate,
  sanitizeFilename,
  sanitizeNamingTemplate,
  SETTINGS_ALLOWLISTS,
} from './store.mjs';

const SUBTITLE_MODES = new Set(['none', 'embed_ar', 'embed_en', 'srt_ar', 'srt_en']);

export class UrlValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UrlValidationError';
    this.statusCode = 400;
  }
}

function parseIpv6Groups(ip) {
  let addr = ip.toLowerCase();
  const lastColon = addr.lastIndexOf(':');
  if (lastColon !== -1 && addr.slice(lastColon + 1).includes('.')) {
    const v4Part = addr.slice(lastColon + 1);
    if (!net.isIPv4(v4Part)) return null;
    const octets = v4Part.split('.').map(Number);
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    addr = `${addr.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const halves = addr.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':').filter((x) => x !== '') : [];
  const right = halves[1] ? halves[1].split(':').filter((x) => x !== '') : [];
  const missing = halves.length === 2 ? 8 - (left.length + right.length) : 0;
  if (missing < 0 || (halves.length === 1 && left.length !== 8)) return null;

  const full = [...left, ...Array(missing).fill('0'), ...right];
  if (full.length !== 8) return null;
  return full.map((g) => parseInt(g, 16));
}

function isBlockedIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a >= 224) return true; // Multicast & reserved (includes 255.255.255.255)
  return false;
}

export function isBlockedIp(rawIp) {
  const ip = String(rawIp || '').split('%')[0].trim();
  const kind = net.isIP(ip);
  if (kind === 4) return isBlockedIpv4(ip);
  if (kind === 6) {
    const groups = parseIpv6Groups(ip);
    if (!groups) return true;
    const isZeroPrefix = groups.slice(0, 5).every((g) => g === 0);
    if (isZeroPrefix && groups[5] === 0 && groups[6] === 0 && (groups[7] === 0 || groups[7] === 1)) {
      return true; // :: and ::1
    }
    if (isZeroPrefix && (groups[5] === 0xffff || groups[5] === 0)) {
      const hi = groups[6];
      const lo = groups[7];
      const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isBlockedIpv4(v4);
    }
    if ((groups[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
    if ((groups[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((groups[0] & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local
    if ((groups[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    return false;
  }
  return false;
}

export function validatePublicUrlSync(rawUrl) {
  if (typeof rawUrl !== 'string') {
    throw new UrlValidationError('URL must be a string');
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048 || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    throw new UrlValidationError('Invalid URL');
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new UrlValidationError('Malformed URL');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new UrlValidationError('Only http and https URLs are allowed');
  }

  if (parsed.username || parsed.password) {
    throw new UrlValidationError('URL credentials are not allowed');
  }

  let host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (host.startsWith('[') && host.endsWith(']')) {
    host = host.slice(1, -1);
  }
  if (!host) {
    throw new UrlValidationError('URL host is required');
  }

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.includes('%')
  ) {
    throw new UrlValidationError('Local and internal hostnames are not allowed');
  }

  if (net.isIP(host) && isBlockedIp(host)) {
    throw new UrlValidationError('Private, loopback, and link-local IP addresses are not allowed');
  }

  return { href: parsed.href, host };
}

export async function validatePublicMediaUrl(rawUrl) {
  const { href, host } = validatePublicUrlSync(rawUrl);
  if (!net.isIP(host)) {
    try {
      const records = await dns.lookup(host, { all: true });
      for (const rec of records) {
        if (isBlockedIp(rec.address)) {
          throw new UrlValidationError('URL resolves to a restricted network address');
        }
      }
    } catch (err) {
      if (err instanceof UrlValidationError) throw err;
    }
  }
  return href;
}

function detectProvider(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host === 'spotify.com' || host.endsWith('.spotify.com')) return 'spotify';
    if (
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtu.be'
    ) {
      return 'youtube';
    }
  } catch {
    // Fallback
  }
  return 'generic';
}

function formatDuration(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  if (s === 0) return '--:--';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function formatSizeMb(mb) {
  if (!Number.isFinite(mb) || mb <= 0) return '--';
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

function extractAvailableQualities(val) {
  const buckets = new Set();
  if (Array.isArray(val?.formats)) {
    for (const fmt of val.formats) {
      const h = Number(fmt?.height || 0);
      if (h > 0 && fmt?.vcodec && fmt.vcodec !== 'none') {
        if (h >= 2160) buckets.add('2160p');
        else if (h >= 1440) buckets.add('1440p');
        else if (h >= 1080) buckets.add('1080p');
        else if (h >= 720) buckets.add('720p');
        else if (h >= 480) buckets.add('480p');
        else if (h >= 360) buckets.add('360p');
      }
    }
  }
  const ordered = ['2160p', '1440p', '1080p', '720p', '480p', '360p'].filter((q) =>
    buckets.has(q),
  );
  return ordered.length > 0 ? ordered : ['1080p', '720p', '480p', '360p'];
}

function runCommandCapture(bin, args, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { windowsHide: true });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('yt-dlp timed out while resolving URL'));
    }, timeoutMs);

    child.stdout.on('data', (d) => {
      stdout += d.toString('utf8');
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(stderr.trim() || `yt-dlp exited with code ${code}`));
    });
  });
}

function scoreCandidate(trackTitle, artist, targetSec, candTitle, candChannel, candSec) {
  let score = 55;
  const lt = candTitle.toLowerCase();
  const lc = candChannel.toLowerCase();
  if (lt.includes(trackTitle.toLowerCase())) score += 18;
  if (lt.includes(artist.toLowerCase()) || lc.includes(artist.toLowerCase())) score += 12;
  if (lc.endsWith('- topic') || lt.includes('official audio')) score += 12;
  if (lt.includes('live') || lt.includes('remix') || lt.includes('cover')) score -= 22;
  if (targetSec > 0 && candSec > 0) {
    const diff = Math.abs(targetSec - candSec);
    if (diff <= 3) score += 8;
    else if (diff > 15) score -= 25;
  }
  return Math.max(10, Math.min(99, score));
}

async function resolveSpotify(url, ytdlpBin) {
  const parsedSpotify = new URL(url);
  const isOpenSpotify = parsedSpotify.hostname.toLowerCase() === 'open.spotify.com';
  const embedPath = parsedSpotify.pathname.startsWith('/embed/')
    ? parsedSpotify.pathname
    : `/embed${parsedSpotify.pathname.startsWith('/') ? '' : '/'}${parsedSpotify.pathname}`;
  const embedUrl = isOpenSpotify ? `https://open.spotify.com${embedPath}` : null;
  let playlistTitle = 'Spotify Import';
  let rawTracks = [];

  if (embedUrl) {
    try {
      const resp = await fetch(embedUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(15000),
      });
      if (resp.ok) {
        const html = await resp.text();
        const match = html.match(
          /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/,
        );
        if (match) {
          const data = JSON.parse(match[1]);
          const entity = data?.props?.pageProps?.state?.data?.entity;
          playlistTitle = entity?.name || entity?.title || playlistTitle;
          if (Array.isArray(entity?.trackList)) {
            rawTracks = entity.trackList.map((tr) => ({
              title: tr.title || 'Unknown Track',
              artist: tr.subtitle || 'Unknown Artist',
              durationSec: Math.round((tr.duration || 180000) / 1000),
            }));
          } else if (entity?.type === 'track') {
            rawTracks = [
              {
                title: entity.name || playlistTitle,
                artist: entity.artists?.[0]?.name || 'Artist',
                durationSec: Math.round((entity.duration || 180000) / 1000),
              },
            ];
          }
        }
      }
    } catch {
      // Fall back to oEmbed below
    }
  }

  if (rawTracks.length === 0) {
    try {
      const oe = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`, {
        signal: AbortSignal.timeout(15000),
      });
      if (oe.ok) {
        const json = await oe.json();
        playlistTitle = json.title || playlistTitle;
      }
    } catch {
      // Ignore
    }
    rawTracks = [{ title: playlistTitle, artist: 'Spotify Artist', durationSec: 210 }];
  }

  const tracks = [];
  let confirmed = 0;
  let needsReview = 0;

  for (let i = 0; i < Math.min(rawTracks.length, 30); i++) {
    const tr = rawTracks[i];
    const query = `ytsearch3:${tr.artist} ${tr.title} official audio`;
    let candidates = [];
    try {
      const { stdout } = await runCommandCapture(
        ytdlpBin,
        ['--dump-json', '--flat-playlist', '--no-warnings', '--', query],
        25000,
      );
      for (const line of stdout.split(/\r?\n/)) {
        if (!line.trim()) continue;
        try {
          const v = JSON.parse(line);
          const cTitle = v.title || tr.title;
          const cChan = v.uploader || v.channel || 'YouTube Music';
          const cDur = Number(v.duration || tr.durationSec);
          const id = v.id || '';
          const ytUrl = id ? `https://www.youtube.com/watch?v=${id}` : v.url || '';
          const conf = scoreCandidate(
            tr.title,
            tr.artist,
            tr.durationSec,
            cTitle,
            cChan,
            cDur,
          );
          const sourceTag = cChan.toLowerCase().endsWith('- topic')
            ? 'Topic'
            : cTitle.toLowerCase().includes('official audio')
              ? 'Official Audio'
              : cTitle.toLowerCase().includes('live')
                ? 'Live'
                : cTitle.toLowerCase().includes('remix')
                  ? 'Remix'
                  : 'User Upload';
          candidates.push({
            id: `cand-${i}-${id || candidates.length}`,
            title: cTitle,
            channel: cChan,
            durationLabel: formatDuration(cDur),
            durationDiffSec: cDur - tr.durationSec,
            confidence: conf,
            sourceTag,
            youtubeUrl: ytUrl,
          });
        } catch {
          // Skip malformed line
        }
      }
    } catch {
      // Fallback candidate
    }

    candidates.sort((a, b) => b.confidence - a.confidence);
    const selected = candidates.shift() || {
      id: `cand-fb-${i}`,
      title: `${tr.artist} - ${tr.title}`,
      channel: 'YouTube Search',
      durationLabel: formatDuration(tr.durationSec),
      durationDiffSec: 0,
      confidence: 70,
      sourceTag: 'Official Audio',
      youtubeUrl: `ytsearch1:${tr.artist} ${tr.title} audio`,
    };

    if (selected.confidence >= 80) confirmed++;
    else needsReview++;

    tracks.push({
      id: `sp-${i + 1}`,
      title: tr.title,
      artist: tr.artist,
      album: playlistTitle,
      year: 2026,
      spotifyDurationLabel: formatDuration(tr.durationSec),
      selectedCandidate: selected,
      alternatives: candidates,
      included: true,
    });
  }

  return {
    kind: 'spotify',
    spotify: {
      id: `sp-col-${Date.now()}`,
      playlistTitle,
      totalTracks: tracks.length,
      confirmedCount: confirmed,
      needsReviewCount: needsReview,
      url,
      tracks,
    },
  };
}

export async function resolveMediaUrl(rawUrl, settings) {
  const url = await validatePublicMediaUrl(rawUrl);
  const provider = detectProvider(url);
  const ytdlpBin = await ensureYtdlp(false);

  if (provider === 'spotify') {
    return resolveSpotify(url, ytdlpBin);
  }

  const args = ['--dump-single-json', '--flat-playlist', '--no-warnings'];
  if (
    settings.cookiesBrowser &&
    settings.cookiesBrowser !== 'none' &&
    SETTINGS_ALLOWLISTS.cookiesBrowser.has(settings.cookiesBrowser)
  ) {
    args.push('--cookies-from-browser', settings.cookiesBrowser);
  }
  args.push('--', url);

  const { stdout } = await runCommandCapture(ytdlpBin, args, 90000);
  const val = JSON.parse(stdout);
  const title = val.title || 'Media Download';
  const channel = val.uploader || val.channel || (provider === 'youtube' ? 'YouTube' : 'Media');
  const isPlaylist = Array.isArray(val.entries);

  let items = [];
  let totalDur = 0;

  if (isPlaylist) {
    items = val.entries.map((entry, idx) => {
      const eTitle = entry?.title || '[Unavailable video]';
      const unavailable =
        !entry ||
        eTitle.includes('[Private video]') ||
        eTitle.includes('[Deleted video]') ||
        eTitle === '[Unavailable video]';
      const dur = Number(entry?.duration || 0);
      totalDur += dur;
      const eId = entry?.id || `item-${idx}`;
      const eUrl = entry?.url
        ? entry.url.startsWith('http')
          ? entry.url
          : `https://www.youtube.com/watch?v=${entry.url}`
        : `https://www.youtube.com/watch?v=${eId}`;
      const thumb =
        entry?.thumbnail ||
        (Array.isArray(entry?.thumbnails) && entry.thumbnails.length > 0
          ? entry.thumbnails[entry.thumbnails.length - 1].url
          : undefined);

      return {
        id: eId,
        index: idx + 1,
        title: eTitle,
        artist: entry?.uploader || entry?.channel || channel,
        durationSec: dur,
        durationLabel: formatDuration(dur),
        availableQualities: extractAvailableQualities(entry),
        estimatedSizeMb: Math.max(8, (dur / 60) * 11.5),
        available: !unavailable,
        unavailableReason: unavailable ? 'محذوف أو خاص أو غير متاح' : undefined,
        url: eUrl,
        mediaKind: 'video',
        hasCaptions: true,
        thumbnailUrl: thumb,
      };
    });
  } else {
    const dur = Number(val.duration || 0);
    totalDur = dur;
    const approxBytes = Number(val.filesize_approx || val.filesize || 0);
    const estMb = approxBytes > 0 ? approxBytes / (1024 * 1024) : Math.max(8, (dur / 60) * 12);
    const hasSubs =
      (val.subtitles && Object.keys(val.subtitles).length > 0) ||
      (val.automatic_captions && Object.keys(val.automatic_captions).length > 0);
    items = [
      {
        id: val.id || `item-${Date.now()}`,
        index: 1,
        title,
        artist: channel,
        durationSec: dur,
        durationLabel: formatDuration(dur),
        availableQualities: extractAvailableQualities(val),
        estimatedSizeMb: estMb,
        available: true,
        url,
        mediaKind: 'video',
        hasCaptions: Boolean(hasSubs),
        thumbnailUrl: val.thumbnail,
      },
    ];
  }

  return {
    kind: 'collection',
    collection: {
      id: val.id || `col-${Date.now()}`,
      provider,
      isPlaylist,
      title,
      channelOrAuthor: channel,
      totalCount: items.length,
      totalDurationLabel: formatDuration(totalDur) || `${items.length}`,
      url,
      items,
    },
  };
}

function buildDownloadArgs(sourceUrl, options, selectedQuality, outputTemplate, ffmpegBin) {
  const args = [
    '--newline',
    '--progress',
    '--continue',
    '--no-mtime',
    '--add-metadata',
    '--ffmpeg-location',
    path.dirname(ffmpegBin),
  ];

  const cookiesBrowser = SETTINGS_ALLOWLISTS.cookiesBrowser.has(options.cookiesBrowser)
    ? options.cookiesBrowser
    : 'none';
  if (cookiesBrowser !== 'none') {
    args.push('--cookies-from-browser', cookiesBrowser);
  }

  if (options.mode === 'audio') {
    const map = {
      mp3_320: ['mp3', '320K'],
      mp3_256: ['mp3', '256K'],
      mp3_192: ['mp3', '192K'],
      mp3_128: ['mp3', '128K'],
      m4a: ['m4a', '0'],
      opus: ['opus', '0'],
      flac: ['flac', '0'],
    };
    const [codec, qArg] = map[options.audioFormat] || ['mp3', '320K'];
    args.push(
      '-f',
      'bestaudio/best',
      '-x',
      '--audio-format',
      codec,
      '--audio-quality',
      qArg,
      '--embed-thumbnail',
    );
  } else {
    const q = selectedQuality || options.quality || '1080p';
    const height = parseInt(String(q).replace(/p$/i, ''), 10);
    const fmtSelector = Number.isFinite(height)
      ? `bv*[height<=${height}]+ba/b[height<=${height}]/best`
      : 'bv*+ba/b';
    const videoContainer = SETTINGS_ALLOWLISTS.videoContainer.has(options.videoContainer)
      ? options.videoContainer
      : 'mp4';
    args.push(
      '-f',
      fmtSelector,
      '--merge-output-format',
      videoContainer,
    );

    const subMode = SUBTITLE_MODES.has(options.subtitleMode) ? options.subtitleMode : 'none';
    if (subMode === 'embed_ar') {
      args.push('--write-subs', '--sub-langs', 'ar', '--embed-subs');
    } else if (subMode === 'embed_en') {
      args.push('--write-subs', '--sub-langs', 'en', '--embed-subs');
    } else if (subMode === 'srt_ar') {
      args.push('--write-subs', '--sub-langs', 'ar', '--convert-subs', 'srt');
    } else if (subMode === 'srt_en') {
      args.push('--write-subs', '--sub-langs', 'en', '--convert-subs', 'srt');
    }
  }

  args.push('-o', outputTemplate, '--', sourceUrl);
  return args;
}

function parseProgressLine(line) {
  const m = line.match(
    /(\d+(?:\.\d+)?)%.*?at\s+([\d.]+)\s*(KiB|MiB|GiB|KB|MB)\/s\s+ETA\s+(\S+)/i,
  );
  if (!m) return null;
  const pct = parseFloat(m[1]);
  const rawSpeed = parseFloat(m[2]) || 0;
  const unit = m[3].toUpperCase();
  const speedMbps =
    unit === 'KIB' || unit === 'KB'
      ? rawSpeed / 1024
      : unit === 'GIB'
        ? rawSpeed * 1024
        : rawSpeed;
  return { pct, speedMbps, eta: m[4] };
}

export class QueueEngine {
  constructor(store, broadcastFn) {
    this.store = store;
    this.broadcast = broadcastFn;
    this.specs = new Map();
    this.activeChildren = new Map();
    this.abortedIds = new Set();
    this.runningCount = 0;
  }

  emitQueue() {
    this.store.setQueue(this.store.getQueue());
    this.broadcast('queue:updated', this.store.getQueue());
  }

  enqueueCollection(collection, items, options) {
    const settings = this.store.getSettings();
    const baseDir = path.resolve(settings.downloadFolder);
    const safeAudioFormat = SETTINGS_ALLOWLISTS.audioFormat.has(options.audioFormat)
      ? options.audioFormat
      : settings.audioFormat;
    const safeVideoContainer = SETTINGS_ALLOWLISTS.videoContainer.has(options.videoContainer)
      ? options.videoContainer
      : settings.videoContainer;
    const safeCookiesBrowser = SETTINGS_ALLOWLISTS.cookiesBrowser.has(options.cookiesBrowser)
      ? options.cookiesBrowser
      : settings.cookiesBrowser;
    const safeNamingTemplate = sanitizeNamingTemplate(
      options.namingTemplate || settings.namingTemplate,
    );
    const ext =
      options.mode === 'audio'
        ? safeAudioFormat.split('_')[0]
        : safeVideoContainer;

    const playlistDir = collection.isPlaylist
      ? path.join(baseDir, sanitizeFilename(collection.title, 80))
      : baseDir;

    const added = items.map((item) => {
      const validatedSource = validatePublicUrlSync(item?.url).href;
      const q = item.selectedQuality || options.quality || '1080p';
      const fileName = renderTemplate(
        safeNamingTemplate,
        {
          artist: item.artist || collection.channelOrAuthor,
          title: item.title,
          index: item.index,
          channel: collection.channelOrAuthor,
        },
        ext,
      );
      const finalName = collection.isPlaylist
        ? `${String(item.index).padStart(2, '0')} - ${fileName}`
        : fileName;
      const fullPath = path.join(playlistDir, finalName);
      if (!isWithinDirectory(baseDir, fullPath)) {
        throw new UrlValidationError('Resolved output path escapes download folder');
      }
      const outTemplate = fullPath.replace(/\.[^.]+$/, '.%(ext)s');
      const id = `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      const formatLabel =
        options.mode === 'audio'
          ? safeAudioFormat.replace('_', ' ').toUpperCase()
          : `${q === 'best' ? '1080p' : q} · ${ext.toUpperCase()}`;

      const qi = {
        id,
        title: item.title,
        subtitle: `${formatLabel} · ${collection.channelOrAuthor}`,
        provider: collection.provider,
        mediaKind: options.mode === 'audio' ? 'audio' : 'video',
        formatLabel,
        status: 'queued',
        progress: 0,
        speedMbps: 0,
        etaLabel: '--:--',
        sizeLabel: formatSizeMb(
          options.mode === 'audio' ? item.estimatedSizeMb * 0.08 : item.estimatedSizeMb,
        ),
        retryCount: 0,
        maxRetries: 3,
        outputPath: fullPath,
        sourceUrl: validatedSource,
        thumbnailUrl: item.thumbnailUrl,
        playlistName: collection.isPlaylist ? collection.title : undefined,
        targetDir: playlistDir,
      };

      this.specs.set(id, {
        options: {
          ...options,
          audioFormat: safeAudioFormat,
          videoContainer: safeVideoContainer,
          cookiesBrowser: safeCookiesBrowser,
          namingTemplate: safeNamingTemplate,
        },
        selectedQuality: item.selectedQuality,
        targetDir: playlistDir,
        outputTemplate: outTemplate,
        expectedPath: fullPath,
      });

      return qi;
    });

    this.store.setQueue([...added, ...this.store.getQueue()]);
    this.emitQueue();
    this.pump();
    return added;
  }

  enqueueSpotify(spotify, tracks, audioFormatLabel) {
    const settings = this.store.getSettings();
    const baseDir = path.resolve(settings.downloadFolder);
    const ext = (settings.audioFormat || 'mp3_320').split('_')[0];
    const playlistDir = path.join(baseDir, sanitizeFilename(spotify.playlistTitle, 80));

    const added = tracks
      .filter((t) => t.included)
      .map((track, idx) => {
        const rawCandidateUrl = track?.selectedCandidate?.youtubeUrl;
        const isYtSearch =
          typeof rawCandidateUrl === 'string' &&
          /^ytsearch\d+:[^\u0000-\u001f]{1,200}$/.test(rawCandidateUrl.trim());
        const validatedSource = isYtSearch
          ? rawCandidateUrl.trim()
          : validatePublicUrlSync(rawCandidateUrl).href;
        const fileName = renderTemplate(
          settings.namingTemplate,
          { artist: track.artist, title: track.title, index: idx + 1, channel: track.artist },
          ext,
        );
        const finalName = `${String(idx + 1).padStart(2, '0')} - ${fileName}`;
        const fullPath = path.join(playlistDir, finalName);
        if (!isWithinDirectory(baseDir, fullPath)) {
          throw new UrlValidationError('Resolved output path escapes download folder');
        }
        const outTemplate = fullPath.replace(/\.[^.]+$/, '.%(ext)s');
        const id = `q-sp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

        const qi = {
          id,
          title: `${track.title} - ${track.artist}`,
          subtitle: `${audioFormatLabel} · Spotify → YouTube Music`,
          provider: 'spotify',
          mediaKind: 'audio',
          formatLabel: audioFormatLabel,
          status: 'queued',
          progress: 0,
          speedMbps: 0,
          etaLabel: '--:--',
          sizeLabel: '9.2 MB',
          retryCount: 0,
          maxRetries: 3,
          outputPath: fullPath,
          sourceUrl: validatedSource,
          playlistName: spotify.playlistTitle,
          targetDir: playlistDir,
        };

        this.specs.set(id, {
          options: {
            preset: settings.defaultPreset,
            mode: 'audio',
            quality: 'best',
            videoContainer: settings.videoContainer,
            audioFormat: settings.audioFormat,
            subtitleMode: 'none',
            includeTranscript: false,
            namingTemplate: settings.namingTemplate,
            cookiesBrowser: settings.cookiesBrowser,
          },
          targetDir: playlistDir,
          outputTemplate: outTemplate,
          expectedPath: fullPath,
        });

        return qi;
      });

    this.store.setQueue([...added, ...this.store.getQueue()]);
    this.emitQueue();
    this.pump();
    return added;
  }

  applyAction(action, id) {
    const queue = this.store.getQueue();
    if (action === 'pause' && id) {
      this.abortItem(id, 'paused');
    } else if (action === 'cancel' && id) {
      this.abortItem(id, 'cancelled');
    } else if (action === 'resume' && id) {
      const item = queue.find((q) => q.id === id);
      if (item) {
        item.status = 'queued';
        item.speedMbps = 0;
      }
    } else if (action === 'retry' && id) {
      const item = queue.find((q) => q.id === id);
      if (item) {
        item.status = 'queued';
        item.progress = 0;
        item.retryCount = 0;
        item.errorMessage = undefined;
        item.requiresCookies = undefined;
        item.subtitle = item.formatLabel;
      }
    } else if (action === 'pause_all') {
      for (const item of queue) {
        if (item.status === 'downloading' || item.status === 'queued') {
          this.abortItem(item.id, 'paused');
        }
      }
    } else if (action === 'resume_all') {
      for (const item of queue) {
        if (item.status === 'paused') item.status = 'queued';
      }
    } else if (action === 'clear_completed') {
      this.store.setQueue(queue.filter((q) => q.status !== 'completed'));
    }

    this.emitQueue();
    this.pump();
    return this.store.getQueue();
  }

  abortItem(id, nextStatus) {
    const item = this.store.getQueue().find((q) => q.id === id);
    if (item) {
      item.status = nextStatus;
      item.speedMbps = 0;
    }
    const child = this.activeChildren.get(id);
    if (child) {
      this.abortedIds.add(id);
      child.kill();
      this.activeChildren.delete(id);
    }
  }

  pump() {
    const maxParallel = Math.max(1, Number(this.store.getSettings().maxParallelDownloads) || 3);
    const queue = this.store.getQueue();
    for (const item of queue) {
      if (this.runningCount >= maxParallel) break;
      if (item.status === 'queued') {
        this.startWorker(item);
      }
    }
  }

  async startWorker(item) {
    this.runningCount += 1;
    item.status = 'downloading';
    item.errorMessage = undefined;
    this.emitQueue();

    const spec = this.specs.get(item.id) || {
      options: {
        mode: item.mediaKind === 'audio' ? 'audio' : 'video',
        quality: '1080p',
        videoContainer: this.store.getSettings().videoContainer,
        audioFormat: this.store.getSettings().audioFormat,
        subtitleMode: 'none',
        cookiesBrowser: this.store.getSettings().cookiesBrowser,
      },
      targetDir: item.targetDir || this.store.getSettings().downloadFolder,
      outputTemplate: (item.outputPath || path.join(this.store.getSettings().downloadFolder, item.title)).replace(/\.[^.]+$/, '.%(ext)s'),
      expectedPath: item.outputPath,
    };

    try {
      fs.mkdirSync(spec.targetDir, { recursive: true });
      const ytdlpBin = await ensureYtdlp(false);
      const ffmpegBin = getFfmpegPath();

      for (let attempt = 0; attempt < item.maxRetries; attempt++) {
        if (item.status !== 'downloading') break;
        if (attempt > 0) {
          await new Promise((r) => setTimeout(r, 1500 * 2 ** attempt));
          if (item.status !== 'downloading') break;
        }

        const ok = await this.executeSingleAttempt(item, spec, ytdlpBin, ffmpegBin);
        if (ok) {
          item.status = 'completed';
          item.progress = 100;
          item.speedMbps = 0;
          item.etaLabel = '00:00';
          const resolvedFile = this.findActualOutputFile(spec);
          if (resolvedFile) {
            item.outputPath = resolvedFile;
            const stat = fs.statSync(resolvedFile);
            item.sizeLabel = formatSizeMb(stat.size / (1024 * 1024));
          }
          item.subtitle = `${item.formatLabel} · ${item.sizeLabel}`;

          const entry = {
            id: `lib-${item.id}`,
            title: item.title,
            subtitle: `${item.formatLabel} · ${item.sizeLabel}`,
            provider: item.provider,
            mediaKind: item.mediaKind,
            formatLabel: item.formatLabel,
            sizeLabel: item.sizeLabel,
            completedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
            filePath: item.outputPath || spec.expectedPath,
            folderPath: spec.targetDir,
            sourceUrl: item.sourceUrl,
            playlistName: item.playlistName,
            thumbnailUrl: item.thumbnailUrl,
          };
          const lib = this.store.addLibraryEntry(entry);
          this.broadcast('library:updated', lib);
          this.emitQueue();
          return;
        }

        if (this.abortedIds.has(item.id)) {
          this.abortedIds.delete(item.id);
          this.emitQueue();
          return;
        }

        item.retryCount = attempt + 1;
        this.emitQueue();
      }

      if (item.status === 'downloading') {
        item.status = 'failed';
        item.speedMbps = 0;
        if (!item.errorMessage) item.errorMessage = 'فشل التنزيل بعد 3 محاولات';
        this.emitQueue();
      }
    } catch (err) {
      item.status = 'failed';
      item.speedMbps = 0;
      item.errorMessage = err instanceof Error ? err.message : String(err);
      this.emitQueue();
    } finally {
      this.runningCount = Math.max(0, this.runningCount - 1);
      this.pump();
    }
  }

  findActualOutputFile(spec) {
    if (spec.expectedPath && fs.existsSync(spec.expectedPath)) {
      return spec.expectedPath;
    }
    const baseName = path.basename(spec.expectedPath || '', path.extname(spec.expectedPath || ''));
    if (baseName && fs.existsSync(spec.targetDir)) {
      const files = fs.readdirSync(spec.targetDir);
      const match = files.find((f) => f.startsWith(baseName) && !f.endsWith('.part'));
      if (match) return path.join(spec.targetDir, match);
    }
    return spec.expectedPath;
  }

  executeSingleAttempt(item, spec, ytdlpBin, ffmpegBin) {
    return new Promise((resolve) => {
      const args = buildDownloadArgs(
        item.sourceUrl,
        spec.options,
        spec.selectedQuality,
        spec.outputTemplate,
        ffmpegBin,
      );

      const child = spawn(ytdlpBin, args, { windowsHide: true });
      this.activeChildren.set(item.id, child);
      let stderrBuf = '';
      let lastEmit = 0;

      const handleLine = (line) => {
        const parsed = parseProgressLine(line);
        if (parsed) {
          item.progress = parsed.pct;
          item.speedMbps = parsed.speedMbps;
          item.etaLabel = parsed.eta;
          const now = Date.now();
          if (now - lastEmit > 350 || parsed.pct >= 99) {
            lastEmit = now;
            this.emitQueue();
          }
        } else if (line.includes('[Merger]') || line.includes('[ExtractAudio]')) {
          item.progress = Math.max(item.progress, 99);
          item.etaLabel = 'Merging';
          this.emitQueue();
        }
      };

      let outCarry = '';
      child.stdout.on('data', (chunk) => {
        outCarry += chunk.toString('utf8');
        const lines = outCarry.split(/\r?\n/);
        outCarry = lines.pop() || '';
        for (const l of lines) handleLine(l);
      });

      child.stderr.on('data', (chunk) => {
        stderrBuf += chunk.toString('utf8');
      });

      child.on('close', (code) => {
        this.activeChildren.delete(item.id);
        if (code === 0) {
          resolve(true);
        } else {
          const lower = stderrBuf.toLowerCase();
          if (
            lower.includes('sign in') ||
            lower.includes('cookies') ||
            lower.includes('private video') ||
            lower.includes('members-only')
          ) {
            item.requiresCookies = true;
          }
          const lastErr = stderrBuf
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)
            .pop();
          if (lastErr) item.errorMessage = lastErr;
          resolve(false);
        }
      });

      child.on('error', (err) => {
        this.activeChildren.delete(item.id);
        item.errorMessage = err.message;
        resolve(false);
      });
    });
  }
}

function parseVttToSegments(vtt) {
  const lines = vtt.split(/\r?\n/);
  const segments = [];
  let curStart = 0;
  let curEnd = 0;
  let curLines = [];
  let inCue = false;

  const parseTs = (ts) => {
    const parts = ts.trim().split(':');
    if (parts.length === 3) {
      return Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Math.floor(parseFloat(parts[2].replace(',', '.')));
    }
    if (parts.length === 2) {
      return Number(parts[0]) * 60 + Math.floor(parseFloat(parts[1].replace(',', '.')));
    }
    return 0;
  };

  for (const raw of lines) {
    const line = raw.trim();
    const m = line.match(/([\d:.,]+)\s+-->\s+([\d:.,]+)/);
    if (m) {
      if (inCue && curLines.length > 0) {
        segments.push({ startSec: curStart, endSec: Math.max(curEnd, curStart + 1), text: curLines.join(' ') });
      }
      curStart = parseTs(m[1]);
      curEnd = parseTs(m[2]);
      curLines = [];
      inCue = true;
    } else if (inCue) {
      if (!line) {
        if (curLines.length > 0) {
          segments.push({ startSec: curStart, endSec: Math.max(curEnd, curStart + 1), text: curLines.join(' ') });
        }
        curLines = [];
        inCue = false;
      } else {
        const clean = line.replace(/<[^>]+>/g, '').trim();
        if (clean && curLines[curLines.length - 1] !== clean) {
          curLines.push(clean);
        }
      }
    }
  }

  // Deduplicate rolling captions
  const deduped = [];
  for (const seg of segments) {
    const last = deduped[deduped.length - 1];
    if (last && (last.text === seg.text || last.text.endsWith(seg.text))) continue;
    if (last && seg.text.startsWith(last.text)) {
      last.text = seg.text;
      last.endSec = seg.endSec;
      continue;
    }
    deduped.push(seg);
  }
  return deduped;
}

export async function fetchTranscriptFromSubtitles(rawUrl, title, settings) {
  const url = await validatePublicMediaUrl(rawUrl);
  const ytdlpBin = await ensureYtdlp(false);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ourtube-sub-'));
  const outTmpl = path.join(tmpDir, 'sub.%(ext)s');

  const tryReadVtt = () => {
    const vttFile = fs.readdirSync(tmpDir).find((f) => f.endsWith('.vtt'));
    return vttFile ? fs.readFileSync(path.join(tmpDir, vttFile), 'utf8') : null;
  };

  try {
    try {
      await runCommandCapture(ytdlpBin, [
        '--skip-download',
        '--write-subs',
        '--sub-langs',
        'ar,en',
        '--sub-format',
        'vtt',
        '-o',
        outTmpl,
        '--',
        url,
      ]);
    } catch {
      // Ignore if manual subs missing
    }

    let vtt = tryReadVtt();
    let source = 'manual_subtitles';
    let modelLabel = 'Manual Subtitles';

    if (!vtt && !(settings.skipArabicAutoCaptions && settings.whisperLanguage === 'ar')) {
      try {
        await runCommandCapture(ytdlpBin, [
          '--skip-download',
          '--write-auto-subs',
          '--sub-langs',
          'ar,en',
          '--sub-format',
          'vtt',
          '-o',
          outTmpl,
          '--',
          url,
        ]);
      } catch {
        // Ignore
      }
      vtt = tryReadVtt();
      source = 'auto_cleaned';
      modelLabel = 'YouTube Auto-Captions (Cleaned)';
    }

    if (!vtt) {
      throw new Error('لم يتم العثور على ترجمة لهذا الفيديو');
    }

    const segments = parseVttToSegments(vtt);
    if (segments.length === 0) {
      throw new Error('ملف الترجمة فارغ');
    }

    return {
      id: `tr-${Date.now()}`,
      title: title || 'Transcript',
      channel: 'YouTube',
      url,
      durationLabel: formatDuration(segments[segments.length - 1]?.endSec || 0),
      languageLabel: 'Auto / AR-EN',
      source,
      modelLabel,
      segments,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
