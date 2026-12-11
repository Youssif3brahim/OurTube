import type {
  AppSettings,
  DownloadOptions,
  LibraryEntry,
  MediaItem,
  QueueItem,
  ResolvedCollection,
  SidecarStatus,
  SpotifyCollection,
  SpotifyTrackMatch,
  TranscriptRecord,
  WhisperLanguage,
  WhisperModel,
} from '../types/ourtube';
import {
  DEFAULT_SETTINGS,
  INITIAL_LIBRARY,
  INITIAL_QUEUE,
  INITIAL_SIDECARS,
  INITIAL_TRANSCRIPTS,
  mockResolveUrl,
} from './mockEngine';
import { formatSizeMb } from './formatters';

const rawApiBase =
  (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
    ?.VITE_API_BASE_URL ?? '';
const API_BASE_URL = rawApiBase.trim().replace(/\/+$/, '');

function apiUrl(endpoint: string): string {
  return `${API_BASE_URL}${endpoint}`;
}

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return await invoke<T>(cmd, args);
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

let webApiAvailable: boolean | null = null;

export async function detectWebApi(): Promise<boolean> {
  if (isTauriRuntime()) return false;
  if (webApiAvailable !== null) return webApiAvailable;
  try {
    const res = await fetch(apiUrl('/api/health'), { cache: 'no-store' });
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as { ok?: boolean };
      webApiAvailable = Boolean(data.ok);
      return webApiAvailable;
    }
  } catch {
    // Not running behind the Express server
  }
  webApiAvailable = false;
  return false;
}

export function isWebApiActive(): boolean {
  return webApiAvailable === true;
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  if (!res.ok) {
    const rawErr =
      data && typeof data === 'object' && 'error' in data
        ? (data as { error: unknown }).error
        : '';
    const errMsg = rawErr ? String(rawErr) : `HTTP ${res.status}`;
    throw new Error(errMsg);
  }
  return data as T;
}

const STORAGE_KEYS = {
  settings: 'ourtube.settings.v1',
  queue: 'ourtube.queue.v1',
  library: 'ourtube.library.v1',
  transcripts: 'ourtube.transcripts.v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return structuredClone(fallback);
    return JSON.parse(raw) as T;
  } catch {
    return structuredClone(fallback);
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues in preview
  }
}

export async function loadSettings(): Promise<AppSettings> {
  if (isTauriRuntime()) {
    return await tauriInvoke<AppSettings>('get_settings');
  }
  if (await detectWebApi()) {
    return await apiJson<AppSettings>(apiUrl('/api/settings'));
  }
  return { ...DEFAULT_SETTINGS, ...readStorage(STORAGE_KEYS.settings, DEFAULT_SETTINGS) };
}

