import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  FileUp,
  Link2,
  RefreshCw,
  RotateCcw,
  Server,
  Trash2,
} from 'lucide-react';
import type {
  Channel,
  EpgProgram,
  EpgSource,
  PlaylistSource,
  ReceiverSkin,
  XtreamPortalConnection,
} from '../types/iptv';
import {
  buildCallsign,
  extractEpgUrlsFromM3u,
  isValidStreamUrl,
  isXmlOrGzipEpgPath,
  parseM3uOrStreamInput,
} from '../utils/m3uParser';
import { parseXmltv } from '../utils/xmltvParser';
import {
  decodeBufferWithGzipSupport,
  fetchTextWithCorsFallback,
} from '../utils/epgFetcher';

interface PlaylistManagerProps {
  channels?: Channel[];
  sources: PlaylistSource[];
  epgSources: EpgSource[];
  epgCount: number;
  skin: ReceiverSkin;
  initialImportMode?: 'url' | 'xtream';
  showBuiltinDemo?: boolean;
  onToggleBuiltinDemo?: () => void;
  onImportChannels: (
    source: PlaylistSource,
    newChannels: Channel[],
    xtreamPortal?: XtreamPortalConnection
  ) => void;
  onRemoveSource: (sourceId: string) => void;
  onImportEpg: (
    programs: EpgProgram[],
    channelNames: Record<string, string>,
    epgSource?: EpgSource
  ) => void;
  onRemoveEpgSource: (epgSourceId: string) => void;
  onResetLineup: () => void;
}

