import { useState } from 'react';
import { FolderOpen, Info, RefreshCw, RotateCcw, Sparkles } from 'lucide-react';
import { interpolate, type Dictionary } from '../i18n/translations';
import { pickDownloadFolder } from '../lib/backend';
import { renderFilenameTemplate } from '../lib/formatters';
import type {
  AppSettings,
  BrowserCookieSource,
  LanguageCode,
  PresetId,
  ThemeMode,
  WhisperLanguage,
  WhisperModel,
} from '../types/ourtube';
import { ModalDialog } from '../components/ModalDialog';

interface SettingsScreenProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  ytdlpUpdating: boolean;
  onUpdateYtdlp: () => Promise<void>;
  onRedownloadYtdlp: () => Promise<void>;
  onOpenOnboarding: () => void;
  onNotify: (msg: string, tone?: 'accent' | 'warn') => void;
  dict: Dictionary;
}

const TEMPLATE_TOKENS = ['{artist}', '{title}', '{index}', '{channel}'];

export function SettingsScreen({
  settings,
  onUpdateSettings,
  ytdlpUpdating,
  onUpdateYtdlp,
  onRedownloadYtdlp,
  onOpenOnboarding,
  onNotify,
  dict,
}: SettingsScreenProps) {
  const [aboutOpen, setAboutOpen] = useState(false);

  const handleBrowseFolder = async () => {
    const picked = await pickDownloadFolder(settings.downloadFolder);
    if (picked) {
      onUpdateSettings({ downloadFolder: picked });
      onNotify(dict.toasts.folderUpdated);
    }
  };

  const previewFilename = renderFilenameTemplate(
    settings.namingTemplate,
    { artist: 'M83', title: 'Midnight City', index: 1, channel: 'M83 - Topic' },
    'mp3',
  );

  return (
    <div className="screen-container">
      <div className="screen-header">
        <h1 className="screen-title">{dict.settings.title}</h1>
        <div className="row-actions">
          <button type="button" className="btn-secondary" onClick={onOpenOnboarding}>
            <Sparkles size={14} />
            <span>{dict.settings.onboardingBtn}</span>
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setAboutOpen(true)}
          >
            <Info size={14} />
            <span>{dict.settings.aboutBtn}</span>
          </button>
        </div>
      </div>

      {/* 1. Default quality */}
      <div className="card settings-row">
        <div className="row-main">
          <div className="row-title">{dict.settings.defaultPresetTitle}</div>
          <div className="row-meta">{dict.settings.defaultPresetDesc}</div>
        </div>
        <select
          className="field-select"
          value={settings.defaultPreset}
          onChange={(e) => onUpdateSettings({ defaultPreset: e.target.value as PresetId })}
          aria-label={dict.settings.defaultPresetTitle}
        >
          {(['best', 'mobile_720', 'mp3_320', 'flac', 'transcript_only'] as PresetId[]).map(
            (id) => (
              <option key={id} value={id}>
                {dict.presets[id]}
              </option>
            ),
          )}
        </select>
      </div>

      {/* 2. Naming template */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="settings-row">
          <div className="row-main">
            <div className="row-title">{dict.settings.templateTitle}</div>
            <div className="row-meta">{dict.settings.templateDesc}</div>
          </div>
          <input
            type="text"
            className="field-input ltr-isolate"
            style={{ minInlineSize: 220 }}
            value={settings.namingTemplate}
            onChange={(e) => onUpdateSettings({ namingTemplate: e.target.value })}
            aria-label={dict.settings.templateTitle}
          />
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            fontSize: 12,
            color: 'var(--text-muted)',
          }}
        >
          <div className="pill-row">
            {TEMPLATE_TOKENS.map((tok) => (
              <button
                key={tok}
                type="button"
                className="btn-ghost btn-ghost-accent mono"
                onClick={() =>
                  onUpdateSettings({
                    namingTemplate: `${settings.namingTemplate} ${tok}`.trim(),
                  })
                }
              >
                {tok}
              </button>
            ))}
          </div>
          <div>
            {dict.settings.templatePreview}{' '}
            <span className="mono ltr-isolate" style={{ color: 'var(--accent)' }}>
              {previewFilename}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Download folder */}
      <div className="card settings-row">
        <div className="row-main">
          <div className="row-title">{dict.settings.folderTitle}</div>
          <div className="row-meta">{dict.settings.folderDesc}</div>
        </div>
        <div className="settings-control">
          <input
            type="text"
            className="field-input ltr-isolate"
            style={{ minInlineSize: 230 }}
            value={settings.downloadFolder}
            onChange={(e) => onUpdateSettings({ downloadFolder: e.target.value })}
            aria-label={dict.settings.folderTitle}
          />
          <button type="button" className="btn-secondary" onClick={handleBrowseFolder}>
            <FolderOpen size={14} />
            <span>{dict.settings.browseBtn}</span>
          </button>
        </div>
      </div>

      {/* 4. Browser cookies */}
      <div className="card settings-row">
        <div className="row-main">
          <div className="row-title">{dict.settings.cookiesTitle}</div>
          <div className="row-meta">{dict.settings.cookiesDesc}</div>
        </div>
        <select
          className="field-select"
          value={settings.cookiesBrowser}
          onChange={(e) =>
            onUpdateSettings({ cookiesBrowser: e.target.value as BrowserCookieSource })
          }
          aria-label={dict.settings.cookiesTitle}
        >
          <option value="none">None</option>
          <option value="chrome">Chrome</option>
          <option value="edge">Edge</option>
          <option value="firefox">Firefox</option>
          <option value="brave">Brave</option>
        </select>
      </div>

      {/* 5. Whisper model & Arabic auto-captions skip */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="settings-row">
          <div className="row-main">
            <div className="row-title">{dict.settings.whisperTitle}</div>
            <div className="row-meta">{dict.settings.whisperDesc}</div>
          </div>
          <select
            className="field-select"
            value={settings.whisperModel}
            onChange={(e) =>
              onUpdateSettings({ whisperModel: e.target.value as WhisperModel })
            }
            aria-label={dict.settings.whisperTitle}
          >
            <option value="large-v3-turbo">large-v3-turbo</option>
            <option value="small">small</option>
          </select>
        </div>

        <div className="settings-row">
          <div className="row-main">
            <div className="row-title">{dict.settings.whisperLangTitle}</div>
            <div className="row-meta">{dict.settings.whisperLangDesc}</div>
          </div>
          <select
            className="field-select"
            value={settings.whisperLanguage}
            onChange={(e) =>
              onUpdateSettings({ whisperLanguage: e.target.value as WhisperLanguage })
            }
            aria-label={dict.settings.whisperLangTitle}
          >
            <option value="auto">Auto</option>
            <option value="ar">Arabic (عربي)</option>
            <option value="en">English</option>
            <option value="mixed">Mixed (عربي + EN)</option>
          </select>
        </div>

        <div className="settings-row">
          <div className="row-main">
            <div className="row-title">{dict.settings.skipArabicAutoTitle}</div>
            <div className="row-meta">{dict.settings.skipArabicAutoDesc}</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.skipArabicAutoCaptions}
            aria-label={dict.settings.skipArabicAutoTitle}
            className="switch-btn"
            onClick={() =>
              onUpdateSettings({
                skipArabicAutoCaptions: !settings.skipArabicAutoCaptions,
              })
            }
          >
            <span className="switch-thumb" />
          </button>
        </div>
      </div>

      {/* 6. yt-dlp engine */}
      <div className="card settings-row">
        <div className="row-main">
          <div className="row-title">{dict.settings.ytdlpTitle}</div>
          <div className="row-meta">
            {interpolate(dict.settings.ytdlpDesc, { ver: settings.ytdlpVersion })}
          </div>
        </div>
        <div className="settings-control">
          <button
            type="button"
            className="btn-ghost btn-ghost-accent"
            disabled={ytdlpUpdating}
            onClick={onUpdateYtdlp}
          >
            <RefreshCw size={14} />
            <span>
              {ytdlpUpdating ? dict.settings.updating : dict.settings.updateNow}
            </span>
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={ytdlpUpdating}
            onClick={onRedownloadYtdlp}
          >
            <RotateCcw size={14} />
            <span>{dict.settings.redownloadBtn}</span>
          </button>
        </div>
      </div>

      {/* 7. Queue concurrency & Clipboard watcher */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="settings-row">
          <div className="row-main">
            <div className="row-title">{dict.settings.parallelTitle}</div>
            <div className="row-meta">{dict.settings.parallelDesc}</div>
          </div>
          <select
            className="field-select tabular"
            value={settings.maxParallelDownloads}
            onChange={(e) =>
              onUpdateSettings({ maxParallelDownloads: Number(e.target.value) })
            }
            aria-label={dict.settings.parallelTitle}
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>

        <div className="settings-row">
          <div className="row-main">
            <div className="row-title">{dict.settings.clipboardTitle}</div>
            <div className="row-meta">{dict.settings.clipboardDesc}</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.clipboardWatcher}
            aria-label={dict.settings.clipboardTitle}
            className="switch-btn"
            onClick={() =>
              onUpdateSettings({ clipboardWatcher: !settings.clipboardWatcher })
            }
          >
            <span className="switch-thumb" />
          </button>
        </div>
      </div>

      {/* 8. Language & Appearance */}
      <div className="card settings-row">
        <div className="row-main">
          <div className="row-title">{dict.settings.appearanceTitle}</div>
          <div className="row-meta">{dict.settings.appearanceDesc}</div>
        </div>
        <div className="settings-control">
          <select
            className="field-select"
            value={settings.language}
            onChange={(e) =>
              onUpdateSettings({ language: e.target.value as LanguageCode })
            }
            aria-label="Language"
          >
            <option value="ar">العربية (RTL)</option>
            <option value="en">English (LTR)</option>
          </select>
          <select
            className="field-select"
            value={settings.theme}
            onChange={(e) =>
              onUpdateSettings({ theme: e.target.value as ThemeMode })
            }
            aria-label="Theme"
          >
            <option value="dark">{dict.settings.themeDark}</option>
            <option value="light">{dict.settings.themeLight}</option>
            <option value="system">{dict.settings.themeSystem}</option>
          </select>
        </div>
      </div>

      <footer
        style={{
          marginTop: 4,
          paddingTop: 12,
          borderTop: '1px solid var(--border-default)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          fontSize: 12,
          color: 'var(--text-muted)',
        }}
      >
        <span>{dict.sidebar.developedBy}</span>
        <span className="ltr-isolate">OurTube · MIT License · © 2026 Youssif Ebrahim</span>
      </footer>

      <ModalDialog
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        title={dict.settings.aboutTitle}
        closeLabel={dict.spotify.close}
        footer={
          <button
            type="button"
            className="btn-primary"
            onClick={() => setAboutOpen(false)}
          >
            {dict.spotify.close}
          </button>
        }
      >
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
          {dict.settings.aboutDesc}
        </p>
        <div className="card" style={{ paddingBlock: 10, borderColor: 'var(--accent-border)' }}>
          <div style={{ fontWeight: 700, fontSize: 13.5 }}>
            {dict.settings.developedByTitle}:{' '}
            <span style={{ color: 'var(--accent)' }}>Youssif Ebrahim</span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
            {dict.settings.developedByDesc}
          </div>
        </div>
        <div style={{ fontWeight: 700, fontSize: 14, marginTop: 4 }}>
          {dict.settings.licensesHeading}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {[
            ['OurTube', 'MIT License · Developed by Youssif Ebrahim · Tauri 2 + React + Web'],
            ['yt-dlp', 'The Unlicense · Self-updated in AppData'],
            ['FFmpeg', 'LGPL v2.1+ · Stream muxing, audio transcoding & ID3 tags'],
            ['whisper.cpp', 'MIT License · Local Arabic & English speech-to-text'],
          ].map(([name, desc]) => (
            <div key={name} className="card" style={{ paddingBlock: 10 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>{name}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{desc}</div>
            </div>
          ))}
        </div>
      </ModalDialog>
    </div>
  );
}
