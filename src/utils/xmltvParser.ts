import type { EpgProgram } from '../types/iptv';

/**
 * Parses XMLTV timestamp format:
 * "YYYYMMDDHHmmss +0000", "YYYYMMDDHHmm +00:00", "YYYYMMDDHHmmssZ", or local "YYYYMMDDHHmmss"
 */
export function parseXmltvTimestamp(raw: string | null): number | null {
  if (!raw) return null;
  const cleaned = raw.trim();
  const match = cleaned.match(
    /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?(?:\s*([+-]\d{2}:?\d{2}|Z))?/i
  );
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const min = Number(match[5]);
  const sec = Number(match[6] || '0');
  const tz = match[7]?.toUpperCase();

  if (!tz) {
    return new Date(year, month, day, hour, min, sec).getTime();
  }

  let utcMs = Date.UTC(year, month, day, hour, min, sec);
  if (tz !== 'Z') {
    const compactTz = tz.replace(':', '');
    const sign = compactTz.startsWith('-') ? -1 : 1;
    const tzHours = Number(compactTz.slice(1, 3));
    const tzMins = Number(compactTz.slice(3, 5));
    const offsetMs = sign * (tzHours * 60 + tzMins) * 60 * 1000;
    utcMs -= offsetMs;
  }
  return utcMs;
}

export interface ParsedXmltvResult {
  channelNames: Record<string, string>;
  programs: EpgProgram[];
}

const HTML_ENTITY_FALLBACKS: Record<string, string> = {
  nbsp: ' ',
  ndash: '-',
  mdash: '-',
  rsquo: "'",
  lsquo: "'",
  ldquo: '"',
  rdquo: '"',
  hellip: '...',
  copy: '(c)',
  reg: '(R)',
  trade: '(TM)',
  bull: '*',
  middot: '-',
};

function sanitizeXmlString(raw: string): string {
  // Remove invalid XML 1.0 control characters outside tab/newline/CR
  // eslint-disable-next-line no-control-regex
  let sanitized = raw.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  // Replace common named HTML entities not built into XML 1.0
  sanitized = sanitized.replace(
    /&(nbsp|ndash|mdash|rsquo|lsquo|ldquo|rdquo|hellip|copy|reg|trade|bull|middot);/gi,
    (_m, name: string) => HTML_ENTITY_FALLBACKS[name.toLowerCase()] ?? ' '
  );
  // Escape stray ampersands not starting a valid XML entity reference
  sanitized = sanitized.replace(
    /&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/g,
    '&amp;'
  );
  return sanitized;
}

function parseXmlDocument(xmlString: string): Document {
  const cleaned = xmlString.replace(/^\uFEFF/, '').trimStart();
  const parser = new DOMParser();
  let doc = parser.parseFromString(cleaned, 'application/xml');

  if (doc.querySelector('parsererror')) {
    const sanitized = sanitizeXmlString(cleaned);
    doc = parser.parseFromString(sanitized, 'application/xml');
    if (doc.querySelector('parsererror')) {
      throw new Error('Invalid XMLTV document format.');
    }
  }

  return doc;
}

