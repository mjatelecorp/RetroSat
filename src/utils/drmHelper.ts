import type { ProtectionDataSet } from 'dashjs';

function hexToBase64Url(hex: string): string | null {
  const clean = hex.trim().replace(/[^0-9a-fA-F]/g, '');
  if (!clean || clean.length % 2 !== 0) return null;

  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < clean.length; i += 2) {
    bytes[i / 2] = parseInt(clean.slice(i, i + 2), 16);
  }

  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }

  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function buildDashProtectionData(
  licenseType?: string,
  licenseKey?: string
): ProtectionDataSet | null {
  const rawKey = licenseKey?.trim();
  if (!rawKey) return null;

  const normalizedType = (licenseType || '').toLowerCase();

  // Case 1: HTTP/HTTPS License Server URL
  if (/^https?:\/\//i.test(rawKey)) {
    if (normalizedType.includes('playready')) {
      return {
        'com.microsoft.playready': { serverURL: rawKey },
      };
    }
    if (normalizedType.includes('clearkey')) {
      return {
        'org.w3.clearkey': { serverURL: rawKey },
      };
    }
    return {
      'com.widevine.alpha': { serverURL: rawKey },
    };
  }

  // Case 2: ClearKey JWK JSON {"keys":[{"kty":"oct","k":"...","kid":"..."}]}
  if (rawKey.startsWith('{')) {
    try {
      const parsed = JSON.parse(rawKey) as {
        keys?: Array<{ kid?: string; k?: string }>;
      };
      if (Array.isArray(parsed.keys) && parsed.keys.length > 0) {
        const clearkeys: Record<string, string> = {};
        for (const entry of parsed.keys) {
          if (entry.kid && entry.k) {
            clearkeys[entry.kid.replace(/=+$/g, '')] = entry.k.replace(/=+$/g, '');
          }
        }
        if (Object.keys(clearkeys).length > 0) {
          return {
            'org.w3.clearkey': { clearkeys },
          };
        }
      }
    } catch {
      return null;
    }
  }

  // Case 3: Standard IPTV hex kid:key (e.g. "abcd...:1234..." or comma-separated pairs)
  const pairs = rawKey.split(/[,\n;]+/).map((p) => p.trim()).filter(Boolean);
  const clearkeys: Record<string, string> = {};

  for (const pair of pairs) {
    const [kidHex, keyHex] = pair.split(':');
    if (!kidHex || !keyHex) continue;
    const b64Kid = hexToBase64Url(kidHex);
    const b64Key = hexToBase64Url(keyHex);
    if (b64Kid && b64Key) {
      clearkeys[b64Kid] = b64Key;
    }
  }

  if (Object.keys(clearkeys).length > 0) {
    return {
      'org.w3.clearkey': { clearkeys },
    };
  }

  return null;
}
