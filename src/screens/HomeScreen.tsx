import { useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  ChevronDown,
  ClipboardPaste,
  FileText,
  FolderOpen,
  Link2,
  Sparkles,
  X,
} from 'lucide-react';
import type { Dictionary } from '../i18n/translations';
import { detectProvider } from '../lib/formatters';
import type {
  AppSettings,
  AudioFormat,
  BrowserCookieSource,
  LibraryEntry,
  PresetId,
  SubtitleMode,
  VideoContainer,
} from '../types/ourtube';
import { MediaThumb } from '../components/MediaThumb';

interface HomeScreenProps {
  url: string;
  onUrlChange: (value: string) => void;
  preset: PresetId;
  onPresetChange: (preset: PresetId) => void;
  videoContainer: VideoContainer;
  onVideoContainerChange: (c: VideoContainer) => void;
  audioFormat: AudioFormat;
  onAudioFormatChange: (f: AudioFormat) => void;
  subtitleMode: SubtitleMode;
  onSubtitleModeChange: (s: SubtitleMode) => void;
  cookiesBrowser: BrowserCookieSource;
  onCookiesBrowserChange: (b: BrowserCookieSource) => void;
  namingTemplate: string;
  onNamingTemplateChange: (t: string) => void;
  analyzing: boolean;
  onAnalyze: (targetUrl?: string) => void;
  clipboardSuggestion: string | null;
  onAcceptClipboard: () => void;
  onDismissClipboard: () => void;
  recentDownloads: LibraryEntry[];
  onOpenLibrary: () => void;
  onOpenTranscript: (transcriptId: string) => void;
  onOpenFolder: (path: string) => void;
  onNotify: (msg: string, tone?: 'accent' | 'warn') => void;
  settings: AppSettings;
  dict: Dictionary;
}

const PRESET_ORDER: PresetId[] = [
  'best',
  'mobile_720',
  'mp3_320',
  'flac',
  'transcript_only',
];

