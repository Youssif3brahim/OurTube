import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function getAppDataDir() {
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    return path.join(process.env.LOCALAPPDATA, 'OurTube');
  }
  return path.join(os.homedir(), '.local', 'share', 'OurTube');
}

export function getDefaultDownloadDir() {
  return path.join(os.homedir(), 'Downloads', 'OurTube');
}

export const SETTINGS_ALLOWLISTS = {
  language: new Set(['ar', 'en']),
  theme: new Set(['dark', 'light', 'system']),
  defaultPreset: new Set(['best', 'mobile_720', 'mp3_320', 'flac', 'transcript_only']),
  videoContainer: new Set(['mp4', 'mkv', 'webm']),
  audioFormat: new Set(['mp3_320', 'mp3_256', 'mp3_192', 'mp3_128', 'm4a', 'opus', 'flac']),
  cookiesBrowser: new Set(['none', 'chrome', 'edge', 'firefox', 'brave']),
  whisperModel: new Set(['large-v3-turbo', 'small']),
  whisperLanguage: new Set(['auto', 'ar', 'en', 'mixed']),
};

export const DEFAULT_WEB_SETTINGS = {
  language: 'ar',
  theme: 'dark',
  defaultPreset: 'best',
  videoContainer: 'mp4',
  audioFormat: 'mp3_320',
  namingTemplate: '{artist} - {title}',
  downloadFolder: getDefaultDownloadDir(),
  cookiesBrowser: 'none',
  whisperModel: 'large-v3-turbo',
  whisperLanguage: 'auto',
  skipArabicAutoCaptions: false,
  ytdlpAutoUpdate: true,
  ytdlpVersion: '2026.12.01',
  maxParallelDownloads: 3,
  clipboardWatcher: false,
  onboardingCompleted: true,
};

export class SettingsValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SettingsValidationError';
    this.statusCode = 400;
  }
}

export function sanitizeNamingTemplate(template) {
  const cleaned = String(template ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\.\./g, '')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return cleaned || DEFAULT_WEB_SETTINGS.namingTemplate;
}

function isRestrictedSystemFolder(resolvedPath) {
  const parsed = path.parse(resolvedPath);
  if (resolvedPath === parsed.root) return true;

  if (process.platform === 'win32') {
    const lower = resolvedPath.toLowerCase();
    const sysRoot = (process.env.SystemRoot || 'C:\\Windows').toLowerCase();
    const progFiles = (process.env.ProgramFiles || 'C:\\Program Files').toLowerCase();
    const progFiles86 = (process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)').toLowerCase();
    const blockedPrefixes = [sysRoot, progFiles, progFiles86];
    return blockedPrefixes.some(
      (prefix) => lower === prefix || lower.startsWith(`${prefix}\\`),
    );
  }

  const blockedPosix = ['/bin', '/boot', '/dev', '/etc', '/lib', '/lib64', '/proc', '/root', '/sbin', '/sys', '/usr', '/System'];
  return blockedPosix.some(
    (prefix) => resolvedPath === prefix || resolvedPath.startsWith(`${prefix}/`),
  );
}

export function sanitizeDownloadFolder(folder, { strict = true } = {}) {
  if (typeof folder !== 'string') {
    if (strict) throw new SettingsValidationError('downloadFolder must be a string');
    return getDefaultDownloadDir();
  }
  const trimmed = folder.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    if (strict) throw new SettingsValidationError('Invalid downloadFolder path');
    return getDefaultDownloadDir();
  }
  const resolved = path.resolve(trimmed);
  if (isRestrictedSystemFolder(resolved)) {
    if (strict) throw new SettingsValidationError('downloadFolder cannot point to a system or root directory');
    return getDefaultDownloadDir();
  }
  return resolved;
}

export function isWithinDirectory(baseDir, targetPath) {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  const check = (b, t) => {
    const nb = process.platform === 'win32' ? b.toLowerCase() : b;
    const nt = process.platform === 'win32' ? t.toLowerCase() : t;
    const rel = path.relative(nb, nt);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  };
  if (!check(resolvedBase, resolvedTarget)) return false;
  try {
    if (fs.existsSync(resolvedBase) && fs.existsSync(resolvedTarget)) {
      return check(fs.realpathSync(resolvedBase), fs.realpathSync(resolvedTarget));
    }
  } catch {
    return false;
  }
  return true;
}

