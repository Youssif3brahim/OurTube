import { useMemo, useState } from 'react';
import { ArrowRight, CheckSquare, FileText, Info, Search, Square } from 'lucide-react';
import { interpolate, type Dictionary } from '../i18n/translations';
import { formatSizeMb, renderFilenameTemplate } from '../lib/formatters';
import type {
  MediaItem,
  MediaMode,
  ResolvedCollection,
  SubtitleMode,
  VideoContainer,
  VideoQuality,
} from '../types/ourtube';
import { MediaThumb } from '../components/MediaThumb';
import { ModalDialog } from '../components/ModalDialog';

interface PreviewScreenProps {
  collection: ResolvedCollection;
  mode: MediaMode;
  onModeChange: (m: MediaMode) => void;
  quality: VideoQuality;
  onQualityChange: (q: VideoQuality) => void;
  videoContainer: VideoContainer;
  subtitleMode: SubtitleMode;
  onSubtitleModeChange: (s: SubtitleMode) => void;
  includeTranscript: boolean;
  onIncludeTranscriptChange: (v: boolean) => void;
  namingTemplate: string;
  onBack: () => void;
  onDownload: (selectedItems: MediaItem[]) => void;
  dict: Dictionary;
}

export function PreviewScreen({
  collection,
  mode,
  onModeChange,
  quality,
  onQualityChange,
  videoContainer,
  subtitleMode,
  onSubtitleModeChange,
  includeTranscript,
  onIncludeTranscriptChange,
  namingTemplate,
  onBack,
  onDownload,
  dict,
}: PreviewScreenProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(collection.items.filter((i) => i.available).map((i) => i.id)),
  );
  const [perItemQualities, setPerItemQualities] = useState<Record<string, VideoQuality>>({});
  const [filterText, setFilterText] = useState('');
  const [skippedModalOpen, setSkippedModalOpen] = useState(false);

  const availableItems = useMemo(
    () => collection.items.filter((i) => i.available),
    [collection.items],
  );
  const unavailableItems = useMemo(
    () => collection.items.filter((i) => !i.available),
    [collection.items],
  );

  // Spec: "Only qualities actually available for the video are shown."
  const availableQualities = useMemo(() => {
    const order: VideoQuality[] = ['2160p', '1440p', '1080p', '720p', '480p', '360p'];
    const set = new Set<VideoQuality>();
    for (const item of availableItems) {
      for (const q of item.availableQualities) set.add(q);
    }
    return order.filter((q) => set.has(q));
  }, [availableItems]);

  const filteredItems = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return collection.items;
    return collection.items.filter((i) => i.title.toLowerCase().includes(q));
  }, [collection.items, filterText]);

  const selectedItems = useMemo(
    () =>
      availableItems
        .filter((i) => selectedIds.has(i.id))
        .map((i) => ({ ...i, selectedQuality: perItemQualities[i.id] })),
    [availableItems, selectedIds, perItemQualities],
  );

  const estimatedMb = useMemo(() => {
    return selectedItems.reduce((sum, item) => {
      if (mode === 'transcript') return sum + 0.15;
      if (mode === 'audio') return sum + item.estimatedSizeMb * 0.08;
      const chosen = item.selectedQuality || quality;
      const mult =
        chosen === '2160p'
          ? 2.2
          : chosen === '1440p'
            ? 1.5
            : chosen === '720p'
              ? 0.6
              : chosen === '480p'
                ? 0.35
                : chosen === '360p'
                  ? 0.22
                  : 1;
      return sum + item.estimatedSizeMb * mult;
    }, 0);
  }, [selectedItems, mode, quality]);

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => setSelectedIds(new Set(availableItems.map((i) => i.id)));
  const selectNone = () => setSelectedIds(new Set());

  const firstItem = selectedItems[0] ?? availableItems[0];
  const sampleFilename = firstItem
    ? renderFilenameTemplate(
        namingTemplate,
        {
          artist: firstItem.artist || collection.channelOrAuthor,
          title: firstItem.title,
          index: firstItem.index,
          channel: collection.channelOrAuthor,
        },
        mode === 'audio' ? 'mp3' : mode === 'transcript' ? 'md' : videoContainer,
      )
    : '';

  return (
    <div className="screen-container">
      <div className="screen-header">
        <div className="screen-title-group">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="btn-ghost" onClick={onBack}>
              <ArrowRight size={15} />
              <span>{dict.preview.back}</span>
            </button>
            <span className="pill-subtle">{dict.providers[collection.provider]}</span>
          </div>
          <h1 className="screen-title">{collection.title}</h1>
          <p className="screen-subtitle">
            {collection.isPlaylist ? dict.preview.playlistTag : dict.preview.singleTag} ·{' '}
            {collection.totalCount} · {collection.totalDurationLabel} ·{' '}
            {collection.channelOrAuthor}
          </p>
        </div>

        <button
          type="button"
          className="btn-primary"
          disabled={selectedItems.length === 0}
          onClick={() => onDownload(selectedItems)}
        >
          {interpolate(dict.preview.downloadCount, { count: selectedItems.length })}
        </button>
      </div>

      <div className="pill-row">
        <button
          type="button"
          className={`pill ${mode === 'video' ? 'is-selected' : ''}`}
          onClick={() => onModeChange('video')}
        >
          {dict.preview.modeVideo} ({videoContainer.toUpperCase()})
        </button>
        <button
          type="button"
          className={`pill ${mode === 'audio' ? 'is-selected' : ''}`}
          onClick={() => onModeChange('audio')}
        >
          {dict.preview.modeAudio}
        </button>
        <button
          type="button"
          className={`pill ${mode === 'transcript' ? 'is-selected' : ''}`}
          onClick={() => onModeChange('transcript')}
        >
          {dict.preview.modeTranscript}
        </button>

        {mode === 'video' &&
          availableQualities.map((q) => (
            <button
              key={q}
              type="button"
              className={`pill ${quality === q || (quality === 'best' && q === '1080p') ? 'is-selected' : ''}`}
              onClick={() => onQualityChange(q)}
            >
              {q}
            </button>
          ))}

        {mode !== 'transcript' && (
          <>
            <button
              type="button"
              className={`pill ${subtitleMode === 'embed_ar' ? 'is-selected' : ''}`}
              onClick={() =>
                onSubtitleModeChange(subtitleMode === 'embed_ar' ? 'none' : 'embed_ar')
              }
            >
              {dict.preview.subArabic}
            </button>
            <button
              type="button"
              className={`pill ${includeTranscript ? 'is-selected' : ''}`}
              onClick={() => onIncludeTranscriptChange(!includeTranscript)}
            >
              <FileText size={14} />
              <span>{dict.preview.aiTranscript}</span>
            </button>
          </>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          fontSize: 13,
          color: 'var(--text-muted)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="tabular">
            {interpolate(dict.preview.selectedCount, {
              selected: selectedItems.length,
              total: collection.items.length,
            })}
          </span>
          <button type="button" className="btn-ghost" onClick={selectAll}>
            <CheckSquare size={14} />
            <span>{dict.preview.selectAll}</span>
          </button>
          <button type="button" className="btn-ghost" onClick={selectNone}>
            <Square size={14} />
            <span>{dict.preview.selectNone}</span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="tabular">
            {interpolate(dict.preview.estimatedSize, { size: formatSizeMb(estimatedMb) })}
          </span>
          {unavailableItems.length > 0 && (
            <button
              type="button"
              className="pill-warn"
              onClick={() => setSkippedModalOpen(true)}
            >
              <Info size={13} />
              <span>
                {interpolate(dict.preview.skippedCount, {
                  skipped: unavailableItems.length,
                })}
              </span>
            </button>
          )}
        </div>
      </div>

      {collection.items.length > 4 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div className="input-box" style={{ minBlockSize: 40, padding: '2px 12px', flex: '1 1 240px' }}>
            <Search size={15} style={{ color: 'var(--text-muted)' }} />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder={dict.preview.filterPlaceholder}
              aria-label={dict.preview.filterPlaceholder}
            />
          </div>
          {sampleFilename && (
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {interpolate(dict.preview.namingPreview, { example: '' })}
              <span className="mono ltr-isolate" style={{ color: 'var(--text-secondary)' }}>
                {collection.isPlaylist ? `01 - ${sampleFilename}` : sampleFilename}
              </span>
            </div>
          )}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {filteredItems.map((item) => {
          const isSelected = selectedIds.has(item.id);
          const itemQ = perItemQualities[item.id] ?? '';
          return (
            <div
              key={item.id}
              className={`card media-row ${item.available ? 'card-interactive' : 'card-dimmed'}`}
            >
              {item.available ? (
                <input
                  type="checkbox"
                  className="ot-checkbox"
                  checked={isSelected}
                  onChange={() => toggleItem(item.id)}
                  aria-label={item.title}
                />
              ) : (
                <span style={{ inlineSize: 18 }} />
              )}

              <div className="row-index tabular">
                {String(item.index).padStart(2, '0')}
              </div>

              <MediaThumb
                kind={mode === 'audio' ? 'audio' : mode === 'transcript' ? 'transcript' : 'video'}
                unavailable={!item.available}
                durationLabel={item.durationLabel}
                thumbnailUrl={item.thumbnailUrl}
              />

              <div className="row-main">
                <div className="row-title">{item.title}</div>
                <div className="row-meta">
                  {item.available ? (
                    <>
                      <span className="tabular">{item.durationLabel}</span>
                      <span>·</span>
                      <span>{perItemQualities[item.id] || (quality === 'best' ? '1080p' : quality)}</span>
                      <span>·</span>
                      <span className="tabular">{formatSizeMb(item.estimatedSizeMb)}</span>
                    </>
                  ) : (
                    <span style={{ color: 'var(--warn)' }}>{item.unavailableReason}</span>
                  )}
                </div>
              </div>

              <div className="row-actions">
                {item.available && mode === 'video' && (
                  <select
                    className="field-select"
                    style={{ padding: '4px 8px', fontSize: 12 }}
                    aria-label={dict.preview.perItemQuality}
                    value={itemQ}
                    onChange={(e) => {
                      const val = e.target.value as VideoQuality | '';
                      setPerItemQualities((prev) => {
                        const next = { ...prev };
                        if (!val) delete next[item.id];
                        else next[item.id] = val;
                        return next;
                      });
                    }}
                  >
                    <option value="">
                      {interpolate(dict.preview.defaultQuality, {
                        q: quality === 'best' ? '1080p' : quality,
                      })}
                    </option>
                    {item.availableQualities.map((q) => (
                      <option key={q} value={q}>
                        {q}
                      </option>
                    ))}
                  </select>
                )}

                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: item.available
                      ? isSelected
                        ? 'var(--accent)'
                        : 'var(--text-muted)'
                      : 'var(--text-muted)',
                  }}
                >
                  {item.available
                    ? isSelected
                      ? dict.preview.selectedBadge
                      : ''
                    : dict.preview.willSkipBadge}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <ModalDialog
        open={skippedModalOpen}
        onClose={() => setSkippedModalOpen(false)}
        title={dict.preview.skippedReportTitle}
        footer={
          <button
            type="button"
            className="btn-primary"
            onClick={() => setSkippedModalOpen(false)}
          >
            {dict.spotify.close}
          </button>
        }
      >
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
          {dict.preview.skippedReportDesc}
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {unavailableItems.map((u) => (
            <div key={u.id} className="card card-warn media-row">
              <div className="row-index tabular">{String(u.index).padStart(2, '0')}</div>
              <div className="row-main">
                <div className="row-title">{u.title}</div>
                <div className="row-meta" style={{ color: 'var(--warn)' }}>
                  {u.unavailableReason}
                </div>
              </div>
            </div>
          ))}
        </div>
      </ModalDialog>
    </div>
  );
}