export async function persistSettings(settings: AppSettings): Promise<void> {
  if (isTauriRuntime()) {
    await tauriInvoke('save_settings', { settings });
    return;
  }
  if (await detectWebApi()) {
    await apiJson(apiUrl('/api/settings'), {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
    return;
  }
  writeStorage(STORAGE_KEYS.settings, settings);
}

export function loadInitialQueue(): QueueItem[] {
  return readStorage(STORAGE_KEYS.queue, INITIAL_QUEUE);
}

export function saveQueueSnapshot(queue: QueueItem[]): void {
  if (isTauriRuntime() || isWebApiActive()) return;
  writeStorage(STORAGE_KEYS.queue, queue);
}

export function loadInitialLibrary(): LibraryEntry[] {
  const raw = readStorage(STORAGE_KEYS.library, INITIAL_LIBRARY);
  const seen = new Set<string>();
  return raw.filter((entry) => {
    if (seen.has(entry.id)) return false;
    seen.add(entry.id);
    return true;
  });
}

export function saveLibrarySnapshot(entries: LibraryEntry[]): void {
  if (isTauriRuntime() || isWebApiActive()) return;
  writeStorage(STORAGE_KEYS.library, entries);
}

export function loadInitialTranscripts(): TranscriptRecord[] {
  return readStorage(STORAGE_KEYS.transcripts, INITIAL_TRANSCRIPTS);
}

export function saveTranscriptsSnapshot(records: TranscriptRecord[]): void {
  if (isTauriRuntime() || isWebApiActive()) return;
  writeStorage(STORAGE_KEYS.transcripts, records);
}

export async function resolveMediaUrl(url: string): Promise<{
  kind: 'collection' | 'spotify';
  collection?: ResolvedCollection;
  spotify?: SpotifyCollection;
}> {
  if (isTauriRuntime()) {
    return await tauriInvoke('resolve_url', { url });
  }
  if (await detectWebApi()) {
    return await apiJson(apiUrl('/api/resolve'), {
      method: 'POST',
      body: JSON.stringify({ url }),
    });
  }
  await new Promise((r) => setTimeout(r, 380));
  return mockResolveUrl(url);
}

export async function enqueueCollectionItems(
  collection: ResolvedCollection,
  items: MediaItem[],
  options: DownloadOptions,
): Promise<QueueItem[]> {
  if (isTauriRuntime()) {
    return await tauriInvoke<QueueItem[]>('enqueue_items', {
      collection,
      items,
      options,
    });
  }
  if (await detectWebApi()) {
    return await apiJson<QueueItem[]>(apiUrl('/api/queue/items'), {
      method: 'POST',
      body: JSON.stringify({ collection, items, options }),
    });
  }

  return items.map((item) => {
    const isAudio = options.mode === 'audio';
    const isTranscript = options.mode === 'transcript';
    const q = item.selectedQuality || options.quality;
    const formatLabel = isTranscript
      ? 'Transcript (AI)'
      : isAudio
        ? options.audioFormat.replace('_', ' ').toUpperCase()
        : `${q === 'best' ? '1080p' : q} · ${options.videoContainer.toUpperCase()}`;

    return {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: item.title,
      subtitle: `${formatLabel} · ${collection.channelOrAuthor}`,
      provider: collection.provider,
      mediaKind: isTranscript ? 'transcript' : isAudio ? 'audio' : 'video',
      formatLabel,
      status: 'queued',
      progress: 0,
      speedMbps: 0,
      etaLabel: '--:--',
      sizeLabel: isTranscript
        ? '0.2 MB'
        : formatSizeMb(isAudio ? item.estimatedSizeMb * 0.08 : item.estimatedSizeMb),
      retryCount: 0,
      maxRetries: 3,
      sourceUrl: item.url,
      thumbnailUrl: item.thumbnailUrl,
    };
  });
}

export async function enqueueSpotifyTracks(
  spotify: SpotifyCollection,
  tracks: SpotifyTrackMatch[],
  audioFormatLabel: string,
): Promise<QueueItem[]> {
  if (isTauriRuntime()) {
    return await tauriInvoke<QueueItem[]>('enqueue_spotify', {
      spotify,
      tracks,
      audioFormat: audioFormatLabel,
    });
  }
  if (await detectWebApi()) {
    return await apiJson<QueueItem[]>(apiUrl('/api/queue/spotify'), {
      method: 'POST',
      body: JSON.stringify({ spotify, tracks, audioFormat: audioFormatLabel }),
    });
  }

  return tracks
    .filter((t) => t.included)
    .map((track) => ({
      id: `q-sp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: `${track.title} - ${track.artist}`,
      subtitle: `${audioFormatLabel} · Spotify → YouTube Music`,
      provider: 'spotify',
      mediaKind: 'audio',
      formatLabel: audioFormatLabel,
      status: 'queued',
      progress: 0,
      speedMbps: 0,
      etaLabel: '--:--',
      sizeLabel: '9.4 MB',
      retryCount: 0,
      maxRetries: 3,
      sourceUrl: track.selectedCandidate.youtubeUrl,
    }));
}

export async function checkSidecars(): Promise<SidecarStatus> {
  if (isTauriRuntime()) {
    return await tauriInvoke<SidecarStatus>('check_sidecars');
  }
  if (await detectWebApi()) {
    return await apiJson<SidecarStatus>(apiUrl('/api/sidecars'));
  }
  return INITIAL_SIDECARS;
}

export async function updateYtdlpEngine(): Promise<string> {
  if (isTauriRuntime()) {
    return await tauriInvoke<string>('update_ytdlp');
  }
  if (await detectWebApi()) {
    const res = await apiJson<{ version: string }>(apiUrl('/api/sidecars/update'), {
      method: 'POST',
    });
    return res.version;
  }
  await new Promise((r) => setTimeout(r, 750));
  return '2026.12.11';
}

export async function redownloadYtdlpEngine(): Promise<string> {
  if (isTauriRuntime()) {
    return await tauriInvoke<string>('redownload_ytdlp');
  }
  if (await detectWebApi()) {
    const res = await apiJson<{ version: string }>(apiUrl('/api/sidecars/redownload'), {
      method: 'POST',
    });
    return res.version;
  }
  await new Promise((r) => setTimeout(r, 900));
  return '2026.12.11';
}

export async function runLocalWhisper(
  title: string,
  url: string,
  model: WhisperModel,
  language: WhisperLanguage,
): Promise<TranscriptRecord> {
  if (isTauriRuntime()) {
    return await tauriInvoke<TranscriptRecord>('run_whisper', { title, url, model, language });
  }
  await new Promise((r) => setTimeout(r, 1100));
  const langName =
    language === 'ar'
      ? 'عربي'
      : language === 'en'
        ? 'English'
        : language === 'mixed'
          ? 'عربي + English'
          : 'Auto (عربي / EN)';
  return {
    id: `tr-${Date.now()}`,
    title,
    channel: 'OurTube Local Whisper',
    url,
    durationLabel: '38 دقيقة',
    languageLabel: langName,
    source: 'whisper',
    modelLabel: `Whisper ${model}`,
    segments: [
      {
        startSec: 0,
        endSec: 120,
        chapterTitle: 'بداية التفريغ المحلي',
        text: 'تم استخراج هذا النص محليًا بالكامل على جهازك عبر whisper.cpp بدون إرسال أي ملفات صوتية إلى خوادم خارجية.',
      },
      {
        startSec: 120,
        endSec: 290,
        chapterTitle: 'أهم النقاط المستخلصة',
        text: 'تم تنظيف التكرار ودمج الجمل في فقرات مترابطة جاهزة للنسخ المباشر إلى نماذج الذكاء الاصطناعي أو التصدير بصيغ SRT و Markdown.',
      },
    ],
  };
}

export async function pickDownloadFolder(current: string): Promise<string | null> {
  if (isTauriRuntime()) {
    try {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const selected = await open({ directory: true, defaultPath: current });
      return typeof selected === 'string' ? selected : null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function openPathInOs(targetPath: string): Promise<boolean> {
  if (isTauriRuntime()) {
    try {
      const { openPath } = await import('@tauri-apps/plugin-opener');
      await openPath(targetPath);
      return true;
    } catch {
      return false;
    }
  }
  if (await detectWebApi()) {
    await apiJson(apiUrl('/api/open-path'), {
      method: 'POST',
      body: JSON.stringify({ path: targetPath }),
    });
    return true;
  }
  return false;
}

export type QueueActionKind =
  | 'pause'
  | 'resume'
  | 'cancel'
  | 'retry'
  | 'pause_all'
  | 'resume_all'
  | 'clear_completed';

export async function fetchQueue(): Promise<QueueItem[] | null> {
  if (isTauriRuntime()) {
    return await tauriInvoke<QueueItem[]>('get_queue');
  }
  if (await detectWebApi()) {
    return await apiJson<QueueItem[]>(apiUrl('/api/queue'));
  }
  return null;
}

export async function dispatchQueueAction(
  action: QueueActionKind,
  id?: string,
): Promise<QueueItem[] | null> {
  if (isTauriRuntime()) {
    return await tauriInvoke<QueueItem[]>('queue_action', { action, id: id ?? null });
  }
  if (await detectWebApi()) {
    return await apiJson<QueueItem[]>(apiUrl('/api/queue/action'), {
      method: 'POST',
      body: JSON.stringify({ action, id: id ?? null }),
    });
  }
  return null;
}

export async function fetchLibrary(): Promise<LibraryEntry[] | null> {
  if (isTauriRuntime()) {
    return await tauriInvoke<LibraryEntry[]>('get_library');
  }
  if (await detectWebApi()) {
    return await apiJson<LibraryEntry[]>(apiUrl('/api/library'));
  }
  return null;
}

export async function deleteLibraryEntry(id: string): Promise<void> {
  if (isTauriRuntime()) {
    await tauriInvoke('remove_library_entry', { id });
    return;
  }
  if (await detectWebApi()) {
    await apiJson(apiUrl(`/api/library/${encodeURIComponent(id)}`), { method: 'DELETE' });
  }
}

export async function fetchTranscripts(): Promise<TranscriptRecord[] | null> {
  if (isTauriRuntime()) {
    return await tauriInvoke<TranscriptRecord[]>('get_transcripts');
  }
  if (await detectWebApi()) {
    return await apiJson<TranscriptRecord[]>(apiUrl('/api/transcripts'));
  }
  return null;
}

export async function fetchTranscriptFromUrl(
  url: string,
  title: string,
): Promise<TranscriptRecord | null> {
  if (isTauriRuntime()) {
    return await tauriInvoke<TranscriptRecord>('fetch_transcript', { url, title });
  }
  if (await detectWebApi()) {
    return await apiJson<TranscriptRecord>(apiUrl('/api/transcripts/fetch'), {
      method: 'POST',
      body: JSON.stringify({ url, title }),
    });
  }
  return null;
}

export async function subscribeBackendEvents(handlers: {
  onQueueUpdated: (items: QueueItem[]) => void;
  onLibraryUpdated: (entries: LibraryEntry[]) => void;
  onClipboardLink: (url: string) => void;
}): Promise<() => void> {
  if (isTauriRuntime()) {
    const unlisteners: Array<() => void> = [];
    try {
      const { listen } = await import('@tauri-apps/api/event');
      unlisteners.push(
        await listen<QueueItem[]>('queue:updated', (e) => handlers.onQueueUpdated(e.payload)),
      );
      unlisteners.push(
        await listen<LibraryEntry[]>('library:updated', (e) =>
          handlers.onLibraryUpdated(e.payload),
        ),
      );
      unlisteners.push(
        await listen<string>('clipboard:link', (e) => handlers.onClipboardLink(e.payload)),
      );
    } catch {
      // Ignore
    }
    return () => {
      for (const u of unlisteners) u();
    };
  }

  if (await detectWebApi()) {
    const es = new EventSource(apiUrl('/api/events'));
    const onQ = (ev: MessageEvent) => {
      try {
        handlers.onQueueUpdated(JSON.parse(ev.data) as QueueItem[]);
      } catch {
        // Ignore malformed SSE payload
      }
    };
    const onL = (ev: MessageEvent) => {
      try {
        handlers.onLibraryUpdated(JSON.parse(ev.data) as LibraryEntry[]);
      } catch {
        // Ignore malformed SSE payload
      }
    };
    es.addEventListener('queue:updated', onQ);
    es.addEventListener('library:updated', onL);
    return () => {
      es.removeEventListener('queue:updated', onQ);
      es.removeEventListener('library:updated', onL);
      es.close();
    };
  }

  return () => {};
}
