export async function decodeBufferWithGzipSupport(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (!isGzip) {
    return new TextDecoder('utf-8').decode(bytes);
  }
  if (typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).text();
  }
  throw new Error('Gzip decompression (.xml.gz) is not supported in this browser.');
}

export interface FetchedRemotePayload {
  text: string;
  finalUrl: string;
  tvgUrlHeader?: string;
}

export async function fetchTextWithCorsFallback(
  url: string
): Promise<FetchedRemotePayload> {
  const hasNativeDecompress = typeof DecompressionStream !== 'undefined';

  try {
    const direct = await fetch(url);
    if (direct.ok) {
      const buf = await direct.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
      if (!isGzip || hasNativeDecompress) {
        const text = await decodeBufferWithGzipSupport(buf);
        const tvgHeader =
          direct.headers.get('x-tvg-url') ||
          direct.headers.get('url-tvg') ||
          undefined;
        return {
          text,
          finalUrl: direct.url || url,
          tvgUrlHeader: tvgHeader?.trim() || undefined,
        };
      }
    }
  } catch {
    // Fallback to server-side proxy when remote server lacks CORS headers
  }

  const fetchViaProxy = async (forceServerGunzip: boolean): Promise<FetchedRemotePayload> => {
    const gunzipParam = forceServerGunzip ? '&gunzip=1' : '';
    const proxied = await fetch(
      `/api/proxy?url=${encodeURIComponent(url)}${gunzipParam}`
    );
    if (!proxied.ok) {
      let message = `Unable to fetch URL (HTTP ${proxied.status}).`;
      try {
        const errJson = (await proxied.json()) as { error?: string };
        if (errJson.error) message = errJson.error;
      } catch {
        // ignore json parse error
      }
      throw new Error(message);
    }
    const buf = await proxied.arrayBuffer();
    const text = await decodeBufferWithGzipSupport(buf);
    const finalUrl = proxied.headers.get('X-Proxied-URL') || url;
    const tvgHeader = proxied.headers.get('X-Tvg-Url') || undefined;
    return {
      text,
      finalUrl,
      tvgUrlHeader: tvgHeader?.trim() || undefined,
    };
  };

  try {
    return await fetchViaProxy(!hasNativeDecompress);
  } catch (err) {
    if (hasNativeDecompress) {
      return await fetchViaProxy(true);
    }
    throw err;
  }
}
