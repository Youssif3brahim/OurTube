import { useState } from 'react';
import { FileText, Film, Music2, Slash } from 'lucide-react';

interface MediaThumbProps {
  kind: 'video' | 'audio' | 'transcript';
  unavailable?: boolean;
  durationLabel?: string;
  thumbnailUrl?: string;
}

export function MediaThumb({
  kind,
  unavailable = false,
  durationLabel,
  thumbnailUrl,
}: MediaThumbProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const modClass = unavailable
    ? 'media-thumb--unavailable'
    : kind === 'audio'
      ? 'media-thumb--audio'
      : kind === 'transcript'
        ? 'media-thumb--transcript'
        : 'media-thumb--video';

  const showImg = !unavailable && Boolean(thumbnailUrl) && !imgFailed;

  return (
    <div className={`media-thumb ${modClass}`} aria-hidden="true">
      {showImg ? (
        <img
          src={thumbnailUrl}
          alt=""
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      ) : unavailable ? (
        <Slash size={16} />
      ) : kind === 'audio' ? (
        <Music2 size={17} />
      ) : kind === 'transcript' ? (
        <FileText size={17} />
      ) : (
        <Film size={17} />
      )}
      {!unavailable && durationLabel && durationLabel !== '--:--' && (
        <span className="media-thumb-badge tabular">{durationLabel}</span>
      )}
    </div>
  );
}
