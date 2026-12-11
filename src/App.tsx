import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { interpolate, translations } from './i18n/translations';
import {
  deleteLibraryEntry,
  detectWebApi,
  dispatchQueueAction,
  enqueueCollectionItems,
  enqueueSpotifyTracks,
  fetchLibrary,
  fetchQueue,
  fetchTranscriptFromUrl,
  fetchTranscripts,
  isTauriRuntime,
  isWebApiActive,
  loadInitialLibrary,
  loadInitialQueue,
  loadInitialTranscripts,
  loadSettings,
  openPathInOs,
  persistSettings,
  redownloadYtdlpEngine,
  resolveMediaUrl,
  runLocalWhisper,
  saveLibrarySnapshot,
  saveQueueSnapshot,
  saveTranscriptsSnapshot,
  subscribeBackendEvents,
  updateYtdlpEngine,
  type QueueActionKind,
} from './lib/backend';
import { DEFAULT_SETTINGS, SAMPLE_SPOTIFY_PLAYLIST } from './lib/mockEngine';
import type {
  AppSettings,
  LibraryEntry,
  MediaItem,
  MediaMode,
  PresetId,
  QueueItem,
  ResolvedCollection,
  ScreenId,
  SpotifyCollection,
  SpotifyTrackMatch,
  SubtitleMode,
  ToastMessage,
  TranscriptRecord,
  VideoQuality,
  WhisperLanguage,
  WhisperModel,
} from './types/ourtube';
import { Sidebar } from './components/Sidebar';
import { ToastRegion } from './components/ToastRegion';
import { HomeScreen } from './screens/HomeScreen';

