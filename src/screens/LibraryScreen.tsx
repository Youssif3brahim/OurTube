import { useMemo, useState } from 'react';
import { Copy, ExternalLink, FileText, FolderOpen, Search, Trash2 } from 'lucide-react';
import type { Dictionary } from '../i18n/translations';
import type { LibraryEntry } from '../types/ourtube';
import { MediaThumb } from '../components/MediaThumb';

interface LibraryScreenProps {
  entries: LibraryEntry[];
  onOpenFile: (filePath: string, title: string) => void;
  onOpenFolder: (folderPath: string) => void;
  onOpenTranscript: (transcriptId: string) => void;
  onCopyUrl: (url: string) => void;
  onRemoveEntry: (id: string) => void;
  dict: Dictionary;
}

type LibraryFilter = 'all' | 'video' | 'audio' | 'playlist' | 'transcript';
type SortMode = 'newest' | 'title';

export function LibraryScreen({
  entries,
  onOpenFile,
  onOpenFolder,
  onOpenTranscript,
  onCopyUrl,
  onRemoveEntry,
  dict,
}: LibraryScreenProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [sort, setSort] = useState<SortMode>('newest');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = entries.filter((entry) => {
      if (filter === 'video' && entry.mediaKind !== 'video') return false;
      if (filter === 'audio' && entry.mediaKind !== 'audio') return false;
      if (filter === 'transcript' && !entry.transcriptId && entry.mediaKind !== 'transcript') {
        return false;
      }
      if (filter === 'playlist' && !entry.playlistName) return false;

      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.subtitle.toLowerCase().includes(q) ||
        entry.formatLabel.toLowerCase().includes(q) ||
        (entry.playlistName?.toLowerCase().includes(q) ?? false)
      );
    });

    if (sort === 'title') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    return list;
  }, [entries, filter, query, sort]);

  return (
    <div className="screen-container">
      <div className="screen-header">
        <div className="screen-title-group">
          <h1 className="screen-title">{dict.library.title}</h1>
          <p className="screen-subtitle">{dict.library.subtitle}</p>
        </div>
        <span className="pill-subtle tabular">{entries.length}</span>
      </div>

      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="input-box" style={{ flex: '1 1 260px', minBlockSize: 42 }}>
          <Search size={15} style={{ color: 'var(--text-muted)' }} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={dict.library.searchPlaceholder}
            aria-label={dict.library.searchPlaceholder}
          />
        </div>
        <select
          className="field-select"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortMode)}
          aria-label="Sort"
        >
          <option value="newest">{dict.library.sortNewest}</option>
          <option value="title">{dict.library.sortTitle}</option>
        </select>
      </div>

      <div className="pill-row">
        {(
          [
            ['all', dict.library.filterAll],
            ['video', dict.library.filterVideo],
            ['audio', dict.library.filterAudio],
            ['playlist', dict.library.filterPlaylist],
            ['transcript', dict.library.filterTranscript],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`pill ${filter === id ? 'is-selected' : ''}`}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="card empty-state">
          <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)' }}>
            {dict.library.emptyTitle}
          </div>
          <div style={{ fontSize: 13 }}>{dict.library.emptyDesc}</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.map((entry) => (
            <div key={entry.id} className="card card-interactive media-row">
              <MediaThumb kind={entry.mediaKind} thumbnailUrl={entry.thumbnailUrl} />
              <div className="row-main">
                <div className="row-title">{entry.title}</div>
                <div className="row-meta">
                  <span>{entry.subtitle}</span>
                  <span>·</span>
                  <span className="tabular">{entry.completedAt}</span>
                  {entry.playlistName && (
                    <span className="pill-subtle" style={{ padding: '1px 7px', fontSize: 11 }}>
                      {entry.playlistName}
                    </span>
                  )}
                </div>
              </div>
              <div className="row-actions">
                {entry.transcriptId && (
                  <button
                    type="button"
                    className="btn-ghost btn-ghost-accent"
                    onClick={() => onOpenTranscript(entry.transcriptId!)}
                  >
                    <FileText size={14} />
                    <span>{dict.library.viewTranscript}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => onOpenFile(entry.filePath, entry.title)}
                  title={dict.library.openFile}
                >
                  <ExternalLink size={14} />
                  <span>{dict.library.openFile}</span>
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => onOpenFolder(entry.folderPath)}
                  title={dict.library.openFolder}
                  aria-label={dict.library.openFolder}
                >
                  <FolderOpen size={14} />
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => onCopyUrl(entry.sourceUrl)}
                  title={dict.library.copyUrl}
                  aria-label={dict.library.copyUrl}
                >
                  <Copy size={14} />
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => onRemoveEntry(entry.id)}
                  title={dict.library.remove}
                  aria-label={dict.library.remove}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
