import { useMemo, useState } from 'react';
import { Check, Copy, Cpu, Download, Layers } from 'lucide-react';
import { interpolate, type Dictionary } from '../i18n/translations';
import {
  buildAiClipboardPayload,
  chunkSegmentsByTokens,
  estimateTokens,
  formatTimestamp,
  serializeTranscript,
} from '../lib/formatters';
import type {
  TranscriptFormat,
  TranscriptRecord,
  WhisperLanguage,
  WhisperModel,
} from '../types/ourtube';
import { ModalDialog } from '../components/ModalDialog';

interface TranscriptScreenProps {
  records: TranscriptRecord[];
  activeTranscriptId: string;
  onSelectTranscript: (id: string) => void;
  defaultWhisperModel: WhisperModel;
  defaultWhisperLang: WhisperLanguage;
  onRunWhisper: (
    title: string,
    url: string,
    model: WhisperModel,
    lang: WhisperLanguage,
  ) => Promise<void>;
  onNotify: (text: string, tone?: 'accent' | 'warn') => void;
  dict: Dictionary;
}

const FORMATS: TranscriptFormat[] = ['txt', 'timestamps', 'srt', 'markdown', 'json'];

export function TranscriptScreen({
  records,
  activeTranscriptId,
  onSelectTranscript,
  defaultWhisperModel,
  defaultWhisperLang,
  onRunWhisper,
  onNotify,
  dict,
}: TranscriptScreenProps) {
  const [format, setFormat] = useState<TranscriptFormat>('txt');
  const [promptText, setPromptText] = useState(dict.transcript.promptDefault);
  const [copiedAi, setCopiedAi] = useState(false);
  const [chunkMode, setChunkMode] = useState(false);

  const [whisperOpen, setWhisperOpen] = useState(false);
  const [whisperModel, setWhisperModel] = useState<WhisperModel>(defaultWhisperModel);
  const [whisperLang, setWhisperLang] = useState<WhisperLanguage>(defaultWhisperLang);
  const [whisperRunning, setWhisperRunning] = useState(false);

  const active = useMemo(
    () => records.find((r) => r.id === activeTranscriptId) ?? records[0],
    [records, activeTranscriptId],
  );

  const serialized = useMemo(
    () => (active ? serializeTranscript(active, format) : ''),
    [active, format],
  );

  const stats = useMemo(() => {
    const words = serialized.trim().split(/\s+/).filter(Boolean).length;
    const tokens = estimateTokens(serialized);
    return { words, tokens };
  }, [serialized]);

  const chunks = useMemo(() => {
    if (!active || !chunkMode) return [];
    return chunkSegmentsByTokens(active.segments, 90);
  }, [active, chunkMode]);

  const copyText = async (text: string, markAi = false) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard fallback ignored
    }
    if (markAi) {
      setCopiedAi(true);
      window.setTimeout(() => setCopiedAi(false), 1800);
    }
    onNotify(dict.toasts.copiedClipboard);
  };

  const handleCopyForAi = () => {
    if (!active) return;
    const payload = buildAiClipboardPayload(active, format, promptText);
    copyText(payload, true);
  };

  const handleExport = () => {
    if (!active) return;
    const ext =
      format === 'srt'
        ? 'srt'
        : format === 'markdown'
          ? 'md'
          : format === 'json'
            ? 'json'
            : 'txt';
    const blob = new Blob([serialized], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${active.title}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(dict.toasts.exportedTranscript);
  };

  const handleStartWhisper = async () => {
    if (!active) return;
    setWhisperRunning(true);
    await onRunWhisper(active.title, active.url, whisperModel, whisperLang);
    setWhisperRunning(false);
    setWhisperOpen(false);
  };

  if (!active) return null;

  const estimatedMins = whisperModel === 'small' ? 12 : 7;

  return (
    <div className="screen-container">
      {records.length > 1 && (
        <div className="pill-row">
          {records.map((rec) => (
            <button
              key={rec.id}
              type="button"
              className={`pill ${rec.id === active.id ? 'is-selected' : ''}`}
              onClick={() => onSelectTranscript(rec.id)}
            >
              {rec.title}
            </button>
          ))}
        </div>
      )}

      <div className="screen-header">
        <div className="screen-title-group">
          <h1 className="screen-title">{active.title}</h1>
          <p className="screen-subtitle">
            {dict.transcript.sourcePrefix} {active.modelLabel} · {active.languageLabel} ·{' '}
            {active.durationLabel}
          </p>
        </div>

        <div className="row-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setWhisperOpen(true)}
          >
            <Cpu size={15} />
            <span>{dict.transcript.transcribeWhisperBtn}</span>
          </button>
          <button type="button" className="btn-secondary" onClick={handleExport}>
            <Download size={15} />
            <span>{dict.transcript.exportBtn}</span>
          </button>
          <button type="button" className="btn-primary" onClick={handleCopyForAi}>
            {copiedAi ? <Check size={16} /> : <Copy size={16} />}
            <span>{copiedAi ? dict.transcript.copiedForAi : dict.transcript.copyForAi}</span>
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div className="pill-row">
          {FORMATS.map((f) => (
            <button
              key={f}
              type="button"
              className={`pill ${format === f ? 'is-selected' : ''}`}
              onClick={() => setFormat(f)}
            >
              {dict.transcript.formats[f]}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="pill-subtle">{dict.transcript.fallbackBadge[active.source]}</span>
          <span className="tabular" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {interpolate(dict.transcript.statsWords, { count: stats.words })} ·{' '}
            {interpolate(dict.transcript.statsTokens, { count: stats.tokens })}
          </span>
          <button
            type="button"
            className={`pill ${chunkMode ? 'is-selected' : ''}`}
            style={{ padding: '4px 11px', fontSize: 12 }}
            onClick={() => setChunkMode((v) => !v)}
          >
            <Layers size={13} />
            <span>{dict.transcript.chunkToggle}</span>
          </button>
        </div>
      </div>

      <div className="transcript-box scroller">
        {format === 'txt' ? (
          active.segments.map((seg, idx) => (
            <div key={`${seg.startSec}-${idx}`}>
              {seg.chapterTitle && (
                <div className="chapter-heading">
                  <span className="tabular">{formatTimestamp(seg.startSec)}</span>
                  <span>·</span>
                  <span>{seg.chapterTitle}</span>
                </div>
              )}
              <p style={{ margin: '0 0 10px' }}>{seg.text}</p>
            </div>
          ))
        ) : (
          <pre className="transcript-raw ltr-isolate" style={{ textAlign: 'start' }}>
            {serialized}
          </pre>
        )}
      </div>

      {chunkMode && chunks.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {chunks.map((chunkSegs, idx) => {
            const chunkBody = chunkSegs.map((s) => s.text).join('\n\n');
            return (
              <button
                key={idx}
                type="button"
                className="btn-secondary"
                style={{ minBlockSize: 34, padding: '6px 12px', fontSize: 12 }}
                onClick={() =>
                  copyText(
                    `[${interpolate(dict.transcript.chunkPart, {
                      index: idx + 1,
                      total: chunks.length,
                    })}]\nTitle: ${active.title}\n\n${chunkBody}`,
                  )
                }
              >
                <Copy size={13} />
                <span>{interpolate(dict.transcript.chunkCopy, { index: idx + 1 })}</span>
              </button>
            );
          })}
        </div>
      )}

      <div
        className="card"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          paddingBlock: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ color: 'var(--accent)', fontWeight: 700, fontSize: 13 }}>
            {dict.transcript.promptLabel}
          </span>
          <input
            type="text"
            className="field-input"
            style={{ flex: 1, minInlineSize: 220 }}
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            aria-label={dict.transcript.promptLabel}
          />
        </div>
        <div className="pill-row">
          {(
            [
              [
                dict.transcript.promptChips.summarize,
                'لخّص النص التالي في نقاط رئيسية مع ذكر أهم الأفكار.',
              ],
              [
                dict.transcript.promptChips.bullets,
                'Extract the key takeaways and action items as concise bullet points.',
              ],
              [
                dict.transcript.promptChips.study,
                'حوّل هذا الشرح إلى ملخص دراسي مع تعريفات وأمثلة واضحة.',
              ],
              [
                dict.transcript.promptChips.translate,
                'Translate the transcript cleanly into English while preserving technical terms.',
              ],
            ] as const
          ).map(([label, value]) => (
            <button
              key={label}
              type="button"
              className="btn-ghost"
              onClick={() => setPromptText(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <ModalDialog
        open={whisperOpen}
        onClose={() => !whisperRunning && setWhisperOpen(false)}
        title={dict.transcript.whisperDialogTitle}
        dismissible={!whisperRunning}
        footer={
          <>
            <button
              type="button"
              className="btn-secondary"
              disabled={whisperRunning}
              onClick={() => setWhisperOpen(false)}
            >
              {dict.transcript.whisperCancel}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={whisperRunning}
              onClick={handleStartWhisper}
            >
              {whisperRunning
                ? dict.transcript.whisperRunning
                : dict.transcript.whisperContinue}
            </button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
          {interpolate(dict.transcript.whisperDialogBody, {
            mins: estimatedMins,
            model: whisperModel,
          })}
        </p>

        <div className="field-stack">
          <label htmlFor="wh-model" className="field-label">
            {dict.transcript.whisperModelLabel}
          </label>
          <select
            id="wh-model"
            className="field-select"
            value={whisperModel}
            onChange={(e) => setWhisperModel(e.target.value as WhisperModel)}
            disabled={whisperRunning}
          >
            <option value="large-v3-turbo">large-v3-turbo (~700 MB · Arabic + English)</option>
            <option value="small">small (~250 MB · Lightweight CPU fallback)</option>
          </select>
        </div>

        <div className="field-stack">
          <label htmlFor="wh-lang" className="field-label">
            {dict.transcript.whisperLangLabel}
          </label>
          <select
            id="wh-lang"
            className="field-select"
            value={whisperLang}
            onChange={(e) => setWhisperLang(e.target.value as WhisperLanguage)}
            disabled={whisperRunning}
          >
            <option value="auto">Auto detect</option>
            <option value="ar">Arabic (العربية)</option>
            <option value="en">English</option>
            <option value="mixed">Mixed Arabic + English</option>
          </select>
        </div>

        {whisperRunning && (
          <progress
            className="ot-progress"
            aria-label={dict.transcript.whisperRunning}
          />
        )}
      </ModalDialog>
    </div>
  );
}