const OnboardingDialog = lazy(() =>
  import('./components/OnboardingDialog').then((m) => ({
    default: m.OnboardingDialog,
  })),
);
const PreviewScreen = lazy(() =>
  import('./screens/PreviewScreen').then((m) => ({ default: m.PreviewScreen })),
);
const SpotifyReviewScreen = lazy(() =>
  import('./screens/SpotifyReviewScreen').then((m) => ({
    default: m.SpotifyReviewScreen,
  })),
);
const QueueScreen = lazy(() =>
  import('./screens/QueueScreen').then((m) => ({ default: m.QueueScreen })),
);
const LibraryScreen = lazy(() =>
  import('./screens/LibraryScreen').then((m) => ({ default: m.LibraryScreen })),
);
const TranscriptScreen = lazy(() =>
  import('./screens/TranscriptScreen').then((m) => ({
    default: m.TranscriptScreen,
  })),
);
const SettingsScreen = lazy(() =>
  import('./screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen })),
);

function ScreenLoadingFallback() {
  return (
    <div className="screen-container" aria-busy="true">
      <div className="screen-fallback-header">
        <div className="screen-fallback-bar screen-fallback-bar--title" />
        <div className="screen-fallback-bar screen-fallback-bar--subtitle" />
      </div>
      <div className="screen-fallback-card" />
      <div className="screen-fallback-card" />
    </div>
  );
}

export function App() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  const [screen, setScreen] = useState<ScreenId>('home');
  const [urlInput, setUrlInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [preset, setPreset] = useState<PresetId>('best');
  const [mode, setMode] = useState<MediaMode>('video');
  const [quality, setQuality] = useState<VideoQuality>('1080p');
  const [subtitleMode, setSubtitleMode] = useState<SubtitleMode>('none');
  const [includeTranscript, setIncludeTranscript] = useState(true);

  const [clipboardSuggestion, setClipboardSuggestion] = useState<string | null>(
    'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M',
  );

  const [resolvedCollection, setResolvedCollection] = useState<ResolvedCollection | null>(
    null,
  );
  const [spotifyCollection, setSpotifyCollection] = useState<SpotifyCollection>(
    () => structuredClone(SAMPLE_SPOTIFY_PLAYLIST),
  );

  const [queue, setQueue] = useState<QueueItem[]>(() => loadInitialQueue());
  const [library, setLibrary] = useState<LibraryEntry[]>(() => loadInitialLibrary());
  const [transcripts, setTranscripts] = useState<TranscriptRecord[]>(() =>
    loadInitialTranscripts(),
  );
  const [activeTranscriptId, setActiveTranscriptId] = useState<string>(
    () => loadInitialTranscripts()[0]?.id ?? 'tr-1',
  );

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [ytdlpUpdating, setYtdlpUpdating] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const syncedCompletedIdsRef = useRef<Set<string>>(new Set());

  const [realBackendActive, setRealBackendActive] = useState(false);

  const dict = translations[settings.language];

  const notify = useCallback((text: string, tone: 'accent' | 'warn' = 'accent') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  // Load persisted settings and real backend state on mount (Tauri or Local Web Server)
  useEffect(() => {
    let disposed = false;
    let unlistenAll = () => {};

    async function init() {
      const hasWeb = await detectWebApi();
      const hasReal = isTauriRuntime() || hasWeb;
      if (disposed) return;

      setRealBackendActive(hasReal);

      try {
        const loaded = await loadSettings();
        if (!disposed) {
          setSettings(loaded);
          setPreset(loaded.defaultPreset);
          setSettingsLoaded(true);
        }
      } catch {
        if (!disposed) setSettingsLoaded(true);
      }

      if (hasReal) {
        if (!disposed) setClipboardSuggestion(null);
        const [q, lib, tr] = await Promise.all([
          fetchQueue(),
          fetchLibrary(),
          fetchTranscripts(),
        ]);
        if (!disposed) {
          if (q) setQueue(q);
          if (lib) setLibrary(lib);
          if (tr && tr.length > 0) {
            setTranscripts(tr);
            setActiveTranscriptId(tr[0].id);
          }
        }

        unlistenAll = await subscribeBackendEvents({
          onQueueUpdated: (items) => {
            if (!disposed) setQueue(items);
          },
          onLibraryUpdated: (entries) => {
            if (!disposed) setLibrary(entries);
          },
          onClipboardLink: (link) => {
            if (!disposed) setClipboardSuggestion(link);
          },
        });
      }
    }

    init();

    return () => {
      disposed = true;
      unlistenAll();
    };
  }, []);

  // Sync HTML lang, dir, and data-theme with settings
  useEffect(() => {
    const html = document.documentElement;
    html.lang = settings.language;
    html.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
    html.setAttribute('data-theme', settings.theme);
  }, [settings.language, settings.theme]);

  // Persist snapshots
  useEffect(() => {
    saveQueueSnapshot(queue);
  }, [queue]);

  useEffect(() => {
    saveLibrarySnapshot(library);
  }, [library]);

  useEffect(() => {
    saveTranscriptsSnapshot(transcripts);
  }, [transcripts]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      persistSettings(next);
      return next;
    });
  }, []);

  // Sync preset selection with mode/quality defaults
  const handlePresetChange = (nextPreset: PresetId) => {
    setPreset(nextPreset);
    if (nextPreset === 'best') {
      setMode('video');
      setQuality('1080p');
    } else if (nextPreset === 'mobile_720') {
      setMode('video');
      setQuality('720p');
    } else if (nextPreset === 'mp3_320') {
      setMode('audio');
      updateSettings({ audioFormat: 'mp3_320' });
    } else if (nextPreset === 'flac') {
      setMode('audio');
      updateSettings({ audioFormat: 'flac' });
    } else if (nextPreset === 'transcript_only') {
      setMode('transcript');
    }
  };

  // Scroll workspace back to top on screen navigation
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [screen]);

  // Simulated background queue progression (preview-only when no real backend exists)
  useEffect(() => {
    if (realBackendActive || isTauriRuntime() || isWebApiActive()) return;
    const timer = window.setInterval(() => {
      setQueue((prev) => {
        const hasDownloading = prev.some((q) => q.status === 'downloading');
        const hasQueued = prev.some((q) => q.status === 'queued');
        if (!hasDownloading && !hasQueued) return prev;

        let activeSlots = prev.filter((q) => q.status === 'downloading').length;

        return prev.map((item) => {
          if (item.status === 'downloading') {
            const step = item.mediaKind === 'audio' ? 6.5 : 3.2;
            const nextProg = Math.min(100, item.progress + step);
            if (nextProg >= 100) {
              return {
                ...item,
                status: 'completed',
                progress: 100,
                speedMbps: 0,
                etaLabel: '00:00',
                subtitle: `${item.formatLabel} · ${item.sizeLabel === '--' ? '142 MB' : item.sizeLabel}`,
                sizeLabel: item.sizeLabel === '--' ? '142 MB' : item.sizeLabel,
                outputPath: `${settings.downloadFolder}\\${item.title}.${item.mediaKind === 'audio' ? 'mp3' : 'mp4'}`,
              };
            }
            const remaining = Math.max(1, Math.round((100 - nextProg) * 0.45));
            return {
              ...item,
              progress: nextProg,
              etaLabel: `00:${String(remaining).padStart(2, '0')}`,
            };
          }
          if (item.status === 'queued' && activeSlots < settings.maxParallelDownloads) {
            activeSlots += 1;
            return {
              ...item,
              status: 'downloading' as const,
              progress: 4,
              speedMbps: 4.1,
              etaLabel: '00:42',
              subtitle: item.formatLabel,
            };
          }
          return item;
        });
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [settings.downloadFolder, settings.maxParallelDownloads]);

  // Purely sync newly completed queue items into Library in preview mode
  useEffect(() => {
    if (realBackendActive || isTauriRuntime() || isWebApiActive()) return;
    const completedToSync = queue.filter(
      (q) => q.status === 'completed' && !syncedCompletedIdsRef.current.has(q.id),
    );
    if (completedToSync.length === 0) return;

    for (const done of completedToSync) {
      syncedCompletedIdsRef.current.add(done.id);
    }

    setLibrary((libPrev) => {
      const existingIds = new Set(libPrev.map((e) => e.id));
      const added: LibraryEntry[] = completedToSync
        .filter((done) => !existingIds.has(`lib-${done.id}`))
        .map((done) => ({
          id: `lib-${done.id}`,
          title: done.title,
          subtitle: `${done.formatLabel} · ${done.sizeLabel}`,
          provider: done.provider,
          mediaKind: done.mediaKind,
          formatLabel: done.formatLabel,
          sizeLabel: done.sizeLabel,
          completedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
          filePath: done.outputPath || `${settings.downloadFolder}\\${done.title}`,
          folderPath: settings.downloadFolder,
          sourceUrl: done.sourceUrl,
          transcriptId: done.transcriptId,
        }));
      if (added.length === 0) return libPrev;
      return [...added, ...libPrev];
    });
  }, [queue, settings.downloadFolder]);

  const handleAnalyze = async (overrideUrl?: string) => {
    const target = (overrideUrl ?? urlInput).trim();
    if (!target) {
      notify(dict.toasts.urlRequired, 'warn');
      return;
    }
    setAnalyzing(true);
    try {
      const result = await resolveMediaUrl(target);
      if (result.kind === 'spotify' && result.spotify) {
        setSpotifyCollection(result.spotify);
        setScreen('spotify');
      } else if (result.collection) {
        setResolvedCollection(result.collection);
        if (preset === 'transcript_only') {
          setMode('transcript');
        }
        setScreen('preview');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'warn');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAcceptClipboard = () => {
    if (!clipboardSuggestion) return;
    setUrlInput(clipboardSuggestion);
    setClipboardSuggestion(null);
    handleAnalyze(clipboardSuggestion);
  };

  const handleDownloadCollection = async (selectedItems: MediaItem[]) => {
    if (!resolvedCollection || selectedItems.length === 0) return;

    if (mode === 'transcript') {
      const first = selectedItems[0];
      if (realBackendActive) {
        try {
          const fetched = await fetchTranscriptFromUrl(first.url, first.title);
          if (fetched) {
            setTranscripts((prev) => [fetched, ...prev]);
            setActiveTranscriptId(fetched.id);
            setScreen('transcript');
            notify(dict.toasts.queuedAdded.replace('{count}', '1'));
            return;
          }
        } catch (err) {
          notify(err instanceof Error ? err.message : String(err), 'warn');
          return;
        }
      }
      if (first.hasCaptions === false) {
        const newTr = await runLocalWhisper(
          first.title,
          first.url,
          settings.whisperModel,
          settings.whisperLanguage,
        );
        setTranscripts((prev) => [newTr, ...prev]);
        setActiveTranscriptId(newTr.id);
        setScreen('transcript');
        notify(dict.toasts.whisperDone);
        return;
      }
      setScreen('transcript');
      notify(dict.toasts.queuedAdded.replace('{count}', String(selectedItems.length)));
      return;
    }

    try {
      const added = await enqueueCollectionItems(resolvedCollection, selectedItems, {
        preset,
        mode,
        quality,
        videoContainer: settings.videoContainer,
        audioFormat: settings.audioFormat,
        subtitleMode,
        includeTranscript,
        namingTemplate: settings.namingTemplate,
        cookiesBrowser: settings.cookiesBrowser,
      });

      setQueue((prev) => [...added, ...prev]);
      setScreen('queue');
      notify(interpolate(dict.toasts.queuedAdded, { count: added.length }));
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'warn');
    }
  };

  const handleUpdateSpotifyTrack = (
    trackId: string,
    updated: Partial<SpotifyTrackMatch>,
  ) => {
    setSpotifyCollection((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) => (t.id === trackId ? { ...t, ...updated } : t)),
    }));
  };

  const handleDownloadSpotify = async () => {
    try {
      const added = await enqueueSpotifyTracks(
        spotifyCollection,
        spotifyCollection.tracks,
        settings.audioFormat.replace('_', ' ').toUpperCase(),
      );
      setQueue((prev) => [...added, ...prev]);
      setScreen('queue');
      notify(interpolate(dict.toasts.queuedAdded, { count: added.length }));
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'warn');
    }
  };

  const handleOpenFile = async (path: string, title: string) => {
    await openPathInOs(path);
    notify(interpolate(dict.toasts.openedFile, { name: title }));
  };

  const handleOpenFolder = async (folderPath: string) => {
    await openPathInOs(folderPath);
    notify(interpolate(dict.toasts.openedFolder, { path: folderPath }));
  };

  const handleOpenTranscript = (transcriptId: string) => {
    setActiveTranscriptId(transcriptId);
    setScreen('transcript');
  };

  const handleRunWhisper = async (
    title: string,
    url: string,
    model: WhisperModel,
    lang: WhisperLanguage,
  ) => {
    const created = await runLocalWhisper(title, url, model, lang);
    setTranscripts((prev) => [created, ...prev]);
    setActiveTranscriptId(created.id);
    notify(dict.toasts.whisperDone);
  };

  const handleUpdateYtdlp = async () => {
    setYtdlpUpdating(true);
    try {
      const ver = await updateYtdlpEngine();
      updateSettings({ ytdlpVersion: ver });
      notify(dict.toasts.ytdlpUpdated);
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'warn');
    } finally {
      setYtdlpUpdating(false);
    }
  };

  const handleRedownloadYtdlp = async () => {
    setYtdlpUpdating(true);
    try {
      const ver = await redownloadYtdlpEngine();
      updateSettings({ ytdlpVersion: ver });
      notify(dict.toasts.ytdlpRedownloaded);
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'warn');
    } finally {
      setYtdlpUpdating(false);
    }
  };

  const handleQueueCommand = async (action: QueueActionKind, id?: string) => {
    if (realBackendActive || isTauriRuntime() || isWebApiActive()) {
      const updated = await dispatchQueueAction(action, id);
      if (updated) {
        setQueue(updated);
        return;
      }
    }

    setQueue((prev) => {
      switch (action) {
        case 'pause':
          return prev.map((q) =>
            q.id === id ? { ...q, status: 'paused', speedMbps: 0 } : q,
          );
        case 'resume':
          return prev.map((q) =>
            q.id === id ? { ...q, status: 'queued', speedMbps: 0 } : q,
          );
        case 'cancel':
          return prev.map((q) =>
            q.id === id ? { ...q, status: 'cancelled', speedMbps: 0 } : q,
          );
        case 'retry':
          return prev.map((q) =>
            q.id === id
              ? {
                  ...q,
                  status: 'queued',
                  progress: 0,
                  subtitle: q.formatLabel,
                  sizeLabel: q.sizeLabel === '--' ? '142 MB' : q.sizeLabel,
                  retryCount: Math.min(q.maxRetries, q.retryCount + 1),
                  errorMessage: undefined,
                }
              : q,
          );
        case 'pause_all':
          return prev.map((q) =>
            q.status === 'downloading' || q.status === 'queued'
              ? { ...q, status: 'paused', speedMbps: 0 }
              : q,
          );
        case 'resume_all':
          return prev.map((q) => (q.status === 'paused' ? { ...q, status: 'queued' } : q));
        case 'clear_completed':
          return prev.filter((q) => q.status !== 'completed');
      }
    });
  };

  const activeDownloadsCount = useMemo(
    () =>
      queue.filter((q) => q.status === 'downloading' || q.status === 'queued').length,
    [queue],
  );

  return (
    <div className="app-shell">
      <Sidebar
        activeScreen={screen}
        onNavigate={setScreen}
        activeDownloadsCount={activeDownloadsCount}
        language={settings.language}
        onToggleLanguage={() =>
          updateSettings({ language: settings.language === 'ar' ? 'en' : 'ar' })
        }
        theme={settings.theme}
        onToggleTheme={() =>
          updateSettings({ theme: settings.theme === 'light' ? 'dark' : 'light' })
        }
        ytdlpUpdating={ytdlpUpdating}
        dict={dict}
      />

      <main ref={mainRef} className="main-workspace scroller">
        {screen === 'home' && (
          <HomeScreen
            url={urlInput}
            onUrlChange={setUrlInput}
            preset={preset}
            onPresetChange={handlePresetChange}
            videoContainer={settings.videoContainer}
            onVideoContainerChange={(videoContainer) =>
              updateSettings({ videoContainer })
            }
            audioFormat={settings.audioFormat}
            onAudioFormatChange={(audioFormat) => updateSettings({ audioFormat })}
            subtitleMode={subtitleMode}
            onSubtitleModeChange={setSubtitleMode}
            cookiesBrowser={settings.cookiesBrowser}
            onCookiesBrowserChange={(cookiesBrowser) =>
              updateSettings({ cookiesBrowser })
            }
            namingTemplate={settings.namingTemplate}
            onNamingTemplateChange={(namingTemplate) =>
              updateSettings({ namingTemplate })
            }
            analyzing={analyzing}
            onAnalyze={handleAnalyze}
            clipboardSuggestion={clipboardSuggestion}
            onAcceptClipboard={handleAcceptClipboard}
            onDismissClipboard={() => setClipboardSuggestion(null)}
            recentDownloads={library}
            onOpenLibrary={() => setScreen('library')}
            onOpenTranscript={handleOpenTranscript}
            onOpenFolder={handleOpenFolder}
            onNotify={notify}
            settings={settings}
            dict={dict}
          />
        )}

        {screen !== 'home' && (
          <Suspense fallback={<ScreenLoadingFallback />}>
            {screen === 'preview' && resolvedCollection && (
              <PreviewScreen
                collection={resolvedCollection}
                mode={mode}
                onModeChange={setMode}
                quality={quality}
                onQualityChange={setQuality}
                videoContainer={settings.videoContainer}
                subtitleMode={subtitleMode}
                onSubtitleModeChange={setSubtitleMode}
                includeTranscript={includeTranscript}
                onIncludeTranscriptChange={setIncludeTranscript}
                namingTemplate={settings.namingTemplate}
                onBack={() => setScreen('home')}
                onDownload={handleDownloadCollection}
                dict={dict}
              />
            )}

            {screen === 'spotify' && (
              <SpotifyReviewScreen
                collection={spotifyCollection}
                onUpdateTrack={handleUpdateSpotifyTrack}
                onBack={() => setScreen('home')}
                onDownload={handleDownloadSpotify}
                dict={dict}
              />
            )}

            {screen === 'queue' && (
              <QueueScreen
                items={queue}
                onPauseItem={(id) => handleQueueCommand('pause', id)}
                onResumeItem={(id) => handleQueueCommand('resume', id)}
                onCancelItem={(id) => handleQueueCommand('cancel', id)}
                onRetryItem={(id) => handleQueueCommand('retry', id)}
                onPauseAll={() => handleQueueCommand('pause_all')}
                onResumeAll={() => handleQueueCommand('resume_all')}
                onClearCompleted={() => handleQueueCommand('clear_completed')}
                onOpenSettingsCookies={() => setScreen('settings')}
                onOpenTranscript={handleOpenTranscript}
                onOpenFile={handleOpenFile}
                dict={dict}
              />
            )}

            {screen === 'library' && (
              <LibraryScreen
                entries={library}
                onOpenFile={handleOpenFile}
                onOpenFolder={handleOpenFolder}
                onOpenTranscript={handleOpenTranscript}
                onCopyUrl={async (u) => {
                  try {
                    await navigator.clipboard.writeText(u);
                  } catch {
                    // Ignore clipboard denial
                  }
                  notify(dict.toasts.copiedClipboard);
                }}
                onRemoveEntry={(id) => {
                  deleteLibraryEntry(id);
                  setLibrary((prev) => prev.filter((e) => e.id !== id));
                }}
                dict={dict}
              />
            )}

            {screen === 'transcript' && (
              <TranscriptScreen
                records={transcripts}
                activeTranscriptId={activeTranscriptId}
                onSelectTranscript={setActiveTranscriptId}
                defaultWhisperModel={settings.whisperModel}
                defaultWhisperLang={settings.whisperLanguage}
                onRunWhisper={handleRunWhisper}
                onNotify={notify}
                dict={dict}
              />
            )}

            {screen === 'settings' && (
              <SettingsScreen
                settings={settings}
                onUpdateSettings={updateSettings}
                ytdlpUpdating={ytdlpUpdating}
                onUpdateYtdlp={handleUpdateYtdlp}
                onRedownloadYtdlp={handleRedownloadYtdlp}
                onOpenOnboarding={() => setOnboardingOpen(true)}
                onNotify={notify}
                dict={dict}
              />
            )}
          </Suspense>
        )}
      </main>

      {settingsLoaded && (onboardingOpen || !settings.onboardingCompleted) && (
        <Suspense fallback={null}>
          <OnboardingDialog
            open={onboardingOpen || !settings.onboardingCompleted}
            onClose={() => setOnboardingOpen(false)}
            settings={settings}
            onUpdateSettings={updateSettings}
            dict={dict}
          />
        </Suspense>
      )}

      <ToastRegion
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        regionLabel={dict.toasts.notificationsRegion}
        closeLabel={dict.toasts.close}
      />
    </div>
  );
}

export default App;
