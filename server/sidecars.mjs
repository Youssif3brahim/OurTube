import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import ffmpegStatic from 'ffmpeg-static';
import { getAppDataDir } from './store.mjs';

const execFileAsync = promisify(execFile);

export function getBinDir() {
  return path.join(getAppDataDir(), 'bin');
}

export function getYtdlpPath() {
  const name = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
  return path.join(getBinDir(), name);
}

export function getFfmpegPath() {
  if (ffmpegStatic && fs.existsSync(ffmpegStatic)) {
    return ffmpegStatic;
  }
  const local = path.join(
    getBinDir(),
    process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg',
  );
  if (fs.existsSync(local)) return local;
  return process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
}

export async function ensureYtdlp(force = false) {
  const target = getYtdlpPath();
  if (!force && fs.existsSync(target)) {
    return target;
  }

  fs.mkdirSync(path.dirname(target), { recursive: true });
  const url =
    process.platform === 'win32'
      ? 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe'
      : process.platform === 'darwin'
        ? 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos'
        : 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp';

  const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) {
    throw new Error(`Failed to download yt-dlp (${res.status})`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(target, buf);
  if (process.platform !== 'win32') {
    fs.chmodSync(target, 0o755);
  }
  return target;
}

export async function getYtdlpVersion() {
  const bin = await ensureYtdlp(false);
  const { stdout } = await execFileAsync(bin, ['--version'], {
    windowsHide: true,
    timeout: 15000,
  });
  return stdout.trim();
}

export async function updateYtdlp() {
  const bin = await ensureYtdlp(false);
  await new Promise((resolve) => {
    const child = spawn(bin, ['-U'], { windowsHide: true });
    const timer = setTimeout(() => {
      child.kill();
      resolve();
    }, 60000);
    child.on('close', () => {
      clearTimeout(timer);
      resolve();
    });
    child.on('error', () => {
      clearTimeout(timer);
      resolve();
    });
  });
  return getYtdlpVersion();
}

export async function redownloadYtdlp() {
  await ensureYtdlp(true);
  return getYtdlpVersion();
}

export async function inspectSidecars() {
  let ytdlpReady = false;
  let ytdlpVersion = 'not installed';
  try {
    ytdlpVersion = await getYtdlpVersion();
    ytdlpReady = true;
  } catch {
    ytdlpReady = false;
  }

  let ffmpegReady = false;
  let ffmpegVersion = 'not found';
  try {
    const ff = getFfmpegPath();
    const { stdout } = await execFileAsync(ff, ['-version'], {
      windowsHide: true,
      timeout: 10000,
    });
    const first = stdout.split(/\r?\n/)[0] || '';
    ffmpegReady = Boolean(first);
    ffmpegVersion = first.replace(/^ffmpeg version\s+/i, '').split(' ')[0] || 'ready';
  } catch {
    ffmpegReady = false;
  }

  return {
    ytdlpReady,
    ytdlpVersion,
    ffmpegReady,
    ffmpegVersion,
    whisperModelReady: false,
  };
}
