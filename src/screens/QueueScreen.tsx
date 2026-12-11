import { useMemo, useState } from 'react';
import {
  FileText,
  FolderOpen,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { interpolate, type Dictionary } from '../i18n/translations';
import type { QueueItem } from '../types/ourtube';
import { MediaThumb } from '../components/MediaThumb';

interface QueueScreenProps {
  items: QueueItem[];
  onPauseItem: (id: string) => void;
  onResumeItem: (id: string) => void;
  onCancelItem: (id: string) => void;
  onRetryItem: (id: string) => void;
  onPauseAll: () => void;
  onResumeAll: () => void;
  onClearCompleted: () => void;
  onOpenSettingsCookies: () => void;
  onOpenTranscript: (transcriptId: string) => void;
  onOpenFile: (path: string, title: string) => void;
  dict: Dictionary;
}

type QueueFilter = 'all' | 'active' | 'completed' | 'failed';

export function QueueScreen({
  items,
  onPauseItem,
  onResumeItem,
  onCancelItem,
  onRetryItem,
  onPauseAll,
  onResumeAll,
  onClearCompleted,
  onOpenSettingsCookies,
  onOpenTranscript,
  onOpenFile,
  dict,
}: QueueScreenProps) {
  const [filter, setFilter] = useState<QueueFilter>('all');

  const counts = useMemo(() => {
    const downloading = items.filter((i) => i.status === 'downloading').length;
    const queued = items.filter((i) => i.status === 'queued').length;
    const active = items.filter(
      (i) => i.status === 'downloading' || i.status === 'queued' || i.status === 'paused',
    ).length;
    const completed = items.filter((i) => i.status === 'completed').length;
    const failed = items.filter((i) => i.status === 'failed' || i.status === 'cancelled').length;
    const totalSpeed = items
      .filter((i) => i.status === 'downloading')
      .reduce((sum, i) => sum + i.speedMbps, 0);
    return { downloading, queued, active, completed, failed, totalSpeed };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (filter === 'active') {
      return items.filter(
        (i) => i.status === 'downloading' || i.status === 'queued' || i.status === 'paused',
      );
    }
    if (filter === 'completed') {
      return items.filter((i) => i.status === 'completed');
    }
    if (filter === 'failed') {
      return items.filter((i) => i.status === 'failed' || i.status === 'cancelled');
    }
    return items;
  }, [items, filter]);

  return (
    <div className="screen-container">
      <div className="screen-header">
        <div className="screen-title-group">
          <h1 className="screen-title">{dict.queue.title}</h1>
          <p className="screen-subtitle tabular">
            {interpolate(dict.queue.activeSummary, {
              active: counts.downloading,
              queued: counts.queued,
            })}
            {counts.totalSpeed > 0 ? ` · ${counts.totalSpeed.toFixed(1)} MB/s` : ''}
          </p>
        </div>

        <div className="row-actions">
          {counts.downloading > 0 && (
            <button type="button" className="btn-secondary" onClick={onPauseAll}>
              <Pause size={14} />
              <span>{dict.queue.pauseAll}</span>
            </button>
          )}
          {items.some((i) => i.status === 'paused') && (
            <button type="button" className="btn-secondary" onClick={onResumeAll}>
              <Play size={14} />
              <span>{dict.queue.resumeAll}</span>
            </button>
          )}
          {counts.completed > 0 && (
            <button type="button" className="btn-ghost" onClick={onClearCompleted}>
              <Trash2 size={14} />
              <span>{dict.queue.clearCompleted}</span>
            </button>
          )}
        </div>
      </div>

      <div className="pill-row">
        <button
          type="button"
          className={`pill ${filter === 'all' ? 'is-selected' : ''}`}
          onClick={() => setFilter('all')}
        >
          {dict.queue.filterAll} ({items.length})
        </button>
        <button
          type="button"
          className={`pill ${filter === 'active' ? 'is-selected' : ''}`}
          onClick={() => setFilter('active')}
        >
          {dict.queue.filterActive} ({counts.active})
        </button>
        <button
          type="button"
          className={`pill ${filter === 'completed' ? 'is-selected' : ''}`}
          onClick={() => setFilter('completed')}
        >
          {dict.queue.filterCompleted} ({counts.completed})
        </button>
        <button
          type="button"
          className={`pill ${filter === 'failed' ? 'is-selected' : ''}`}
          onClick={() => setFilter('failed')}
        >
          {dict.queue.filterFailed} ({counts.failed})
        </button>
      </div>

      {filteredItems.length === 0 ? (
        <div className="card empty-state">
          <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)' }}>
            {dict.queue.emptyTitle}
          </div>
          <div style={{ fontSize: 13 }}>{dict.queue.emptyDesc}</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filteredItems.map((item) => {
            const isDownloading = item.status === 'downloading';
            const isPaused = item.status === 'paused';
            const isQueued = item.status === 'queued';
            const isFailed = item.status === 'failed';
            const isCompleted = item.status === 'completed';

            return (
              <div
                key={item.id}
                className={`card card-interactive media-row ${isFailed ? 'card-warn' : ''}`}
              >
                <MediaThumb kind={item.mediaKind} thumbnailUrl={item.thumbnailUrl} />

                <div className="row-main">
                  <div className="row-title">{item.title}</div>
                  <div className="row-meta">
                    <span style={{ color: isFailed ? 'var(--warn)' : undefined }}>
                      {isFailed && item.errorMessage ? item.errorMessage : item.subtitle}
                    </span>
                    {isFailed && item.retryCount > 0 && (
                      <span className="pill-warn" style={{ padding: '1px 7px', fontSize: 11 }}>
                        {interpolate(dict.queue.retryAttempt, {
                          n: item.retryCount,
                          max: item.maxRetries,
                        })}
                      </span>
                    )}
                  </div>
                </div>

                {(isDownloading || isPaused) && (
                  <div className="queue-progress-col">
                    <progress
                      className={`ot-progress ${isPaused ? 'is-paused' : ''}`}
                      value={item.progress}
                      max={100}
                      aria-label={item.title}
                    />
                    <div className="queue-progress-stats tabular">
                      <span>
                        {Math.round(item.progress)}% ·{' '}
                        {isPaused ? dict.queue.paused : `${item.speedMbps.toFixed(1)} MB/s`}
                      </span>
                      <span>{item.etaLabel}</span>
                    </div>
                  </div>
                )}

                <div className="row-actions">
                  {isDownloading && (
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => onPauseItem(item.id)}
                      title={dict.queue.pause}
                    >
                      <Pause size={14} />
                      <span>{dict.queue.pause}</span>
                    </button>
                  )}

                  {isPaused && (
                    <button
                      type="button"
                      className="btn-ghost btn-ghost-accent"
                      onClick={() => onResumeItem(item.id)}
                    >
                      <Play size={14} />
                      <span>{dict.queue.resume}</span>
                    </button>
                  )}

                  {isQueued && (
                    <>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {dict.queue.waiting}
                      </span>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => onPauseItem(item.id)}
                        title={dict.queue.pause}
                      >
                        <Pause size={14} />
                      </button>
                    </>
                  )}

                  {(isDownloading || isPaused || isQueued) && (
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => onCancelItem(item.id)}
                      title={dict.queue.cancel}
                      aria-label={dict.queue.cancel}
                    >
                      <X size={15} />
                    </button>
                  )}

                  {isFailed && (
                    <>
                      {item.requiresCookies && (
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={onOpenSettingsCookies}
                        >
                          <Settings size={14} />
                          <span>{dict.queue.fixCookies}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-ghost btn-ghost-accent"
                        onClick={() => onRetryItem(item.id)}
                      >
                        <RotateCcw size={14} />
                        <span>{dict.queue.retry}</span>
                      </button>
                    </>
                  )}

                  {isCompleted && (
                    <>
                      {item.transcriptId && (
                        <button
                          type="button"
                          className="btn-ghost btn-ghost-accent"
                          onClick={() => onOpenTranscript(item.transcriptId!)}
                        >
                          <FileText size={14} />
                          <span>{dict.queue.openTranscript}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-ghost btn-ghost-accent"
                        onClick={() => onOpenFile(item.outputPath || item.title, item.title)}
                      >
                        <FolderOpen size={14} />
                        <span>{dict.queue.openFile}</span>
                      </button>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)' }}>
                        {dict.queue.completed}
                      </span>
                    </>
                  )}

                  {item.status === 'cancelled' && (
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {dict.queue.cancelled}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
