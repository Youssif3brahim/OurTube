import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import {
  fetchTranscriptFromSubtitles,
  QueueEngine,
  resolveMediaUrl,
  UrlValidationError,
  validatePublicMediaUrl,
} from './engine.mjs';
import {
  inspectSidecars,
  redownloadYtdlp,
  updateYtdlp,
} from './sidecars.mjs';
import {
  isWithinDirectory,
  SettingsValidationError,
  validateSettingsPatch,
  WebStore,
} from './store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const ALLOWED_QUEUE_ACTIONS = new Set([
  'pause',
  'resume',
  'cancel',
  'retry',
  'pause_all',
  'resume_all',
  'clear_completed',
]);

const LOOPBACK_ADDRS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

function isLoopbackRequest(req) {
  const addr = req.socket?.remoteAddress || '';
  return LOOPBACK_ADDRS.has(addr);
}

const allowedOrigins = new Set(
  String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean),
);

function createRateLimiter({ windowMs = 60_000, max = 30 }) {
  const hits = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
  }, windowMs);
  timer.unref?.();

  return (req, res, next) => {
    const ip = req.socket?.remoteAddress || req.ip || 'unknown';
    const now = Date.now();
    let entry = hits.get(ip);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(ip, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({ error: 'Too many requests, please try again later.' });
    }
    next();
  };
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '5mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Safe CORS restricted to ALLOWED_ORIGINS
app.use((req, res, next) => {
  const origin =
    typeof req.headers.origin === 'string'
      ? req.headers.origin.trim().replace(/\/+$/, '')
      : '';
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
  } else if (req.method === 'OPTIONS') {
    return res.status(403).json({ error: 'CORS origin not allowed' });
  }
  next();
});

// Per-IP rate limits on sensitive / expensive endpoints
app.use('/api/resolve', createRateLimiter({ windowMs: 60_000, max: 20 }));
app.use('/api/queue', createRateLimiter({ windowMs: 60_000, max: 60 }));
app.use('/api/transcripts', createRateLimiter({ windowMs: 60_000, max: 20 }));
app.use('/api/sidecars', createRateLimiter({ windowMs: 60_000, max: 15 }));

const store = new WebStore();
const sseClients = new Set();

function broadcast(event, payload) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(msg);
    } catch {
      sseClients.delete(res);
    }
  }
}