function normalizeMatchKey(value?: string): string {
  return (value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function buildPreferredChannelKeys(
  baseChannels: Channel[],
  extraChannels: Channel[] = []
): Set<string> | undefined {
  const keys = new Set<string>();
  for (const ch of [...extraChannels, ...baseChannels]) {
    const tvg = normalizeMatchKey(ch.tvgId);
    const name = normalizeMatchKey(ch.name);
    const call = normalizeMatchKey(ch.callsign);
    if (tvg) keys.add(tvg);
    if (name) keys.add(name);
    if (call) keys.add(call);
  }
  return keys.size > 0 ? keys : undefined;
}

function deriveEpgSourceName(url: string): string {
  try {
    const parsed = new URL(url);
    const tail = parsed.pathname.split('/').filter(Boolean).pop();
    if (tail && tail.length > 0) return tail;
    return `${parsed.hostname} XMLTV`;
  } catch {
    return 'XMLTV Feed';
  }
}

function isDirectXmlUrl(url: string): boolean {
  return isXmlOrGzipEpgPath(url);
}

interface XtreamCategory {
  category_id?: string | number;
  category_name?: string;
}

interface XtreamStreamItem {
  num?: number;
  name?: string;
  stream_id?: number | string;
  stream_icon?: string;
  epg_channel_id?: string | null;
  category_id?: string | number;
}

function detectXtreamPortalFromM3uUrl(
  rawUrl: string,
  sourceId: string,
  customName?: string
): XtreamPortalConnection | undefined {
  try {
    const parsed = new URL(rawUrl);
    const user = parsed.searchParams.get('username')?.trim();
    const pass = parsed.searchParams.get('password')?.trim();
    if (!user || !pass) return undefined;
    const isXtreamEndpoint =
      /\/get\.php$/i.test(parsed.pathname) || /\/player_api\.php$/i.test(parsed.pathname);
    if (!isXtreamEndpoint) return undefined;
    const cleanPath = parsed.pathname.replace(/\/(get|player_api)\.php$/i, '').replace(/\/+$/, '');
    return {
      id: `xtream-portal-${Date.now()}`,
      sourceId,
      name: customName || `Xtream (${parsed.hostname})`,
      baseUrl: `${parsed.origin}${cleanPath}`,
      username: user,
      password: pass,
      updatedAt: Date.now(),
    };
  } catch {
    return undefined;
  }
}

export const PlaylistManager: React.FC<PlaylistManagerProps> = ({
  channels = [],
  sources,
  epgSources,
  epgCount,
  skin,
  initialImportMode = 'url',
  showBuiltinDemo = true,
  onToggleBuiltinDemo,
  onImportChannels,
  onRemoveSource,
  onImportEpg,
  onRemoveEpgSource,
  onResetLineup,
}) => {
  const [importMode, setImportMode] = useState<'url' | 'xtream'>(initialImportMode);

  React.useEffect(() => {
    setImportMode(initialImportMode);
  }, [initialImportMode]);
  const [playlistName, setPlaylistName] = useState('');
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [directDrmKey, setDirectDrmKey] = useState('');
  const [autoUploadM3uEpg, setAutoUploadM3uEpg] = useState(true);
  const [xtreamName, setXtreamName] = useState('');
  const [xtreamServer, setXtreamServer] = useState('');
  const [xtreamUser, setXtreamUser] = useState('');
  const [xtreamPass, setXtreamPass] = useState('');
  const [showXtreamPass, setShowXtreamPass] = useState(false);
  const [xtreamOutput, setXtreamOutput] = useState<'m3u8' | 'ts'>('m3u8');
  const [xtreamSyncEpg, setXtreamSyncEpg] = useState(true);
  const [rawM3uText, setRawM3uText] = useState('');
  const [epgUrl, setEpgUrl] = useState('');
  const [isLoadingPlaylist, setIsLoadingPlaylist] = useState(false);
  const [isLoadingXtream, setIsLoadingXtream] = useState(false);
  const [isLoadingEpg, setIsLoadingEpg] = useState(false);
  const [resyncingEpgId, setResyncingEpgId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );

  const syncEpgUrlsFromPlaylist = async (
    epgUrls: string[],
    playlistSourceId: string,
    playlistSourceName: string,
    importedChannels: Channel[] = []
  ): Promise<{ syncedFiles: number; failedFiles: number; totalPrograms: number }> => {
    let syncedFiles = 0;
    let failedFiles = 0;
    let totalPrograms = 0;
    const preferredKeys = buildPreferredChannelKeys(channels, importedChannels);
    const concurrency = 3;

    for (let start = 0; start < epgUrls.length; start += concurrency) {
      const batch = epgUrls.slice(start, start + concurrency);
      await Promise.all(
        batch.map(async (targetUrl, batchIdx) => {
          const idx = start + batchIdx;
          const name = deriveEpgSourceName(targetUrl);
          const epgId = `epg-auto-${Date.now()}-${idx}`;
          try {
            const { text: xmlText } = await fetchTextWithCorsFallback(targetUrl);
            const { programs, channelNames } = parseXmltv(xmlText, preferredKeys);
            if (programs.length === 0) {
              throw new Error('XMLTV file parsed with 0 <programme> entries.');
            }
            onImportEpg(programs, channelNames, {
              id: epgId,
              name,
              url: targetUrl,
              origin: 'm3u_auto',
              playlistSourceId,
              playlistSourceName,
              programCount: programs.length,
              status: 'loaded',
              updatedAt: Date.now(),
            });
            syncedFiles += 1;
            totalPrograms += programs.length;
          } catch (err) {
            failedFiles += 1;
            onImportEpg([], {}, {
              id: epgId,
              name,
              url: targetUrl,
              origin: 'm3u_auto',
              playlistSourceId,
              playlistSourceName,
              programCount: 0,
              status: 'error',
              errorMessage:
                err instanceof Error ? err.message : 'Unable to fetch XMLTV feed.',
              updatedAt: Date.now(),
            });
          }
        })
      );
    }

    return { syncedFiles, failedFiles, totalPrograms };
  };

  const formatAutoEpgSummary = (summary: {
    syncedFiles: number;
    failedFiles: number;
    totalPrograms: number;
  }): string => {
    const parts: string[] = [];
    if (summary.syncedFiles > 0) {
      parts.push(
        `Auto-uploaded ${summary.syncedFiles} .xml/.xml.gz EPG file(s) (${summary.totalPrograms} programs) to the EPG guide.`
      );
    }
    if (summary.failedFiles > 0) {
      parts.push(
        `${summary.failedFiles} EPG link(s) added to EPG List with sync errors (use Retry in EPG List).`
      );
    }
    return parts.length > 0 ? ` ${parts.join(' ')}` : '';
  };

  const handleLoadXtream = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawServer = xtreamServer.trim();
    const user = xtreamUser.trim();
    const pass = xtreamPass.trim();
    if (!rawServer || !user || !pass) return;

    setIsLoadingXtream(true);
    setFeedback(null);

    try {
      const normalizedInput = /^https?:\/\//i.test(rawServer)
        ? rawServer
        : `http://${rawServer}`;
      const parsedBase = new URL(normalizedInput);
      if (parsedBase.protocol !== 'http:' && parsedBase.protocol !== 'https:') {
        throw new Error('Server URL must use http:// or https://.');
      }
      const baseUrl = `${parsedBase.origin}${parsedBase.pathname.replace(/\/+$/, '')}`;
      const sourceId = `xtream-${Date.now()}`;
      const qsAuth = `username=${encodeURIComponent(user)}&password=${encodeURIComponent(pass)}`;
      const sourceLabel = xtreamName.trim() || `Xtream (${parsedBase.hostname})`;

      let parsedChannels: Channel[] = [];
      let fallbackM3uText = '';

      // Try Xtream Player JSON API first for clean metadata, category names, and logos
      try {
        const { text: authText } = await fetchTextWithCorsFallback(
          `${baseUrl}/player_api.php?${qsAuth}`
        );
        const authJson = JSON.parse(authText) as {
          user_info?: { auth?: number; status?: string };
        };
        if (authJson.user_info && Number(authJson.user_info.auth) === 0) {
          throw new Error('Xtream authentication failed: invalid username or password.');
        }

        const [{ text: catText }, { text: streamsText }] = await Promise.all([
          fetchTextWithCorsFallback(
            `${baseUrl}/player_api.php?${qsAuth}&action=get_live_categories`
          ).catch(() => ({ text: '[]' })),
          fetchTextWithCorsFallback(
            `${baseUrl}/player_api.php?${qsAuth}&action=get_live_streams`
          ),
        ]);

        const catMap = new Map<string, string>();
        const cats = JSON.parse(catText) as XtreamCategory[];
        if (Array.isArray(cats)) {
          for (const c of cats) {
            if (c.category_id !== undefined && c.category_name) {
              catMap.set(String(c.category_id), String(c.category_name));
            }
          }
        }

        const streams = JSON.parse(streamsText) as XtreamStreamItem[];
        if (Array.isArray(streams) && streams.length > 0) {
          parsedChannels = streams
            .filter((item) => item.stream_id !== undefined && item.stream_id !== null)
            .map((item, idx) => {
              const streamId = String(item.stream_id);
              const name = (item.name || `Xtream CH ${idx + 1}`).trim();
              const num =
                typeof item.num === 'number' && Number.isFinite(item.num) && item.num > 0
                  ? item.num + 500
                  : 500 + idx;
              const group =
                (item.category_id !== undefined && catMap.get(String(item.category_id))) ||
                'Xtream Live';
              const logo =
                item.stream_icon && isValidStreamUrl(item.stream_icon)
                  ? item.stream_icon.trim()
                  : undefined;
              const streamUrl =
                xtreamOutput === 'm3u8'
                  ? `${baseUrl}/live/${encodeURIComponent(user)}/${encodeURIComponent(pass)}/${encodeURIComponent(streamId)}.m3u8`
                  : `${baseUrl}/${encodeURIComponent(user)}/${encodeURIComponent(pass)}/${encodeURIComponent(streamId)}`;

              return {
                id: `${sourceId}-${streamId}-${idx}`,
                number: num,
                name,
                callsign: buildCallsign(name, idx),
                url: streamUrl,
                format: xtreamOutput === 'm3u8' ? 'hls' : 'auto',
                group,
                logo,
                tvgId: item.epg_channel_id?.trim() || undefined,
                sourceId,
              };
            });
        }
      } catch (apiErr) {
        if (
          apiErr instanceof Error &&
          apiErr.message.includes('invalid username or password')
        ) {
          throw apiErr;
        }
        // Fallback to get.php m3u_plus playlist if player_api.php is unavailable
      }

      if (parsedChannels.length === 0) {
        const m3uPlusUrl = `${baseUrl}/get.php?${qsAuth}&type=m3u_plus&output=${xtreamOutput}`;
        const m3uPayload = await fetchTextWithCorsFallback(m3uPlusUrl);
        fallbackM3uText = m3uPayload.text;
        parsedChannels = parseM3uOrStreamInput(fallbackM3uText, sourceId, 500);
      }

      if (parsedChannels.length === 0) {
        throw new Error('Connected to Xtream server, but zero playable channels were returned.');
      }

      let epgStatusNote = '';
      if (xtreamSyncEpg) {
        const xmltvUrl = `${baseUrl}/xmltv.php?${qsAuth}`;
        try {
          const { text: xmlText } = await fetchTextWithCorsFallback(xmltvUrl);
          const { programs, channelNames } = parseXmltv(
            xmlText,
            buildPreferredChannelKeys(channels, parsedChannels)
          );
          if (programs.length > 0) {
            onImportEpg(programs, channelNames, {
              id: `epg-xtream-${Date.now()}`,
              name: `${sourceLabel} XMLTV`,
              url: xmltvUrl,
              origin: 'xtream',
              playlistSourceId: sourceId,
              playlistSourceName: sourceLabel,
              programCount: programs.length,
              status: 'loaded',
              updatedAt: Date.now(),
            });
            epgStatusNote = ` + ${programs.length} XMLTV guide entries uploaded to EPG guide.`;
          }
        } catch {
          epgStatusNote = ' (XMLTV EPG unavailable on server.)';
        }
      }

      if (fallbackM3uText && autoUploadM3uEpg) {
        const extraEpgUrls = extractEpgUrlsFromM3u(fallbackM3uText, baseUrl);
        if (extraEpgUrls.length > 0) {
          const summary = await syncEpgUrlsFromPlaylist(
            extraEpgUrls,
            sourceId,
            sourceLabel,
            parsedChannels
          );
          epgStatusNote += formatAutoEpgSummary(summary);
        }
      }

      const source: PlaylistSource = {
        id: sourceId,
        name: sourceLabel,
        type: 'xtream',
        url: parsedBase.origin,
        channelCount: parsedChannels.length,
        updatedAt: Date.now(),
      };

      const xtreamPortal: XtreamPortalConnection = {
        id: `xtream-portal-${Date.now()}`,
        sourceId,
        name: sourceLabel,
        baseUrl,
        username: user,
        password: pass,
        updatedAt: Date.now(),
      };

      onImportChannels(source, parsedChannels, xtreamPortal);
      setXtreamPass('');
      setFeedback({
        type: 'ok',
        msg: `Loaded ${parsedChannels.length} Xtream channel(s) from "${source.name}" (Movies & TV Series unlocked in On Demand)${epgStatusNote}`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to connect to Xtream Codes portal.',
      });
    } finally {
      setIsLoadingXtream(false);
    }
  };

  const handleLoadPlaylistUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = playlistUrl.trim();
    if (!trimmed) return;

    setIsLoadingPlaylist(true);
    setFeedback(null);
    try {
      const sourceId = `src-${Date.now()}`;
      const isDirectStream =
        trimmed.toLowerCase().includes('.mpd') ||
        trimmed.toLowerCase().includes('.m3u8') ||
        trimmed.toLowerCase().includes('.mp4');

      // Handle if a direct .xml / .xml.gz EPG link is entered here
      if (isDirectXmlUrl(trimmed)) {
        const { text: xmlText } = await fetchTextWithCorsFallback(trimmed);
        const { programs, channelNames } = parseXmltv(
          xmlText,
          buildPreferredChannelKeys(channels)
        );
        if (programs.length === 0) {
          throw new Error('XMLTV file parsed, but contained zero <programme> entries.');
        }
        const name = playlistName.trim() || deriveEpgSourceName(trimmed);
        onImportEpg(programs, channelNames, {
          id: `epg-url-${Date.now()}`,
          name,
          url: trimmed,
          origin: 'manual_url',
          programCount: programs.length,
          status: 'loaded',
          updatedAt: Date.now(),
        });
        setPlaylistUrl('');
        setPlaylistName('');
        setFeedback({
          type: 'ok',
          msg: `Uploaded "${name}" (${programs.length} programs) to the EPG guide.`,
        });
        return;
      }

      let parsedChannels: Channel[] = [];
      let detectedType: 'm3u' | 'mpd' = 'm3u';
      let extractedEpgUrls: string[] = [];

      if (trimmed.toLowerCase().includes('.mpd')) {
        // Direct MPEG-DASH MPD stream link
        detectedType = 'mpd';
        parsedChannels = parseM3uOrStreamInput(trimmed, sourceId, 200);
        if (parsedChannels.length > 0 && playlistName.trim()) {
          parsedChannels[0].name = playlistName.trim();
        }
      } else {
        const { text, finalUrl, tvgUrlHeader } = await fetchTextWithCorsFallback(trimmed);
        extractedEpgUrls = extractEpgUrlsFromM3u(text, finalUrl, tvgUrlHeader);

        if (text.trim().startsWith('#EXTM3U') || text.includes('#EXTINF:')) {
          parsedChannels = parseM3uOrStreamInput(text, sourceId, 200);
          // Fallback for HLS master/media .m3u8 playlists (#EXT-X-STREAM-INF / #EXT-X-TARGETDURATION)
          if (
            parsedChannels.length === 0 &&
            (trimmed.toLowerCase().includes('.m3u8') ||
              text.includes('#EXT-X-STREAM-INF') ||
              text.includes('#EXT-X-TARGETDURATION'))
          ) {
            parsedChannels = parseM3uOrStreamInput(trimmed, sourceId, 200);
          }
        } else if (isDirectStream) {
          parsedChannels = parseM3uOrStreamInput(trimmed, sourceId, 200);
        } else if (text.includes('<MPD')) {
          detectedType = 'mpd';
          parsedChannels = parseM3uOrStreamInput(trimmed, sourceId, 200);
        } else {
          parsedChannels = parseM3uOrStreamInput(text, sourceId, 200);
        }
      }

      if (parsedChannels.length === 0 && extractedEpgUrls.length === 0) {
        throw new Error('No valid stream URLs found in the provided playlist or link.');
      }

      if (directDrmKey.trim() && parsedChannels.length === 1) {
        const keyVal = directDrmKey.trim();
        parsedChannels[0].drmLicenseKey = keyVal;
        parsedChannels[0].drmLicenseType = /^https?:\/\//i.test(keyVal)
          ? 'com.widevine.alpha'
          : 'org.w3.clearkey';
      }

      const sourceName =
        playlistName.trim() ||
        (detectedType === 'mpd' ? 'Direct MPEG-DASH Feed' : 'Imported M3U Playlist');

      const detectedXtreamPortal =
        parsedChannels.length > 0
          ? detectXtreamPortalFromM3uUrl(
              trimmed,
              sourceId,
              playlistName.trim() || undefined
            )
          : undefined;

      if (parsedChannels.length > 0) {
        const source: PlaylistSource = {
          id: sourceId,
          name: sourceName,
          type: detectedXtreamPortal ? 'xtream' : detectedType,
          url: trimmed,
          channelCount: parsedChannels.length,
          updatedAt: Date.now(),
        };
        onImportChannels(source, parsedChannels, detectedXtreamPortal);
      }

      let epgSummaryMsg = '';
      if (autoUploadM3uEpg) {
        if (extractedEpgUrls.length > 0) {
          const summary = await syncEpgUrlsFromPlaylist(
            extractedEpgUrls,
            sourceId,
            sourceName,
            parsedChannels
          );
          epgSummaryMsg = formatAutoEpgSummary(summary);
        } else if (detectedXtreamPortal) {
          const xtreamEpgUrl = `${detectedXtreamPortal.baseUrl}/xmltv.php?username=${encodeURIComponent(
            detectedXtreamPortal.username
          )}&password=${encodeURIComponent(detectedXtreamPortal.password)}`;
          try {
            const { text: xmlText } = await fetchTextWithCorsFallback(xtreamEpgUrl);
            const { programs, channelNames } = parseXmltv(
              xmlText,
              buildPreferredChannelKeys(channels, parsedChannels)
            );
            if (programs.length > 0) {
              onImportEpg(programs, channelNames, {
                id: `epg-xtream-${Date.now()}`,
                name: `${sourceName} XMLTV`,
                url: xtreamEpgUrl,
                origin: 'm3u_auto',
                playlistSourceId: sourceId,
                playlistSourceName: sourceName,
                programCount: programs.length,
                status: 'loaded',
                updatedAt: Date.now(),
              });
              epgSummaryMsg = ` Auto-uploaded ${programs.length} XMLTV programs to the EPG guide.`;
            }
          } catch {
            // Optional fallback when Xtream M3U header omitted url-tvg
          }
        }
      }

      setPlaylistUrl('');
      setPlaylistName('');
      setDirectDrmKey('');
      setFeedback({
        type: 'ok',
        msg:
          parsedChannels.length > 0
            ? `Loaded ${parsedChannels.length} channel(s) from "${sourceName}".${epgSummaryMsg}`
            : `Processed "${sourceName}".${epgSummaryMsg}`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to load playlist.',
      });
    } finally {
      setIsLoadingPlaylist(false);
    }
  };

  const handleImportRawM3u = async () => {
    if (!rawM3uText.trim()) return;
    setIsLoadingPlaylist(true);
    setFeedback(null);
    try {
      const sourceId = `paste-${Date.now()}`;
      const parsed = parseM3uOrStreamInput(rawM3uText, sourceId, 300);
      const extractedEpgUrls = extractEpgUrlsFromM3u(rawM3uText);

      if (parsed.length === 0 && extractedEpgUrls.length === 0) {
        setFeedback({
          type: 'err',
          msg: 'Could not detect any valid http/https stream or XMLTV links in pasted text.',
        });
        return;
      }

      const sourceName = playlistName.trim() || 'Pasted M3U / Stream Links';
      if (parsed.length > 0) {
        const source: PlaylistSource = {
          id: sourceId,
          name: sourceName,
          type: parsed.every((c) => c.format === 'mpd') ? 'mpd' : 'm3u',
          channelCount: parsed.length,
          updatedAt: Date.now(),
        };
        onImportChannels(source, parsed);
      }

      let epgSummaryMsg = '';
      if (autoUploadM3uEpg && extractedEpgUrls.length > 0) {
        const summary = await syncEpgUrlsFromPlaylist(
          extractedEpgUrls,
          sourceId,
          sourceName,
          parsed
        );
        epgSummaryMsg = formatAutoEpgSummary(summary);
      }

      setRawM3uText('');
      setPlaylistName('');
      setFeedback({
        type: 'ok',
        msg:
          parsed.length > 0
            ? `Added ${parsed.length} channel(s) to receiver memory.${epgSummaryMsg}`
            : `Processed pasted M3U.${epgSummaryMsg}`,
      });
    } finally {
      setIsLoadingPlaylist(false);
    }
  };

  const handlePlaylistFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    if (fileList.length === 0) return;
    setIsLoadingPlaylist(true);
    setFeedback(null);
    try {
      let totalImportedChannels = 0;
      const importedChannelList: Channel[] = [];
      const extractedEpgJobs: Array<{
        urls: string[];
        sourceId: string;
        sourceName: string;
      }> = [];
      let localXmlFilesUploaded = 0;
      let localXmlPrograms = 0;

      const xmlFiles: File[] = [];
      const m3uFiles: File[] = [];

      for (const file of fileList) {
        const lowerName = file.name.toLowerCase();
        if (lowerName.endsWith('.xml') || lowerName.endsWith('.xml.gz') || lowerName.endsWith('.gz')) {
          xmlFiles.push(file);
        } else {
          m3uFiles.push(file);
        }
      }

      for (let i = 0; i < m3uFiles.length; i += 1) {
        const file = m3uFiles[i];
        const buffer = await file.arrayBuffer();
        const content = await decodeBufferWithGzipSupport(buffer);
        const sourceId = `file-${Date.now()}-${i}`;
        const parsed = parseM3uOrStreamInput(content, sourceId, 400 + totalImportedChannels);
        const extractedEpgUrls = extractEpgUrlsFromM3u(content);

        if (parsed.length > 0) {
          const source: PlaylistSource = {
            id: sourceId,
            name: file.name,
            type: 'm3u',
            channelCount: parsed.length,
            updatedAt: Date.now(),
          };
          onImportChannels(source, parsed);
          totalImportedChannels += parsed.length;
          importedChannelList.push(...parsed);
        }

        if (extractedEpgUrls.length > 0) {
          extractedEpgJobs.push({
            urls: extractedEpgUrls,
            sourceId,
            sourceName: file.name,
          });
        }
      }

      const preferredKeys = buildPreferredChannelKeys(channels, importedChannelList);
      if (autoUploadM3uEpg) {
        for (let i = 0; i < xmlFiles.length; i += 1) {
          const xmlFile = xmlFiles[i];
          const buffer = await xmlFile.arrayBuffer();
          const xmlText = await decodeBufferWithGzipSupport(buffer);
          const { programs, channelNames } = parseXmltv(xmlText, preferredKeys);
          if (programs.length === 0) {
            throw new Error(`No <programme> entries found in ${xmlFile.name}.`);
          }
          onImportEpg(programs, channelNames, {
            id: `epg-file-${Date.now()}-${i}`,
            name: xmlFile.name,
            origin: 'file',
            playlistSourceName: m3uFiles[0]?.name,
            programCount: programs.length,
            status: 'loaded',
            updatedAt: Date.now(),
          });
          localXmlFilesUploaded += 1;
          localXmlPrograms += programs.length;
        }
      }

      let remoteEpgSummary = { syncedFiles: 0, failedFiles: 0, totalPrograms: 0 };
      if (autoUploadM3uEpg && extractedEpgJobs.length > 0) {
        for (const job of extractedEpgJobs) {
          const res = await syncEpgUrlsFromPlaylist(
            job.urls,
            job.sourceId,
            job.sourceName,
            importedChannelList
          );
          remoteEpgSummary = {
            syncedFiles: remoteEpgSummary.syncedFiles + res.syncedFiles,
            failedFiles: remoteEpgSummary.failedFiles + res.failedFiles,
            totalPrograms: remoteEpgSummary.totalPrograms + res.totalPrograms,
          };
        }
      }

      if (
        totalImportedChannels === 0 &&
        localXmlFilesUploaded === 0 &&
        extractedEpgJobs.length === 0
      ) {
        throw new Error('No playable streams or XMLTV EPG files/links found in uploaded file(s).');
      }

      const parts: string[] = [];
      if (totalImportedChannels > 0) {
        parts.push(
          `Imported ${totalImportedChannels} channel(s) from ${m3uFiles.map((f) => f.name).join(', ')}.`
        );
      }
      if (localXmlFilesUploaded > 0) {
        parts.push(
          `Uploaded ${localXmlFilesUploaded} local .xml/.xml.gz file(s) (${localXmlPrograms} programs) to the EPG guide.`
        );
      }
      const remoteSummaryText = formatAutoEpgSummary(remoteEpgSummary).trim();
      if (remoteSummaryText) {
        parts.push(remoteSummaryText);
      }

      setFeedback({
        type: 'ok',
        msg: parts.join(' '),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'File import failed.',
      });
    } finally {
      setIsLoadingPlaylist(false);
    }
    e.target.value = '';
  };

  const handleLoadEpgUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = epgUrl.trim();
    if (!trimmed) return;
    setIsLoadingEpg(true);
    setFeedback(null);
    try {
      const { text: xmlText } = await fetchTextWithCorsFallback(trimmed);
      const { programs, channelNames } = parseXmltv(
        xmlText,
        buildPreferredChannelKeys(channels)
      );
      if (programs.length === 0) {
        throw new Error('XMLTV file parsed, but contained zero <programme> entries.');
      }
      const name = deriveEpgSourceName(trimmed);
      onImportEpg(programs, channelNames, {
        id: `epg-url-${Date.now()}`,
        name,
        url: trimmed,
        origin: 'manual_url',
        programCount: programs.length,
        status: 'loaded',
        updatedAt: Date.now(),
      });
      setEpgUrl('');
      setFeedback({
        type: 'ok',
        msg: `Uploaded ${programs.length} XMLTV program listings from "${name}" to the EPG guide.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Failed to load XMLTV EPG.',
      });
    } finally {
      setIsLoadingEpg(false);
    }
  };

  const handleEpgFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    if (fileList.length === 0) return;
    setIsLoadingEpg(true);
    setFeedback(null);
    try {
      let uploadedFiles = 0;
      let totalPrograms = 0;
      const preferredKeys = buildPreferredChannelKeys(channels);
      for (let i = 0; i < fileList.length; i += 1) {
        const file = fileList[i];
        const buffer = await file.arrayBuffer();
        const xmlText = await decodeBufferWithGzipSupport(buffer);
        const { programs, channelNames } = parseXmltv(xmlText, preferredKeys);
        if (programs.length === 0) {
          throw new Error(`No <programme> entries found in ${file.name}.`);
        }
        onImportEpg(programs, channelNames, {
          id: `epg-file-${Date.now()}-${i}`,
          name: file.name,
          origin: 'file',
          programCount: programs.length,
          status: 'loaded',
          updatedAt: Date.now(),
        });
        uploadedFiles += 1;
        totalPrograms += programs.length;
      }
      setFeedback({
        type: 'ok',
        msg: `Uploaded ${totalPrograms} EPG programs from ${uploadedFiles} file(s) to the EPG guide.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'XMLTV parse error.',
      });
    } finally {
      setIsLoadingEpg(false);
    }
    e.target.value = '';
  };

  const handleResyncEpgSource = async (epgSrc: EpgSource) => {
    if (!epgSrc.url) return;
    setResyncingEpgId(epgSrc.id);
    setFeedback(null);
    try {
      const { text: xmlText } = await fetchTextWithCorsFallback(epgSrc.url);
      const { programs, channelNames } = parseXmltv(
        xmlText,
        buildPreferredChannelKeys(channels)
      );
      if (programs.length === 0) {
        throw new Error('XMLTV file parsed, but contained zero <programme> entries.');
      }
      onImportEpg(programs, channelNames, {
        ...epgSrc,
        programCount: programs.length,
        status: 'loaded',
        errorMessage: undefined,
        updatedAt: Date.now(),
      });
      setFeedback({
        type: 'ok',
        msg: `Re-synced "${epgSrc.name}" (${programs.length} programs) to the EPG guide.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sync XMLTV feed.';
      onImportEpg([], {}, {
        ...epgSrc,
        programCount: 0,
        status: 'error',
        errorMessage: msg,
        updatedAt: Date.now(),
      });
      setFeedback({
        type: 'err',
        msg: `Failed to sync "${epgSrc.name}": ${msg}`,
      });
    } finally {
      setResyncingEpgId(null);
    }
  };

  const getOriginLabel = (src: EpgSource) => {
    if (src.origin === 'm3u_auto') {
      return src.playlistSourceName
        ? `Auto from ${src.playlistSourceName}`
        : 'Auto from M3U/M3U8';
    }
    if (src.origin === 'xtream') {
      return src.playlistSourceName
        ? `Xtream (${src.playlistSourceName})`
        : 'Xtream XMLTV';
    }
    if (src.origin === 'file') return 'Local XMLTV File';
    return 'Manual EPG URL';
  };

  return (
    <section
      aria-label="Playlist and EPG Manager"
      className="stb-bevel border-2 overflow-hidden"
      style={{
        backgroundColor: skin.panelBg,
        borderColor: skin.border,
      }}
    >
      <div
        className="p-3 sm:px-4 border-b-2 flex flex-wrap items-center justify-between gap-3"
        style={{
          backgroundColor: skin.headerBg,
          borderColor: skin.border,
        }}
      >
        <div>
          <h2 className="font-pixel text-sm sm:text-base" style={{ color: skin.accent }}>
            M3U / MPD &amp; XMLTV SETUP
          </h2>
          <p className="font-data text-xs mt-0.5" style={{ color: skin.textMuted }}>
            {sources.length} playlist(s) · {epgSources.length} EPG file(s) · {epgCount} guide entries active
          </p>
        </div>

        <button
          type="button"
          onClick={onResetLineup}
          className="min-h-[44px] px-3 border stb-bevel flex items-center gap-1.5 font-data text-xs cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: skin.panelBg,
            borderColor: skin.border,
            color: skin.textPrimary,
          }}
        >
          <RotateCcw className="w-4 h-4" />
          <span>Reset Default Lineup</span>
        </button>
      </div>

      <div className="p-4 space-y-6">
        {feedback && (
          <div
            role="status"
            className="p-3 border-2 font-data text-xs"
            style={{
              backgroundColor: skin.appBg,
              borderColor: feedback.type === 'ok' ? skin.accent : '#F43F5E',
              color: feedback.type === 'ok' ? skin.accent : '#FDA4AF',
            }}
          >
            {feedback.msg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Import M3U / M3U8 / MPD URL, Xtream Codes, or File */}
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setImportMode('url')}
                className="min-h-[44px] px-3 border-2 stb-bevel flex items-center justify-center gap-1.5 font-pixel text-xs cursor-pointer"
                style={{
                  backgroundColor: importMode === 'url' ? skin.accent : skin.cellAltBg,
                  borderColor: importMode === 'url' ? skin.accent : skin.border,
                  color: importMode === 'url' ? skin.accentText : skin.textPrimary,
                }}
              >
                <Link2 className="w-4 h-4 shrink-0" />
                <span>M3U / MPD URL</span>
              </button>

              <button
                type="button"
                onClick={() => setImportMode('xtream')}
                className="min-h-[44px] px-3 border-2 stb-bevel flex items-center justify-center gap-1.5 font-pixel text-xs cursor-pointer"
                style={{
                  backgroundColor: importMode === 'xtream' ? skin.accent : skin.cellAltBg,
                  borderColor: importMode === 'xtream' ? skin.accent : skin.border,
                  color: importMode === 'xtream' ? skin.accentText : skin.textPrimary,
                }}
              >
                <Server className="w-4 h-4 shrink-0" />
                <span>XTREAM CODES</span>
              </button>
            </div>

            {importMode === 'url' ? (
              <>
                <h3 className="font-pixel text-xs" style={{ color: skin.accent }}>
                  ADD M3U / M3U8 PLAYLIST OR MPD LINK
                </h3>

                <form onSubmit={handleLoadPlaylistUrl} className="space-y-3">
                  <div>
                    <label className="block font-data text-xs mb-1" style={{ color: skin.textMuted }}>
                      Playlist or Station Name (optional)
                    </label>
                    <input
                      type="text"
                      value={playlistName}
                      onChange={(e) => setPlaylistName(e.target.value)}
                      placeholder="e.g. Retro Movies M3U or Live DASH"
                      className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none focus:ring-2"
                      style={{
                        backgroundColor: skin.appBg,
                        borderColor: skin.border,
                        color: skin.textPrimary,
                      }}
                    />
                  </div>

                  <div>
                    <label className="block font-data text-xs mb-1" style={{ color: skin.textMuted }}>
                      M3U / M3U8 / MPD Stream URL (auto-imports embedded .xml / .xml.gz EPG links)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="url"
                        required
                        value={playlistUrl}
                        onChange={(e) => setPlaylistUrl(e.target.value)}
                        placeholder="https://example.com/playlist.m3u or .m3u8"
                        className="flex-1 min-h-[44px] px-3 font-data text-xs border focus:outline-none focus:ring-2"
                        style={{
                          backgroundColor: skin.appBg,
                          borderColor: skin.border,
                          color: skin.textPrimary,
                        }}
                      />
                      <button
                        type="submit"
                        disabled={isLoadingPlaylist}
                        className="min-h-[44px] px-4 flex items-center justify-center gap-1.5 font-pixel text-xs stb-bevel cursor-pointer whitespace-nowrap disabled:opacity-60"
                        style={{
                          backgroundColor: skin.accent,
                          color: skin.accentText,
                        }}
                      >
                        <Link2 className="w-4 h-4" />
                        <span>{isLoadingPlaylist ? 'LOADING...' : 'LOAD URL'}</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-data text-xs mb-1" style={{ color: skin.textMuted }}>
                      ClearKey (kid:key) or License Server URL (required for encrypted MPD)
                    </label>
                    <input
                      type="text"
                      value={directDrmKey}
                      onChange={(e) => setDirectDrmKey(e.target.value)}
                      required={playlistUrl.trim().toLowerCase().includes('.mpd')}
                      placeholder="e.g. hexKeyId:hexKey or https://license.example.com"
                      className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none focus:ring-2"
                      style={{
                        backgroundColor: skin.appBg,
                        borderColor: skin.border,
                        color: skin.textPrimary,
                      }}
                    />
                  </div>
                </form>
              </>
            ) : (
              <>
                <h3 className="font-pixel text-xs" style={{ color: skin.accent }}>
                  XTREAM CODES PORTAL LOGIN
                </h3>

                <form onSubmit={handleLoadXtream} className="space-y-3">
                  <div>
                    <label className="block font-data text-xs mb-1" style={{ color: skin.textMuted }}>
                      Provider Name (optional)
                    </label>
                    <input
                      type="text"
                      value={xtreamName}
                      onChange={(e) => setXtreamName(e.target.value)}
                      placeholder="e.g. Living Room IPTV"
                      className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none focus:ring-2"
                      style={{
                        backgroundColor: skin.appBg,
                        borderColor: skin.border,
                        color: skin.textPrimary,
                      }}
                    />
                  </div>

                  <div>
                    <label className="block font-data text-xs mb-1" style={{ color: skin.textMuted }}>
                      Server URL (http://host:port or https://domain)
                    </label>
                    <input
                      type="text"
                      required
                      value={xtreamServer}
                      onChange={(e) => setXtreamServer(e.target.value)}
                      placeholder="http://portal.example.com:8080"
                      className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none focus:ring-2"
                      style={{
                        backgroundColor: skin.appBg,
                        borderColor: skin.border,
                        color: skin.textPrimary,
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-data text-xs mb-1" style={{ color: skin.textMuted }}>
                        Username
                      </label>
                      <input
                        type="text"
                        required
                        autoComplete="username"
                        value={xtreamUser}
                        onChange={(e) => setXtreamUser(e.target.value)}
                        placeholder="Username"
                        className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none focus:ring-2"
                        style={{
                          backgroundColor: skin.appBg,
                          borderColor: skin.border,
                          color: skin.textPrimary,
                        }}
                      />
                    </div>

                    <div>
                      <label className="block font-data text-xs mb-1" style={{ color: skin.textMuted }}>
                        Password
                      </label>
                      <div className="relative flex items-center">
                        <input
                          type={showXtreamPass ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={xtreamPass}
                          onChange={(e) => setXtreamPass(e.target.value)}
                          placeholder="Password"
                          className="w-full min-h-[44px] pl-3 pr-11 font-data text-xs border focus:outline-none focus:ring-2"
                          style={{
                            backgroundColor: skin.appBg,
                            borderColor: skin.border,
                            color: skin.textPrimary,
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowXtreamPass((v) => !v)}
                          aria-label={showXtreamPass ? 'Hide password' : 'Show password'}
                          className="absolute right-0 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                          style={{ color: skin.textMuted }}
                        >
                          {showXtreamPass ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="xtream-output-select"
                        className="font-data text-xs whitespace-nowrap"
                        style={{ color: skin.textMuted }}
                      >
                        Output:
                      </label>
                      <select
                        id="xtream-output-select"
                        value={xtreamOutput}
                        onChange={(e) => setXtreamOutput(e.target.value as 'm3u8' | 'ts')}
                        className="min-h-[44px] px-2.5 font-data text-xs border cursor-pointer"
                        style={{
                          backgroundColor: skin.appBg,
                          borderColor: skin.border,
                          color: skin.textPrimary,
                        }}
                      >
                        <option value="m3u8">HLS (.m3u8)</option>
                        <option value="ts">MPEG-TS / Auto</option>
                      </select>
                    </div>

                    <label
                      className="min-h-[44px] inline-flex items-center gap-2 font-data text-xs cursor-pointer"
                      style={{ color: skin.textPrimary }}
                    >
                      <input
                        type="checkbox"
                        checked={xtreamSyncEpg}
                        onChange={(e) => setXtreamSyncEpg(e.target.checked)}
                        className="w-4 h-4 accent-amber-400 cursor-pointer"
                      />
                      <span>Sync XMLTV EPG</span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoadingXtream}
                    className="w-full min-h-[44px] px-4 flex items-center justify-center gap-2 font-pixel text-xs stb-bevel cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: skin.accent,
                      color: skin.accentText,
                    }}
                  >
                    <Server className="w-4 h-4" />
                    <span>{isLoadingXtream ? 'CONNECTING XTREAM...' : 'CONNECT XTREAM CODES'}</span>
                  </button>
                </form>
              </>
            )}

            {/* Upload Local M3U / M3U8 (+ optional companion XML / XML.GZ) */}
            <div className="pt-2 border-t space-y-2.5" style={{ borderColor: skin.border }}>
              <label
                className="min-h-[44px] inline-flex items-center gap-2 font-data text-xs cursor-pointer"
                style={{ color: skin.textPrimary }}
              >
                <input
                  type="checkbox"
                  checked={autoUploadM3uEpg}
                  onChange={(e) => setAutoUploadM3uEpg(e.target.checked)}
                  className="w-4 h-4 accent-amber-400 cursor-pointer"
                />
                <span>
                  Auto-upload .XML / .XML.GZ files &amp; links from .M3U / .M3U8 to EPG Guide
                </span>
              </label>

              <div>
                <label
                  className="min-h-[44px] px-4 border stb-bevel inline-flex items-center gap-2 font-data text-xs cursor-pointer"
                  style={{
                    backgroundColor: skin.headerBg,
                    borderColor: skin.border,
                    color: skin.textPrimary,
                  }}
                >
                  <FileUp className="w-4 h-4" />
                  <span>Upload Local .M3U / .M3U8 File(s)</span>
                  <input
                    type="file"
                    multiple
                    accept=".m3u,.m3u8,.txt,.xml,.gz,.xml.gz"
                    onChange={handlePlaylistFile}
                    className="sr-only"
                  />
                </label>
                <p className="font-data text-[11px] mt-1.5" style={{ color: skin.textMuted }}>
                  Every .M3U / .M3U8 file or link automatically extracts embedded .xml / .xml.gz EPG files &amp; links (or companion selected .xml/.xml.gz files) and uploads them directly to the EPG Guide.
                </p>
              </div>
            </div>

            {/* Paste Raw M3U / Links */}
            <div className="space-y-2 pt-2 border-t" style={{ borderColor: skin.border }}>
              <label className="block font-data text-xs" style={{ color: skin.textMuted }}>
                Or Paste Raw #EXTM3U Text / Direct .MPD Link
              </label>
              <textarea
                rows={4}
                value={rawM3uText}
                onChange={(e) => setRawM3uText(e.target.value)}
                placeholder={'#EXTM3U url-tvg="https://example.com/epg.xml.gz"\n#EXTINF:-1 tvg-chno="201" group-title="DASH",My Channel\nhttps://example.com/manifest.mpd'}
                className="w-full p-2.5 font-data text-xs border focus:outline-none focus:ring-2"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
              />
              <button
                type="button"
                disabled={isLoadingPlaylist}
                onClick={handleImportRawM3u}
                className="min-h-[44px] px-4 border stb-bevel font-pixel text-xs cursor-pointer disabled:opacity-60"
                style={{
                  backgroundColor: skin.headerBg,
                  borderColor: skin.border,
                  color: skin.accent,
                }}
              >
                {isLoadingPlaylist ? 'IMPORTING...' : 'PARSE & ADD STREAMS'}
              </button>
            </div>
          </div>

          {/* XMLTV EPG Importer, EPG List, & Loaded Sources */}
          <div className="space-y-5">
            <div className="space-y-3">
              <h3 className="font-pixel text-xs" style={{ color: skin.accent }}>
                XMLTV ELECTRONIC PROGRAM GUIDE
              </h3>

              <form onSubmit={handleLoadEpgUrl} className="space-y-2">
                <label className="block font-data text-xs" style={{ color: skin.textMuted }}>
                  XMLTV Guide URL (.xml or .xml.gz)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    required
                    value={epgUrl}
                    onChange={(e) => setEpgUrl(e.target.value)}
                    placeholder="https://example.com/epg.xml or epg.xml.gz"
                    className="flex-1 min-h-[44px] px-3 font-data text-xs border focus:outline-none focus:ring-2"
                    style={{
                      backgroundColor: skin.appBg,
                      borderColor: skin.border,
                      color: skin.textPrimary,
                    }}
                  />
                  <button
                    type="submit"
                    disabled={isLoadingEpg}
                    className="min-h-[44px] px-4 font-pixel text-xs stb-bevel cursor-pointer whitespace-nowrap disabled:opacity-60"
                    style={{
                      backgroundColor: skin.accent,
                      color: skin.accentText,
                    }}
                  >
                    {isLoadingEpg ? 'SYNCING...' : 'LOAD EPG'}
                  </button>
                </div>
              </form>

              <div>
                <label
                  className="min-h-[44px] px-4 border stb-bevel inline-flex items-center gap-2 font-data text-xs cursor-pointer"
                  style={{
                    backgroundColor: skin.headerBg,
                    borderColor: skin.border,
                    color: skin.textPrimary,
                  }}
                >
                  <FileUp className="w-4 h-4" />
                  <span>Upload Local XMLTV (.xml / .xml.gz)</span>
                  <input
                    type="file"
                    multiple
                    accept=".xml,.gz,.xml.gz,application/gzip,application/x-gzip,text/xml,application/xml"
                    onChange={handleEpgFile}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {/* EPG List */}
            <div className="space-y-2 pt-3 border-t" style={{ borderColor: skin.border }}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-pixel text-xs" style={{ color: skin.accent }}>
                  EPG LIST ({epgSources.length})
                </h3>
                <span className="font-data text-[11px]" style={{ color: skin.textMuted }}>
                  {epgCount} entries in guide
                </span>
              </div>

              {epgSources.length === 0 ? (
                <div
                  className="p-3 border font-data text-xs"
                  style={{
                    backgroundColor: skin.cellAltBg,
                    borderColor: skin.border,
                    color: skin.textMuted,
                  }}
                >
                  No .xml / .xml.gz EPG files added yet. Importing an .m3u / .m3u8 file or link automatically uploads its .xml / .xml.gz files &amp; links to the EPG Guide.
                </div>
              ) : (
                <div
                  className="divide-y border max-h-[220px] overflow-y-auto retro-scroll"
                  style={{ borderColor: skin.border }}
                >
                  {epgSources.map((epg) => (
                    <div
                      key={epg.id}
                      className="p-2.5 flex items-center justify-between gap-2"
                      style={{ backgroundColor: skin.cellAltBg }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className="font-osd text-lg truncate"
                            style={{ color: skin.textPrimary }}
                          >
                            {epg.name}
                          </span>
                          <span
                            className="font-pixel text-[9px] px-1.5 py-0.5 border shrink-0"
                            style={{
                              borderColor:
                                epg.status === 'error' ? '#F43F5E' : skin.accent,
                              color: epg.status === 'error' ? '#FDA4AF' : skin.accent,
                              backgroundColor: skin.appBg,
                            }}
                          >
                            {epg.status === 'error' ? 'ERROR' : 'SYNCED'}
                          </span>
                        </div>
                        <div
                          className="font-data text-[11px] truncate"
                          style={{ color: skin.textMuted }}
                        >
                          {getOriginLabel(epg)} · {epg.programCount} programs
                        </div>
                        {epg.url && (
                          <div
                            className="font-data text-[10px] truncate opacity-80"
                            style={{ color: skin.textMuted }}
                          >
                            {epg.url}
                          </div>
                        )}
                        {epg.status === 'error' && epg.errorMessage && (
                          <div className="font-data text-[10px] text-rose-400 truncate mt-0.5">
                            {epg.errorMessage}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {epg.url && (
                          <button
                            type="button"
                            disabled={resyncingEpgId === epg.id}
                            onClick={() => handleResyncEpgSource(epg)}
                            aria-label={`Sync ${epg.name}`}
                            title="Re-sync XMLTV EPG"
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center border cursor-pointer disabled:opacity-50"
                            style={{
                              backgroundColor: skin.panelBg,
                              borderColor: skin.border,
                              color: skin.accent,
                            }}
                          >
                            <RefreshCw
                              className={`w-4 h-4 ${
                                resyncingEpgId === epg.id ? 'animate-spin' : ''
                              }`}
                            />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemoveEpgSource(epg.id)}
                          aria-label={`Remove ${epg.name} from EPG list`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center border cursor-pointer text-rose-400"
                          style={{
                            backgroundColor: skin.panelBg,
                            borderColor: skin.border,
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Active Playlist Sources */}
            <div className="space-y-2 pt-3 border-t" style={{ borderColor: skin.border }}>
              <h3 className="font-pixel text-xs" style={{ color: skin.accent }}>
                ACTIVE SOURCES IN RECEIVER
              </h3>

              <div className="divide-y border" style={{ borderColor: skin.border }}>
                {sources.map((src) => {
                  const isBuiltin = src.type === 'builtin';
                  const isDemoHidden = isBuiltin && !showBuiltinDemo;
                  return (
                    <div
                      key={src.id}
                      className="p-3 flex items-center justify-between gap-2"
                      style={{ backgroundColor: skin.cellAltBg }}
                    >
                      <div className="min-w-0">
                        <div
                          className={`font-osd text-xl truncate ${
                            isDemoHidden ? 'opacity-60' : ''
                          }`}
                          style={{ color: skin.textPrimary }}
                        >
                          {src.name}
                        </div>
                        <div className="font-data text-xs truncate" style={{ color: skin.textMuted }}>
                          {src.type.toUpperCase()} · {src.channelCount} channels
                          {isDemoHidden ? ' · Hidden on Guide & Channels' : ''}
                        </div>
                      </div>

                      {isBuiltin && onToggleBuiltinDemo ? (
                        <button
                          type="button"
                          onClick={onToggleBuiltinDemo}
                          aria-pressed={!showBuiltinDemo}
                          aria-label={
                            showBuiltinDemo
                              ? `Hide ${src.name} channels and categories`
                              : `Show ${src.name} channels and categories`
                          }
                          className="min-h-[44px] px-3 flex items-center justify-center gap-1.5 border stb-bevel font-data text-xs font-medium cursor-pointer shrink-0 whitespace-nowrap"
                          style={{
                            backgroundColor: showBuiltinDemo ? skin.panelBg : skin.accent,
                            borderColor: showBuiltinDemo ? skin.border : skin.accent,
                            color: showBuiltinDemo ? skin.textPrimary : skin.accentText,
                          }}
                        >
                          {showBuiltinDemo ? (
                            <>
                              <EyeOff className="w-4 h-4 shrink-0" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-4 h-4 shrink-0" />
                              <span>Show</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onRemoveSource(src.id)}
                          aria-label={`Remove ${src.name}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center border cursor-pointer shrink-0 text-rose-400"
                          style={{
                            backgroundColor: skin.panelBg,
                            borderColor: skin.border,
                          }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