export function validateSettingsPatch(input, { strict = true } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    if (strict) throw new SettingsValidationError('Settings payload must be an object');
    return {};
  }

  const out = {};

  for (const [key, allowlist] of Object.entries(SETTINGS_ALLOWLISTS)) {
    if (!Object.prototype.hasOwnProperty.call(input, key) || input[key] === undefined) continue;
    const val = input[key];
    if (typeof val === 'string' && allowlist.has(val)) {
      out[key] = val;
    } else if (strict) {
      throw new SettingsValidationError(`Invalid value for ${key}`);
    }
  }

  if (Object.prototype.hasOwnProperty.call(input, 'maxParallelDownloads') && input.maxParallelDownloads !== undefined) {
    const num = Number(input.maxParallelDownloads);
    if (!Number.isFinite(num)) {
      if (strict) throw new SettingsValidationError('maxParallelDownloads must be a finite number');
    } else {
      out.maxParallelDownloads = Math.min(6, Math.max(1, Math.round(num)));
    }
  }

  if (Object.prototype.hasOwnProperty.call(input, 'namingTemplate') && input.namingTemplate !== undefined) {
    if (typeof input.namingTemplate !== 'string') {
      if (strict) throw new SettingsValidationError('namingTemplate must be a string');
    } else {
      out.namingTemplate = sanitizeNamingTemplate(input.namingTemplate);
    }
  }

  if (Object.prototype.hasOwnProperty.call(input, 'downloadFolder') && input.downloadFolder !== undefined) {
    out.downloadFolder = sanitizeDownloadFolder(input.downloadFolder, { strict });
  }

  for (const boolKey of ['skipArabicAutoCaptions', 'ytdlpAutoUpdate', 'clipboardWatcher', 'onboardingCompleted']) {
    if (!Object.prototype.hasOwnProperty.call(input, boolKey) || input[boolKey] === undefined) continue;
    const val = input[boolKey];
    if (typeof val === 'boolean') {
      out[boolKey] = val;
    } else if (strict) {
      throw new SettingsValidationError(`${boolKey} must be a boolean`);
    }
  }

  if (Object.prototype.hasOwnProperty.call(input, 'ytdlpVersion') && input.ytdlpVersion !== undefined) {
    const val = input.ytdlpVersion;
    if (typeof val === 'string' && /^[0-9A-Za-z._-]{1,40}$/.test(val.trim())) {
      out.ytdlpVersion = val.trim();
    } else if (strict) {
      throw new SettingsValidationError('Invalid ytdlpVersion');
    }
  }

  return out;
}

export function sanitizeFilename(name, maxLen = 140) {
  const cleaned = String(name || '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');

  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
  const safe = reserved.test(cleaned) ? `_${cleaned}` : cleaned;
  return (safe || 'OurTube_Download').slice(0, maxLen);
}

export function renderTemplate(template, vars, ext = 'mp4') {
  const idx = vars.index !== undefined ? String(vars.index).padStart(2, '0') : '01';
  const safeTemplate = sanitizeNamingTemplate(template);
  const safeExt = String(ext || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
  const raw = safeTemplate
    .replace(/\{artist\}/gi, vars.artist || vars.channel || 'Artist')
    .replace(/\{title\}/gi, vars.title || 'Untitled')
    .replace(/\{index\}/gi, idx)
    .replace(/\{channel\}/gi, vars.channel || vars.artist || 'Channel');
  return `${sanitizeFilename(raw)}.${safeExt}`;
}

export class WebStore {
  constructor() {
    this.dataPath = path.join(getAppDataDir(), 'web-data.json');
    this.state = {
      settings: { ...DEFAULT_WEB_SETTINGS },
      queue: [],
      library: [],
      transcripts: [],
    };
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.dataPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.dataPath, 'utf8'));
        const safeSettings = validateSettingsPatch(parsed.settings || {}, { strict: false });
        this.state = {
          settings: { ...DEFAULT_WEB_SETTINGS, ...safeSettings },
          queue: Array.isArray(parsed.queue) ? parsed.queue : [],
          library: Array.isArray(parsed.library) ? parsed.library : [],
          transcripts: Array.isArray(parsed.transcripts) ? parsed.transcripts : [],
        };
        // Recover interrupted downloads from previous server exit
        for (const item of this.state.queue) {
          if (item.status === 'downloading') {
            item.status = 'queued';
            item.speedMbps = 0;
          }
        }
      }
    } catch {
      // Keep clean default state
    }
  }

  save() {
    try {
      fs.mkdirSync(path.dirname(this.dataPath), { recursive: true });
      fs.writeFileSync(this.dataPath, JSON.stringify(this.state, null, 2), 'utf8');
    } catch {
      // Ignore write errors
    }
  }

  getSettings() {
    return this.state.settings;
  }

  saveSettings(next, options = { strict: false }) {
    const safePatch = validateSettingsPatch(next, options);
    this.state.settings = { ...this.state.settings, ...safePatch };
    this.save();
    return this.state.settings;
  }

  getQueue() {
    return this.state.queue;
  }

  setQueue(items) {
    this.state.queue = items;
    this.save();
  }

  getLibrary() {
    return this.state.library;
  }

  addLibraryEntry(entry) {
    const existing = this.state.library.findIndex((e) => e.id === entry.id);
    if (existing >= 0) {
      this.state.library[existing] = entry;
    } else {
      this.state.library.unshift(entry);
    }
    this.save();
    return this.state.library;
  }

  removeLibraryEntry(id) {
    this.state.library = this.state.library.filter((e) => e.id !== id);
    this.save();
    return this.state.library;
  }

  getTranscripts() {
    return this.state.transcripts;
  }

  addTranscript(rec) {
    this.state.transcripts = [rec, ...this.state.transcripts.filter((t) => t.id !== rec.id)];
    this.save();
    return this.state.transcripts;
  }
}
