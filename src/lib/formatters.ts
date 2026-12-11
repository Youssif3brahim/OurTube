import type {
  ProviderKind,
  TranscriptFormat,
  TranscriptRecord,
  TranscriptSegment,
} from '../types/ourtube';

/**
 * Strip Windows-forbidden characters (\ / : * ? " < > |) and trailing dots/spaces.
 * Preserves Arabic and Unicode characters cleanly.
 */
export function sanitizeFilename(name: string, maxLen = 140): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');

  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
  const safe = reserved.test(cleaned) ? `_${cleaned}` : cleaned;
  return (safe || 'OurTube_Download').slice(0, maxLen);
}

export function renderFilenameTemplate(
  template: string,
  vars: { artist?: string; title?: string; index?: number; channel?: string },
  ext = 'mp4',
): string {
  const idx = vars.index !== undefined ? String(vars.index).padStart(2, '0') : '01';
  const raw = template
    .replace(/\{artist\}/gi, vars.artist || vars.channel || 'Artist')
    .replace(/\{title\}/gi, vars.title || 'Untitled')
    .replace(/\{index\}/gi, idx)
    .replace(/\{channel\}/gi, vars.channel || vars.artist || 'Channel');
  return `${sanitizeFilename(raw)}.${ext}`;
}

export function detectProvider(url: string): ProviderKind {
  const trimmed = url.trim().toLowerCase();
  if (trimmed.includes('spotify.com') || trimmed.startsWith('spotify:')) {
    return 'spotify';
  }
  if (
    trimmed.includes('youtube.com') ||
    trimmed.includes('youtu.be') ||
    trimmed.includes('music.youtube.com')
  ) {
    return 'youtube';
  }
  return 'generic';
}

export function formatTimestamp(sec: number, srt = false): string {
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = Math.floor(sec % 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  if (srt) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)},000`;
  }
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

/**
 * Clean rolling duplicate lines often produced by YouTube auto-generated captions.
 */
export function cleanRollingCaptions(lines: string[]): string[] {
  const result: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const prev = result[result.length - 1];
    if (prev && (prev === line || prev.endsWith(line))) {
      continue;
    }
    if (prev && line.startsWith(prev)) {
      result[result.length - 1] = line;
      continue;
    }
    result.push(line);
  }
  return result;
}

export function serializeTranscript(
  record: TranscriptRecord,
  format: TranscriptFormat,
): string {
  switch (format) {
    case 'txt':
      return record.segments.map((s) => s.text).join('\n\n');

    case 'timestamps':
      return record.segments
        .map((s) => {
          const head = s.chapterTitle ? `\n[${formatTimestamp(s.startSec)} · ${s.chapterTitle}]\n` : '';
          return `${head}[${formatTimestamp(s.startSec)}] ${s.text}`;
        })
        .join('\n')
        .trim();

    case 'srt':
      return record.segments
        .map(
          (s, idx) =>
            `${idx + 1}\n${formatTimestamp(s.startSec, true)} --> ${formatTimestamp(s.endSec, true)}\n${s.text}`,
        )
        .join('\n\n');

    case 'markdown': {
      const header = `# ${record.title}\n\n- **Channel:** ${record.channel}\n- **URL:** ${record.url}\n- **Duration:** ${record.durationLabel}\n- **Source:** ${record.modelLabel} (${record.languageLabel})\n\n---\n`;
      const body = record.segments
        .map((s) => {
          const ch = s.chapterTitle
            ? `\n## ${formatTimestamp(s.startSec)} · ${s.chapterTitle}\n\n`
            : '';
          return `${ch}${s.text}`;
        })
        .join('\n\n');
      return `${header}${body}`;
    }

    case 'json':
      return JSON.stringify(
        {
          title: record.title,
          channel: record.channel,
          url: record.url,
          duration: record.durationLabel,
          language: record.languageLabel,
          source: record.source,
          model: record.modelLabel,
          segments: record.segments,
        },
        null,
        2,
      );
  }
}

export function buildAiClipboardPayload(
  record: TranscriptRecord,
  format: TranscriptFormat,
  promptText: string,
): string {
  const body = serializeTranscript(record, format);
  return [
    `Title: ${record.title}`,
    `Channel: ${record.channel}`,
    `URL: ${record.url}`,
    `Duration: ${record.durationLabel}`,
    '',
    promptText ? `Prompt: ${promptText}` : '',
    '---',
    body,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}

export function estimateTokens(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words * 1.45));
}

export function chunkSegmentsByTokens(
  segments: TranscriptSegment[],
  maxTokensPerChunk = 350,
): TranscriptSegment[][] {
  const chunks: TranscriptSegment[][] = [];
  let current: TranscriptSegment[] = [];
  let currentTokens = 0;

  for (const seg of segments) {
    const segTokens = estimateTokens(seg.text);
    if (current.length > 0 && currentTokens + segTokens > maxTokensPerChunk) {
      chunks.push(current);
      current = [seg];
      currentTokens = segTokens;
    } else {
      current.push(seg);
      currentTokens += segTokens;
    }
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

export function formatSizeMb(mb: number): string {
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`;
  }
  return `${mb.toFixed(1)} MB`;
}
