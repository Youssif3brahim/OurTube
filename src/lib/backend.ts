import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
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

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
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
    try {
      return await invoke<AppSettings>('get_settings');
    } catch {
      // Fallback if backend command not yet initialized
    }
  }
  return { ...DEFAULT_SETTINGS, ...readStorage(STORAGE_KEYS.settings, DEFAULT_SETTINGS) };
}

export async function persistSettings(settings: AppSettings): Promise<void> {
  writeStorage(STORAGE_KEYS.settings, settings);
  if (isTauriRuntime()) {
    try {
      await invoke('save_settings', { settings });
    } catch {
      // Keep UI responsive
    }
  }
}

export function loadInitialQueue(): QueueItem[] {
  return readStorage(STORAGE_KEYS.queue, INITIAL_QUEUE);
}

export function saveQueueSnapshot(queue: QueueItem[]): void {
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
  writeStorage(STORAGE_KEYS.library, entries);
}

export function loadInitialTranscripts(): TranscriptRecord[] {
  return readStorage(STORAGE_KEYS.transcripts, INITIAL_TRANSCRIPTS);
}

export function saveTranscriptsSnapshot(records: TranscriptRecord[]): void {
  writeStorage(STORAGE_KEYS.transcripts, records);
}

export async function resolveMediaUrl(url: string): Promise<{
  kind: 'collection' | 'spotify';
  collection?: ResolvedCollection;
  spotify?: SpotifyCollection;
}> {
  if (isTauriRuntime()) {
    try {
      return await invoke('resolve_url', { url });
    } catch {
      // Fall back cleanly if sidecars are absent on dev machine
    }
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
    try {
      return await invoke<QueueItem[]>('enqueue_items', {
        collection,
        items,
        options,
      });
    } catch {
      // Fall back to local simulation
    }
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
      sizeLabel: isTranscript ? '0.2 MB' : formatSizeMb(isAudio ? item.estimatedSizeMb * 0.08 : item.estimatedSizeMb),
      retryCount: 0,
      maxRetries: 3,
      sourceUrl: item.url,
    };
  });
}

export async function enqueueSpotifyTracks(
  spotify: SpotifyCollection,
  tracks: SpotifyTrackMatch[],
  audioFormatLabel: string,
): Promise<QueueItem[]> {
  if (isTauriRuntime()) {
    try {
      return await invoke<QueueItem[]>('enqueue_spotify', {
        spotify,
        tracks,
        audioFormat: audioFormatLabel,
      });
    } catch {
      // Fall back to local simulation
    }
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
    try {
      return await invoke<SidecarStatus>('check_sidecars');
    } catch {
      // Fallback
    }
  }
  return INITIAL_SIDECARS;
}

export async function updateYtdlpEngine(): Promise<string> {
  if (isTauriRuntime()) {
    try {
      return await invoke<string>('update_ytdlp');
    } catch {
      // Fallback
    }
  }
  await new Promise((r) => setTimeout(r, 750));
  return '2026.12.11';
}

export async function redownloadYtdlpEngine(): Promise<string> {
  if (isTauriRuntime()) {
    try {
      return await invoke<string>('redownload_ytdlp');
    } catch {
      // Fallback
    }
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
    try {
      return await invoke<TranscriptRecord>('run_whisper', { title, url, model, language });
    } catch {
      // Fallback
    }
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

export async function openPathInOs(path: string): Promise<boolean> {
  if (isTauriRuntime()) {
    try {
      const { openPath } = await import('@tauri-apps/plugin-opener');
      await openPath(path);
      return true;
    } catch {
      return false;
    }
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
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<QueueItem[]>('get_queue');
  } catch {
    return null;
  }
}

export async function dispatchQueueAction(
  action: QueueActionKind,
  id?: string,
): Promise<QueueItem[] | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<QueueItem[]>('queue_action', { action, id: id ?? null });
  } catch {
    return null;
  }
}

export async function fetchLibrary(): Promise<LibraryEntry[] | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<LibraryEntry[]>('get_library');
  } catch {
    return null;
  }
}

export async function deleteLibraryEntry(id: string): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke('remove_library_entry', { id });
  } catch {
    // Keep UI responsive
  }
}

export async function fetchTranscripts(): Promise<TranscriptRecord[] | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<TranscriptRecord[]>('get_transcripts');
  } catch {
    return null;
  }
}

export async function fetchTranscriptFromUrl(
  url: string,
  title: string,
): Promise<TranscriptRecord | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<TranscriptRecord>('fetch_transcript', { url, title });
  } catch {
    return null;
  }
}

export async function subscribeTauriEvents(handlers: {
  onQueueUpdated: (items: QueueItem[]) => void;
  onLibraryUpdated: (entries: LibraryEntry[]) => void;
  onClipboardLink: (url: string) => void;
}): Promise<() => void> {
  if (!isTauriRuntime()) return () => {};
  const unlisteners: UnlistenFn[] = [];
  try {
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
    // Ignore outside Tauri
  }
  return () => {
    for (const unlisten of unlisteners) {
      unlisten();
    }
  };
}
