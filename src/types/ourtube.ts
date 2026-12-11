export type ScreenId =
  | 'home'
  | 'preview'
  | 'spotify'
  | 'queue'
  | 'library'
  | 'transcript'
  | 'settings';

export type ProviderKind = 'youtube' | 'spotify' | 'generic';

export type PresetId =
  | 'best'
  | 'mobile_720'
  | 'mp3_320'
  | 'flac'
  | 'transcript_only';

export type VideoQuality = 'best' | '2160p' | '1440p' | '1080p' | '720p' | '480p' | '360p';
export type VideoContainer = 'mp4' | 'mkv' | 'webm';
export type AudioFormat = 'mp3_320' | 'mp3_256' | 'mp3_192' | 'mp3_128' | 'm4a' | 'opus' | 'flac';
export type MediaMode = 'video' | 'audio' | 'transcript';
export type SubtitleMode = 'none' | 'embed_ar' | 'embed_en' | 'srt_ar' | 'srt_en';

export type QueueStatus =
  | 'downloading'
  | 'queued'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type TranscriptFormat = 'txt' | 'timestamps' | 'srt' | 'markdown' | 'json';
export type TranscriptSource = 'manual_subtitles' | 'auto_cleaned' | 'whisper';
export type WhisperModel = 'large-v3-turbo' | 'small';
export type WhisperLanguage = 'auto' | 'ar' | 'en' | 'mixed';
export type BrowserCookieSource = 'none' | 'chrome' | 'edge' | 'firefox' | 'brave';
export type LanguageCode = 'ar' | 'en';
export type ThemeMode = 'dark' | 'light' | 'system';

export interface MediaItem {
  id: string;
  index: number;
  title: string;
  artist?: string;
  durationSec: number;
  durationLabel: string;
  availableQualities: VideoQuality[];
  selectedQuality?: VideoQuality;
  estimatedSizeMb: number;
  available: boolean;
  unavailableReason?: string;
  url: string;
  mediaKind: 'video' | 'audio' | 'transcript';
  hasCaptions?: boolean;
  thumbnailUrl?: string;
}

export interface ResolvedCollection {
  id: string;
  provider: ProviderKind;
  isPlaylist: boolean;
  title: string;
  channelOrAuthor: string;
  totalCount: number;
  totalDurationLabel: string;
  url: string;
  items: MediaItem[];
}

export interface SpotifyCandidate {
  id: string;
  title: string;
  channel: string;
  durationLabel: string;
  durationDiffSec: number;
  confidence: number;
  sourceTag: 'Topic' | 'Official Audio' | 'Live' | 'Remix' | 'User Upload';
  youtubeUrl: string;
}

export interface SpotifyTrackMatch {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: number;
  spotifyDurationLabel: string;
  selectedCandidate: SpotifyCandidate;
  alternatives: SpotifyCandidate[];
  included: boolean;
}

export interface SpotifyCollection {
  id: string;
  playlistTitle: string;
  totalTracks: number;
  confirmedCount: number;
  needsReviewCount: number;
  url: string;
  tracks: SpotifyTrackMatch[];
}

export interface QueueItem {
  id: string;
  title: string;
  subtitle: string;
  provider: ProviderKind;
  mediaKind: 'video' | 'audio' | 'transcript';
  formatLabel: string;
  status: QueueStatus;
  progress: number; // 0..100
  speedMbps: number;
  etaLabel: string;
  sizeLabel: string;
  errorMessage?: string;
  requiresCookies?: boolean;
  retryCount: number;
  maxRetries: number;
  outputPath?: string;
  sourceUrl: string;
  transcriptId?: string;
  thumbnailUrl?: string;
}

export interface LibraryEntry {
  id: string;
  title: string;
  subtitle: string;
  provider: ProviderKind;
  mediaKind: 'video' | 'audio' | 'transcript';
  formatLabel: string;
  sizeLabel: string;
  completedAt: string;
  filePath: string;
  folderPath: string;
  sourceUrl: string;
  playlistName?: string;
  transcriptId?: string;
  thumbnailUrl?: string;
}

export interface TranscriptSegment {
  startSec: number;
  endSec: number;
  text: string;
  chapterTitle?: string;
}

export interface TranscriptRecord {
  id: string;
  title: string;
  channel: string;
  url: string;
  durationLabel: string;
  languageLabel: string;
  source: TranscriptSource;
  modelLabel: string;
  segments: TranscriptSegment[];
}

export interface AppSettings {
  language: LanguageCode;
  theme: ThemeMode;
  defaultPreset: PresetId;
  videoContainer: VideoContainer;
  audioFormat: AudioFormat;
  namingTemplate: string;
  downloadFolder: string;
  cookiesBrowser: BrowserCookieSource;
  whisperModel: WhisperModel;
  whisperLanguage: WhisperLanguage;
  skipArabicAutoCaptions: boolean;
  ytdlpAutoUpdate: boolean;
  ytdlpVersion: string;
  maxParallelDownloads: number;
  clipboardWatcher: boolean;
  onboardingCompleted: boolean;
}

export interface SidecarStatus {
  ytdlpReady: boolean;
  ytdlpVersion: string;
  ffmpegReady: boolean;
  ffmpegVersion: string;
  whisperModelReady: boolean;
}

export interface DownloadOptions {
  preset: PresetId;
  mode: MediaMode;
  quality: VideoQuality;
  videoContainer: VideoContainer;
  audioFormat: AudioFormat;
  subtitleMode: SubtitleMode;
  includeTranscript: boolean;
  namingTemplate: string;
  cookiesBrowser: BrowserCookieSource;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'accent' | 'warn';
  actionLabel?: string;
  onAction?: () => void;
}