function normalizeEpgKey(value?: string): string {
  return (value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function parseXmltv(
  xmlString: string,
  preferredChannelKeys?: Set<string>
): ParsedXmltvResult {
  const doc = parseXmlDocument(xmlString);

  const channelNames: Record<string, string> = {};
  const channelNodes = doc.getElementsByTagName('channel');
  for (let i = 0; i < channelNodes.length; i += 1) {
    const node = channelNodes[i];
    const id = node.getAttribute('id')?.trim();
    if (!id) continue;

    for (let child = node.firstElementChild; child; child = child.nextElementSibling) {
      if (child.localName === 'display-name') {
        const displayName = child.textContent?.trim();
        if (displayName) {
          channelNames[id] = displayName;
          break;
        }
      }
    }
  }

  const allPrograms: EpgProgram[] = [];
  const progNodes = doc.getElementsByTagName('programme');

  for (let i = 0; i < progNodes.length; i += 1) {
    const node = progNodes[i];
    const channelId = node.getAttribute('channel')?.trim();
    const startMs = parseXmltvTimestamp(node.getAttribute('start'));
    const stopMs = parseXmltvTimestamp(node.getAttribute('stop'));
    if (!channelId || startMs === null || stopMs === null || stopMs <= startMs) {
      continue;
    }

    let title = '';
    let subTitle = '';
    let episodeNum = '';
    let description = '';
    let category = '';
    let rating: string | undefined;
    let quality: 'SD' | 'HD' | '4K' | undefined;
    let isNew = false;

    for (let child = node.firstElementChild; child; child = child.nextElementSibling) {
      const tag = child.localName;
      if (tag === 'title' && !title) {
        title = child.textContent?.trim() || '';
      } else if (tag === 'sub-title' && !subTitle) {
        subTitle = child.textContent?.trim() || '';
      } else if (tag === 'episode-num') {
        const sys = (child.getAttribute('system') || '').toLowerCase();
        const rawEp = child.textContent?.trim() || '';
        if (!rawEp) continue;
        if (sys === 'onscreen' && !episodeNum) {
          episodeNum = rawEp;
        } else if (sys === 'xmltv_ns' && !episodeNum) {
          const parts = rawEp.split('.');
          const sNum = parseInt((parts[0] || '').split('/')[0], 10);
          const eNum = parseInt((parts[1] || '').split('/')[0], 10);
          if (!Number.isNaN(sNum) && !Number.isNaN(eNum)) {
            episodeNum = `S${String(sNum + 1).padStart(2, '0')}E${String(eNum + 1).padStart(2, '0')}`;
          } else if (!Number.isNaN(eNum)) {
            episodeNum = `E${String(eNum + 1).padStart(2, '0')}`;
          }
        }
      } else if (tag === 'desc' && !description) {
        description = child.textContent?.trim() || '';
      } else if (tag === 'category' && !category) {
        category = child.textContent?.trim() || '';
      } else if (tag === 'rating' && !rating) {
        for (let r = child.firstElementChild; r; r = r.nextElementSibling) {
          if (r.localName === 'value') {
            rating = r.textContent?.trim() || undefined;
            break;
          }
        }
      } else if (tag === 'video' && !quality) {
        for (let v = child.firstElementChild; v; v = v.nextElementSibling) {
          if (v.localName === 'quality') {
            const qRaw = (v.textContent || '').trim().toUpperCase();
            if (/4K|UHD|2160/.test(qRaw)) {
              quality = '4K';
            } else if (/HD|720|1080|FHD/.test(qRaw)) {
              quality = 'HD';
            } else if (/SD|480|576|NTSC|PAL/.test(qRaw)) {
              quality = 'SD';
            }
            break;
          }
        }
      } else if (tag === 'new') {
        isNew = true;
      }
    }

    const episodeInfo =
      episodeNum && subTitle
        ? `${episodeNum} · ${subTitle}`
        : subTitle || episodeNum || undefined;

    allPrograms.push({
      id: `xmltv-${i}-${channelId}-${startMs}`,
      channelId,
      title: title || 'Program Broadcast',
      start: startMs,
      stop: stopMs,
      description: description || 'No program synopsis provided by broadcaster.',
      category: category || 'General',
      rating,
      episodeInfo,
      quality,
      isNew,
    });
  }

  // Keep memory responsive when massive .xml.gz feeds include 7+ days for thousands of channels,
  // prioritizing programs for loaded/imported playlist channels first.
  let programs = allPrograms;
  if (allPrograms.length > 20000) {
    const now = Date.now();
    const minWindow = now - 12 * 60 * 60 * 1000;
    const maxWindow = now + 48 * 60 * 60 * 1000;
    const windowed = allPrograms.filter(
      (p) => p.stop >= minWindow && p.start <= maxWindow
    );
    const pool = windowed.length > 0 ? windowed : allPrograms;

    if (preferredChannelKeys && preferredChannelKeys.size > 0) {
      const matched: EpgProgram[] = [];
      const others: EpgProgram[] = [];
      for (const p of pool) {
        const keyId = normalizeEpgKey(p.channelId);
        const keyName = normalizeEpgKey(channelNames[p.channelId]);
        if (
          (keyId && preferredChannelKeys.has(keyId)) ||
          (keyName && preferredChannelKeys.has(keyName))
        ) {
          matched.push(p);
        } else {
          others.push(p);
        }
      }
      others.sort((a, b) => Math.abs(a.start - now) - Math.abs(b.start - now));
      const remainingSlots = Math.max(0, 25000 - matched.length);
      programs = [...matched.slice(0, 25000), ...others.slice(0, remainingSlots)];
    } else {
      const sortedByProximity = [...pool].sort(
        (a, b) => Math.abs(a.start - now) - Math.abs(b.start - now)
      );
      programs = sortedByProximity.slice(0, 25000);
    }
  }

  programs.sort((a, b) => a.start - b.start);
  return { channelNames, programs };
}