const queueEngine = new QueueEngine(store, broadcast);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, mode: 'web' });
});

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: queue:updated\ndata: ${JSON.stringify(store.getQueue())}\n\n`);
  res.write(`event: library:updated\ndata: ${JSON.stringify(store.getLibrary())}\n\n`);

  sseClients.add(res);
  req.on('close', () => {
    sseClients.delete(res);
  });
});

app.get('/api/settings', (_req, res) => {
  res.json(store.getSettings());
});

app.put('/api/settings', (req, res) => {
  try {
    const validated = validateSettingsPatch(req.body || {}, { strict: true });
    const updated = store.saveSettings(validated, { strict: true });
    res.json(updated);
  } catch (err) {
    if (err instanceof SettingsValidationError || err?.statusCode === 400) {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.get('/api/sidecars', async (_req, res) => {
  res.json(await inspectSidecars());
});

app.post('/api/sidecars/update', async (_req, res) => {
  try {
    const version = await updateYtdlp();
    store.saveSettings({ ytdlpVersion: version });
    res.json({ version });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/sidecars/redownload', async (_req, res) => {
  try {
    const version = await redownloadYtdlp();
    store.saveSettings({ ytdlpVersion: version });
    res.json({ version });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/resolve', async (req, res) => {
  try {
    const url = req.body?.url;
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: 'URL is required' });
    }
    const validatedUrl = await validatePublicMediaUrl(url);
    const result = await resolveMediaUrl(validatedUrl, store.getSettings());
    res.json(result);
  } catch (err) {
    if (err instanceof UrlValidationError || err?.statusCode === 400) {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.get('/api/queue', (_req, res) => {
  res.json(store.getQueue());
});

app.post('/api/queue/items', (req, res) => {
  try {
    const { collection, items, options } = req.body || {};
    if (!collection || !Array.isArray(items) || !options || typeof options !== 'object') {
      return res.status(400).json({ error: 'Invalid queue payload' });
    }
    const added = queueEngine.enqueueCollection(collection, items, options);
    res.json(added);
  } catch (err) {
    if (err instanceof UrlValidationError || err?.statusCode === 400) {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/queue/spotify', (req, res) => {
  try {
    const { spotify, tracks, audioFormat } = req.body || {};
    if (!spotify || !Array.isArray(tracks)) {
      return res.status(400).json({ error: 'Invalid spotify queue payload' });
    }
    const added = queueEngine.enqueueSpotify(spotify, tracks, audioFormat || 'MP3 320');
    res.json(added);
  } catch (err) {
    if (err instanceof UrlValidationError || err?.statusCode === 400) {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/queue/action', (req, res) => {
  const { action, id } = req.body || {};
  if (typeof action !== 'string' || !ALLOWED_QUEUE_ACTIONS.has(action)) {
    return res.status(400).json({ error: 'Invalid queue action' });
  }
  if (id !== undefined && id !== null && typeof id !== 'string') {
    return res.status(400).json({ error: 'Invalid item id' });
  }
  const next = queueEngine.applyAction(action, id ?? undefined);
  res.json(next);
});

app.get('/api/library', (_req, res) => {
  res.json(store.getLibrary());
});

app.delete('/api/library/:id', (req, res) => {
  const next = store.removeLibraryEntry(req.params.id);
  broadcast('library:updated', next);
  res.json(next);
});

app.get('/api/transcripts', (_req, res) => {
  res.json(store.getTranscripts());
});

app.post('/api/transcripts/fetch', async (req, res) => {
  try {
    const { url, title } = req.body || {};
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: 'URL is required' });
    }
    const validatedUrl = await validatePublicMediaUrl(url);
    const safeTitle = typeof title === 'string' ? title.slice(0, 200) : undefined;
    const record = await fetchTranscriptFromSubtitles(
      validatedUrl,
      safeTitle,
      store.getSettings(),
    );
    store.addTranscript(record);
    res.json(record);
  } catch (err) {
    if (err instanceof UrlValidationError || err?.statusCode === 400) {
      return res.status(400).json({ error: err.message });
    }
    res.status(422).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/open-path', (req, res) => {
  if (process.env.OURTUBE_REMOTE === '1') {
    return res.status(403).json({ error: 'open-path is disabled in remote mode' });
  }
  if (!isLoopbackRequest(req)) {
    return res.status(403).json({ error: 'open-path is restricted to loopback clients' });
  }

  const target = req.body?.path;
  if (!target || typeof target !== 'string' || target.includes('\0')) {
    return res.status(400).json({ error: 'Valid path required' });
  }

  const baseDir = path.resolve(store.getSettings().downloadFolder);
  const resolved = path.resolve(target);
  if (!isWithinDirectory(baseDir, resolved)) {
    return res.status(403).json({ error: 'Path outside configured download folder is forbidden' });
  }

  try {
    if (process.platform === 'win32') {
      execFile('explorer.exe', [resolved], { windowsHide: true }, () => {});
    } else if (process.platform === 'darwin') {
      execFile('open', [resolved], () => {});
    } else {
      execFile('xdg-open', [resolved], () => {});
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.get('/api/file/:id', (req, res) => {
  const entry = store.getLibrary().find((e) => e.id === req.params.id);
  if (!entry || !entry.filePath) {
    return res.status(404).json({ error: 'File not found on disk' });
  }
  const baseDir = path.resolve(store.getSettings().downloadFolder);
  const resolved = path.resolve(entry.filePath);
  if (!isWithinDirectory(baseDir, resolved)) {
    return res.status(403).json({ error: 'Access denied outside download folder' });
  }
  if (!fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'File not found on disk' });
  }
  res.download(resolved, path.basename(resolved));
});

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, '127.0.0.1', () => {
  console.log(`OurTube Web App running at http://localhost:${PORT}`);
});
