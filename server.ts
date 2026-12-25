import dns from 'node:dns/promises';
import net from 'node:net';
import zlib from 'node:zlib';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_PROXY_BYTES = 60 * 1024 * 1024; // 60 MB cap for playlists / XMLTV (.xml.gz) / manifests / segments
const FETCH_TIMEOUT_MS = 30000;

function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a >= 224) return true; // multicast/reserved
    return false;
  }

  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fe80:')) return true; // link-local
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // unique local
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.replace('::ffff:', '');
      if (net.isIPv4(mapped)) {
        return isPrivateOrBlockedIp(mapped);
      }
    }
    return false;
  }

  return true;
}

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are permitted.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Local or internal hostnames are not allowed.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrBlockedIp(hostname)) {
      throw new Error('Private or loopback IP addresses are not allowed.');
    }
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Unable to resolve hostname.');
  }

  for (const record of records) {
    if (isPrivateOrBlockedIp(record.address)) {
      throw new Error('Target resolves to a private or restricted network.');
    }
  }

  return parsed;
}

async function startServer() {
  const app = express();
  const port = 3000;

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Secure CORS proxy for loading remote M3U/M3U8 playlists, MPD manifests, and XMLTV EPG files
  app.get('/api/proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ error: 'Missing url query parameter.' });
      return;
    }

    try {
      let currentUrl = await validateExternalUrl(rawUrl);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

      let response: Response | null = null;
      let redirects = 0;

      const upstreamHeaders: Record<string, string> = {
        'User-Agent': 'RetroSat-IPTV/1.0',
        Accept: '*/*',
      };
      if (typeof req.headers.range === 'string' && req.headers.range.trim()) {
        upstreamHeaders['Range'] = req.headers.range.trim();
      }

      while (redirects <= 3) {
        response = await fetch(currentUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: upstreamHeaders,
        });

        if (
          response.status >= 300 &&
          response.status < 400 &&
          response.headers.get('location')
        ) {
          redirects += 1;
          const nextLocation = response.headers.get('location')!;
          const resolvedNext = new URL(nextLocation, currentUrl).toString();
          currentUrl = await validateExternalUrl(resolvedNext);
          continue;
        }
        break;
      }

      clearTimeout(timeout);

      if (!response) {
        res.status(502).json({ error: 'No response from upstream server.' });
        return;
      }

      if (!response.ok) {
        res.status(response.status).json({
          error: `Upstream server returned HTTP ${response.status}`,
        });
        return;
      }

      const contentLengthHeader = response.headers.get('content-length');
      if (contentLengthHeader && Number(contentLengthHeader) > MAX_PROXY_BYTES) {
        res.status(413).json({ error: 'Remote file exceeds 60 MB size limit.' });
        return;
      }

      const contentType =
        response.headers.get('content-type') || 'application/octet-stream';

      const reader = response.body?.getReader();
      if (!reader) {
        const text = await response.text();
        res.setHeader('Content-Type', contentType);
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.send(text);
        return;
      }

      const chunks: Uint8Array[] = [];
      let totalBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > MAX_PROXY_BYTES) {
            reader.cancel();
            res.status(413).json({ error: 'Remote file exceeds 60 MB size limit.' });
            return;
          }
          chunks.push(value);
        }
      }

      let buffer: Buffer = Buffer.concat(chunks);
      let finalContentType = contentType;

      // Optional server-side gzip decompression fallback for .xml.gz XMLTV EPG feeds
      if (
        req.query.gunzip === '1' &&
        buffer.length >= 2 &&
        buffer[0] === 0x1f &&
        buffer[1] === 0x8b
      ) {
        try {
          buffer = zlib.gunzipSync(buffer);
          finalContentType = 'application/xml; charset=utf-8';
        } catch {
          // Return original buffer if stream is already decoded or malformed
        }
      }

      const upstreamTvgHeader =
        response.headers.get('x-tvg-url') || response.headers.get('url-tvg');

      res.status(response.status);
      res.setHeader('Content-Type', finalContentType);
      const acceptRanges = response.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      const contentRange = response.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      if (upstreamTvgHeader) {
        res.setHeader('X-Tvg-Url', upstreamTvgHeader);
      }
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader(
        'Access-Control-Expose-Headers',
        'X-Proxied-URL, X-Tvg-Url, Content-Range, Content-Length, Accept-Ranges'
      );
      res.setHeader('X-Proxied-URL', currentUrl.toString());
      res.send(buffer);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to fetch remote resource.';
      res.status(400).json({ error: message });
    }
  });

  // Live stream probe for Live Stream Channel "Test Stream"
  app.get('/api/test-stream', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ ok: false, error: 'Missing stream URL.' });
      return;
    }

    try {
      let currentUrl = await validateExternalUrl(rawUrl);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);

      let response: Response | null = null;
      let redirects = 0;

      while (redirects <= 3) {
        response = await fetch(currentUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'RetroSat-IPTV/1.0',
            'Icy-MetaData': '1',
            Range: 'bytes=0-4095',
          },
        });

        if (
          response.status >= 300 &&
          response.status < 400 &&
          response.headers.get('location')
        ) {
          redirects += 1;
          const resolvedNext = new URL(response.headers.get('location')!, currentUrl).toString();
          currentUrl = await validateExternalUrl(resolvedNext);
          continue;
        }
        break;
      }

      clearTimeout(timeout);

      if (!response) {
        res.status(502).json({ ok: false, error: 'No response from stream host.' });
        return;
      }

      const contentType = response.headers.get('content-type') || 'unknown';
      const icyName = response.headers.get('icy-name') || undefined;
      const icyGenre = response.headers.get('icy-genre') || undefined;

      // Read a small snippet to identify HLS/DASH manifests without hanging on endless radio streams
      let detectedKind = 'Stream';
      const reader = response.body?.getReader();
      let snippet = '';
      if (reader) {
        const readResult = await Promise.race([
          reader.read(),
          new Promise<{ done: true; value: undefined }>((resolve) =>
            setTimeout(() => resolve({ done: true, value: undefined }), 1200)
          ),
        ]);
        if (readResult.value) {
          snippet = Buffer.from(readResult.value).toString('utf8', 0, 512);
        }
        reader.cancel().catch(() => {});
      }

      if (snippet.includes('#EXTM3U') || contentType.includes('mpegurl')) {
        detectedKind = 'HLS Playlist (.m3u8)';
      } else if (snippet.includes('<MPD') || contentType.includes('dash+xml')) {
        detectedKind = 'MPEG-DASH Manifest (.mpd)';
      } else if (/audio|mpeg|aac|ogg|flac/i.test(contentType) || icyName) {
        detectedKind = 'Internet Radio / Audio Stream';
      } else if (/video|mp4|webm|quicktime|mp2t/i.test(contentType)) {
        detectedKind = 'Direct Video Stream';
      }

      if (!response.ok && response.status !== 206) {
        res.status(response.status).json({
          ok: false,
          status: response.status,
          contentType,
          error: `Stream host returned HTTP ${response.status}`,
        });
        return;
      }

      res.json({
        ok: true,
        status: response.status,
        resolvedUrl: currentUrl.toString(),
        contentType,
        detectedKind,
        icyName,
        icyGenre,
      });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reach stream URL.',
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`RetroSat IPTV server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
