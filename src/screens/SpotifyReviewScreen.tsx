import { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Info, RefreshCw } from 'lucide-react';
import { interpolate, type Dictionary } from '../i18n/translations';
import type {
  SpotifyCandidate,
  SpotifyCollection,
  SpotifyTrackMatch,
} from '../types/ourtube';
import { ModalDialog } from '../components/ModalDialog';

interface SpotifyReviewScreenProps {
  collection: SpotifyCollection;
  onUpdateTrack: (trackId: string, updated: Partial<SpotifyTrackMatch>) => void;
  onBack: () => void;
  onDownload: () => void;
  dict: Dictionary;
}

type ReviewFilter = 'all' | 'review' | 'confirmed';

export function SpotifyReviewScreen({
  collection,
  onUpdateTrack,
  onBack,
  onDownload,
  dict,
}: SpotifyReviewScreenProps) {
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [swappingTrackId, setSwappingTrackId] = useState<string | null>(null);
  const [customUrl, setCustomUrl] = useState('');

  const swappingTrack = useMemo(
    () => collection.tracks.find((t) => t.id === swappingTrackId) ?? null,
    [collection.tracks, swappingTrackId],
  );

  const includedCount = useMemo(
    () => collection.tracks.filter((t) => t.included).length,
    [collection.tracks],
  );

  const filteredTracks = useMemo(() => {
    if (filter === 'review') {
      return collection.tracks.filter((t) => t.selectedCandidate.confidence < 80);
    }
    if (filter === 'confirmed') {
      return collection.tracks.filter((t) => t.selectedCandidate.confidence >= 80);
    }
    return collection.tracks;
  }, [collection.tracks, filter]);

  const needsReviewCount = collection.tracks.filter(
    (t) => t.selectedCandidate.confidence < 80,
  ).length;
  const confirmedCount = collection.tracks.length - needsReviewCount;

  const chooseCandidate = (track: SpotifyTrackMatch, candidate: SpotifyCandidate) => {
    const previous = track.selectedCandidate;
    const alts = [
      previous,
      ...track.alternatives.filter((a) => a.id !== candidate.id),
    ];
    onUpdateTrack(track.id, {
      selectedCandidate: candidate,
      alternatives: alts,
    });
    setSwappingTrackId(null);
  };

  const applyCustomYoutubeUrl = () => {
    if (!swappingTrack || !customUrl.trim()) return;
    const customCandidate: SpotifyCandidate = {
      id: `custom-${Date.now()}`,
      title: `${swappingTrack.artist} - ${swappingTrack.title} (Custom URL)`,
      channel: 'Manual Override',
      durationLabel: swappingTrack.spotifyDurationLabel,
      durationDiffSec: 0,
      confidence: 100,
      sourceTag: 'Official Audio',
      youtubeUrl: customUrl.trim(),
    };
    chooseCandidate(swappingTrack, customCandidate);
    setCustomUrl('');
  };

  return (
    <div className="screen-container">
      <div className="screen-header">
        <div className="screen-title-group">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="btn-ghost" onClick={onBack}>
              <ArrowRight size={15} />
              <span>{dict.preview.back}</span>
            </button>
            <span className="pill-subtle">Spotify → YouTube Music</span>
          </div>
          <h1 className="screen-title">{dict.spotify.title}</h1>
          <p className="screen-subtitle">
            {interpolate(dict.spotify.subtitle, {
              name: collection.playlistTitle,
              total: collection.tracks.length,
              confirmed: confirmedCount,
              review: needsReviewCount,
            })}
          </p>
        </div>

        <button
          type="button"
          className="btn-primary"
          disabled={includedCount === 0}
          onClick={onDownload}
        >
          {interpolate(dict.spotify.downloadTracks, { count: includedCount })}
        </button>
      </div>

      <div
        className="card card-accent"
        style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}
      >
        <Info size={16} style={{ color: 'var(--accent)', flexShrink: 0 }} />
        <span style={{ color: 'var(--text-secondary)' }}>{dict.spotify.disclosureNote}</span>
      </div>

      <div className="pill-row">
        <button
          type="button"
          className={`pill ${filter === 'all' ? 'is-selected' : ''}`}
          onClick={() => setFilter('all')}
        >
          {dict.spotify.filterAll} ({collection.tracks.length})
        </button>
        <button
          type="button"
          className={`pill ${filter === 'review' ? 'is-selected' : ''}`}
          onClick={() => setFilter('review')}
        >
          {dict.spotify.filterReview} ({needsReviewCount})
        </button>
        <button
          type="button"
          className={`pill ${filter === 'confirmed' ? 'is-selected' : ''}`}
          onClick={() => setFilter('confirmed')}
        >
          {dict.spotify.filterConfirmed} ({confirmedCount})
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {filteredTracks.map((track) => {
          const conf = track.selectedCandidate.confidence;
          const isStrong = conf >= 80;
          return (
            <div
              key={track.id}
              className={`card card-interactive spotify-row ${!track.included ? 'card-dimmed' : ''}`}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minInlineSize: 0 }}>
                <input
                  type="checkbox"
                  className="ot-checkbox"
                  checked={track.included}
                  onChange={(e) => onUpdateTrack(track.id, { included: e.target.checked })}
                  aria-label={track.title}
                />
                <div style={{ minInlineSize: 0 }}>
                  <div className="row-title">{track.title}</div>
                  <div className="row-meta ltr-isolate" style={{ justifyContent: 'flex-start' }}>
                    <span>
                      {track.artist} · {track.spotifyDurationLabel}
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ minInlineSize: 0 }}>
                <div
                  className="row-title ltr-isolate"
                  style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' }}
                >
                  {track.selectedCandidate.title}
                </div>
                <div className="row-meta">
                  <span>YouTube Music · {track.selectedCandidate.durationLabel}</span>
                  <span className="pill-subtle" style={{ padding: '1px 7px', fontSize: 11 }}>
                    {track.selectedCandidate.sourceTag}
                  </span>
                </div>
              </div>

              <div className="row-actions">
                <span
                  className={isStrong ? 'pill-subtle' : 'pill-warn'}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {interpolate(dict.spotify.confidenceLabel, { pct: conf })}
                </span>
                <button
                  type="button"
                  className="btn-ghost btn-ghost-accent"
                  onClick={() => {
                    setCustomUrl('');
                    setSwappingTrackId(track.id);
                  }}
                >
                  <RefreshCw size={13} />
                  <span>{dict.spotify.swapBtn}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
        {dict.spotify.explanationFooter}
      </p>

      <ModalDialog
        open={swappingTrack !== null}
        onClose={() => setSwappingTrackId(null)}
        title={
          swappingTrack
            ? `${dict.spotify.swapModalTitle}: ${swappingTrack.title}`
            : dict.spotify.swapModalTitle
        }
        closeLabel={dict.spotify.close}
        footer={
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setSwappingTrackId(null)}
          >
            {dict.spotify.close}
          </button>
        }
      >
        {swappingTrack && (
          <>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
              {dict.spotify.swapModalDesc}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[swappingTrack.selectedCandidate, ...swappingTrack.alternatives].map(
                (cand, idx) => {
                  const isCurrent = idx === 0;
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      className={`card card-interactive media-row ${isCurrent ? 'card-accent' : ''}`}
                      style={{ textAlign: 'start', width: '100%' }}
                      onClick={() => chooseCandidate(swappingTrack, cand)}
                    >
                      <div className="row-main">
                        <div className="row-title ltr-isolate">{cand.title}</div>
                        <div className="row-meta">
                          <span>{cand.channel}</span>
                          <span>·</span>
                          <span className="tabular">{cand.durationLabel}</span>
                          <span>·</span>
                          <span>{cand.sourceTag}</span>
                        </div>
                      </div>
                      <div className="row-actions">
                        <span
                          className={
                            cand.confidence >= 80 ? 'pill-subtle' : 'pill-warn'
                          }
                        >
                          {cand.confidence}%
                        </span>
                        {isCurrent && (
                          <CheckCircle2 size={16} style={{ color: 'var(--accent)' }} />
                        )}
                      </div>
                    </button>
                  );
                },
              )}
            </div>

            <div className="field-stack" style={{ marginTop: 6 }}>
              <label htmlFor="custom-yt-url" className="field-label">
                {dict.spotify.customYoutubeLabel}
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="custom-yt-url"
                  type="url"
                  className="field-input ltr-isolate"
                  style={{ flex: 1 }}
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder={dict.spotify.customYoutubePlaceholder}
                />
                <button
                  type="button"
                  className="btn-primary"
                  disabled={!customUrl.trim()}
                  onClick={applyCustomYoutubeUrl}
                >
                  {dict.spotify.applyCustomUrl}
                </button>
              </div>
            </div>
          </>
        )}
      </ModalDialog>
    </div>
  );
}