export function HomeScreen({
  url,
  onUrlChange,
  preset,
  onPresetChange,
  videoContainer,
  onVideoContainerChange,
  audioFormat,
  onAudioFormatChange,
  subtitleMode,
  onSubtitleModeChange,
  cookiesBrowser,
  onCookiesBrowserChange,
  namingTemplate,
  onNamingTemplateChange,
  analyzing,
  onAnalyze,
  clipboardSuggestion,
  onAcceptClipboard,
  onDismissClipboard,
  recentDownloads,
  onOpenLibrary,
  onOpenTranscript,
  onOpenFolder,
  onNotify,
  settings,
  dict,
}: HomeScreenProps) {
  const inputId = useId();
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const detected = url.trim() ? detectProvider(url) : null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!url.trim()) {
      onNotify(dict.toasts.urlRequired, 'warn');
      return;
    }
    onAnalyze();
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      if (e.nativeEvent.isComposing || e.keyCode === 229) {
        e.preventDefault();
      }
    }
  };

  const handlePaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip.trim()) {
        onUrlChange(clip.trim());
      }
    } catch {
      // Clipboard API may require permission in browser preview; fill demo URL gently
      onUrlChange('https://youtube.com/playlist?list=PL_Rust_Arabic_Course');
    }
  };

  const quickExamples = [
    {
      label: dict.home.quickYoutube,
      url: 'https://youtube.com/playlist?list=PL_Rust_Arabic_Course',
    },
    {
      label: dict.home.quickSpotify,
      url: 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M',
    },
    {
      label: dict.home.quickTranscript,
      url: 'https://www.youtube.com/watch?v=ai-lecture-ar',
    },
  ];

  return (
    <div className="screen-container">
      <div>
        <h1 className="hero-title">{dict.home.heroTitle}</h1>
        <p className="screen-subtitle" style={{ fontSize: 14, marginTop: 6 }}>
          {dict.home.heroSubtitle}
        </p>
      </div>

      <form className="url-form" onSubmit={handleSubmit}>
        <label htmlFor={inputId} className="visually-hidden">
          {dict.home.urlLabel}
        </label>
        <div className="input-box">
          <Link2 size={17} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
          <input
            id={inputId}
            type="text"
            className="ltr-isolate"
            value={url}
            onChange={(e) => onUrlChange(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder={dict.home.urlPlaceholder}
            autoComplete="off"
            spellCheck={false}
          />
          {detected && (
            <span className="pill-subtle" style={{ flexShrink: 0 }}>
              {dict.providers[detected]}
            </span>
          )}
          <button
            type="button"
            className="btn-ghost"
            onClick={handlePaste}
            title={dict.home.pasteBtn}
          >
            <ClipboardPaste size={15} />
            <span>{dict.home.pasteBtn}</span>
          </button>
        </div>

        <button type="submit" className="btn-primary" disabled={analyzing}>
          {analyzing ? dict.home.analyzingBtn : dict.home.analyzeBtn}
        </button>
      </form>

      <div className="pill-row">
        {PRESET_ORDER.map((id) => (
          <button
            key={id}
            type="button"
            className={`pill ${preset === id ? 'is-selected' : ''}`}
            onClick={() => onPresetChange(id)}
          >
            {dict.presets[id]}
          </button>
        ))}
      </div>

      {preset === 'flac' && (
        <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
          {dict.home.flacNote}
        </div>
      )}

      <details
        className="advanced-panel"
        open={advancedOpen}
        onToggle={(e) => setAdvancedOpen((e.currentTarget as HTMLDetailsElement).open)}
      >
        <summary className="advanced-summary">
          <span>{dict.home.advancedToggle}</span>
          <ChevronDown
            size={16}
            style={{
              transform: advancedOpen ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.16s ease',
            }}
          />
        </summary>
        <div className="advanced-body">
          <div className="field-stack">
            <label htmlFor="adv-container" className="field-label">
              {dict.home.containerLabel}
            </label>
            <select
              id="adv-container"
              className="field-select"
              value={videoContainer}
              onChange={(e) => onVideoContainerChange(e.target.value as VideoContainer)}
            >
              <option value="mp4">MP4 (H.264 / AAC)</option>
              <option value="mkv">MKV (Best Streams)</option>
              <option value="webm">WebM (VP9 / Opus)</option>
            </select>
          </div>

          <div className="field-stack">
            <label htmlFor="adv-audio" className="field-label">
              {dict.home.audioFormatLabel}
            </label>
            <select
              id="adv-audio"
              className="field-select"
              value={audioFormat}
              onChange={(e) => onAudioFormatChange(e.target.value as AudioFormat)}
            >
              <option value="mp3_320">MP3 320 kbps</option>
              <option value="mp3_256">MP3 256 kbps</option>
              <option value="mp3_192">MP3 192 kbps</option>
              <option value="mp3_128">MP3 128 kbps</option>
              <option value="m4a">M4A / AAC</option>
              <option value="opus">Opus</option>
              <option value="flac">FLAC</option>
            </select>
          </div>

          <div className="field-stack">
            <label htmlFor="adv-subs" className="field-label">
              {dict.home.subtitleLabel}
            </label>
            <select
              id="adv-subs"
              className="field-select"
              value={subtitleMode}
              onChange={(e) => onSubtitleModeChange(e.target.value as SubtitleMode)}
            >
              <option value="none">{dict.preview.subNone}</option>
              <option value="embed_ar">{dict.preview.subArabic} (Embed)</option>
              <option value="srt_ar">{dict.preview.subArabic} (SRT)</option>
              <option value="embed_en">{dict.preview.subEnglish} (Embed)</option>
              <option value="srt_en">{dict.preview.subEnglish} (SRT)</option>
            </select>
          </div>

          <div className="field-stack">
            <label htmlFor="adv-cookies" className="field-label">
              {dict.home.cookiesLabel}
            </label>
            <select
              id="adv-cookies"
              className="field-select"
              value={cookiesBrowser}
              onChange={(e) =>
                onCookiesBrowserChange(e.target.value as BrowserCookieSource)
              }
            >
              <option value="none">None</option>
              <option value="chrome">Chrome</option>
              <option value="edge">Edge</option>
              <option value="firefox">Firefox</option>
              <option value="brave">Brave</option>
            </select>
          </div>

          <div className="field-stack" style={{ gridColumn: '1 / -1' }}>
            <label htmlFor="adv-template" className="field-label">
              {dict.home.templateLabel}
            </label>
            <input
              id="adv-template"
              type="text"
              className="field-input ltr-isolate"
              value={namingTemplate}
              onChange={(e) => onNamingTemplateChange(e.target.value)}
            />
          </div>
        </div>
      </details>

      <div className="pill-row" style={{ gap: 6 }}>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          {dict.home.quickTryLabel}
        </span>
        {quickExamples.map((ex) => (
          <button
            key={ex.url}
            type="button"
            className="btn-ghost btn-ghost-accent"
            onClick={() => {
              onUrlChange(ex.url);
              onAnalyze(ex.url);
            }}
          >
            <Sparkles size={13} />
            <span>{ex.label}</span>
          </button>
        ))}
      </div>

      {settings.clipboardWatcher && clipboardSuggestion && (
        <div className="card card-accent media-row" style={{ paddingBlock: 13 }}>
          <span style={{ color: 'var(--accent)', fontWeight: 700, fontSize: 14 }}>
            {dict.home.clipboardBadge}
          </span>
          <span style={{ flex: 1, color: 'var(--text-secondary)', fontSize: 13.5 }}>
            {dict.home.clipboardMessage}
          </span>
          <button
            type="button"
            className="btn-ghost btn-ghost-accent"
            style={{ fontSize: 13.5 }}
            onClick={onAcceptClipboard}
          >
            {dict.home.clipboardAccept}
          </button>
          <button
            type="button"
            className="btn-ghost"
            aria-label={dict.home.clipboardDismiss}
            onClick={onDismissClipboard}
          >
            <X size={15} />
          </button>
        </div>
      )}

      <div className="section-heading">
        <span>{dict.home.recentHeading}</span>
        <button type="button" className="btn-ghost" onClick={onOpenLibrary}>
          {dict.home.viewAllLibrary}
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {recentDownloads.slice(0, 3).map((item) => (
          <div key={item.id} className="card card-interactive media-row">
            <MediaThumb kind={item.mediaKind} thumbnailUrl={item.thumbnailUrl} />
            <div className="row-main">
              <div className="row-title">{item.title}</div>
              <div className="row-meta">{item.subtitle}</div>
            </div>
            <div className="row-actions">
              {item.transcriptId && (
                <button
                  type="button"
                  className="btn-ghost btn-ghost-accent"
                  onClick={() => onOpenTranscript(item.transcriptId!)}
                >
                  <FileText size={14} />
                  <span>{dict.home.openTranscript}</span>
                </button>
              )}
              <button
                type="button"
                className="btn-ghost"
                onClick={() => onOpenFolder(item.folderPath)}
                title={dict.home.openFolder}
              >
                <FolderOpen size={14} />
              </button>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}>
                {dict.home.completedBadge}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
