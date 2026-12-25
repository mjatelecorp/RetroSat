import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Clapperboard,
  Film,
  Play,
  RefreshCw,
  Search,
  Server,
  Star,
  Tv,
} from 'lucide-react';
import type {
  Channel,
  ReceiverSkin,
  ScheduledQueueItem,
  XtreamCategory,
  XtreamEpisodeItem,
  XtreamPortalConnection,
  XtreamSeriesItem,
  XtreamVodItem,
} from '../types/iptv';
import { detectStreamFormat, isValidStreamUrl } from '../utils/m3uParser';

interface OnDemandHubProps {
  xtreamPortals: XtreamPortalConnection[];
  skin: ReceiverSkin;
  activeOnDemandChannel: Channel | null;
  onPlayOnDemand: (channel: Channel) => void;
  onOpenXtreamLogin: () => void;
}

type OnDemandTab = 'movies' | 'series';
type OnDemandSort = 'default' | 'asc' | 'desc' | 'rating';

interface VodDetailInfo {
  plot?: string;
  cast?: string;
  director?: string;
  genre?: string;
  releaseDate?: string;
  duration?: string;
  rating?: string;
  cover?: string;
}

interface SeriesDetailState {
  item: XtreamSeriesItem;
  seasons: number[];
  episodesBySeason: Record<string, XtreamEpisodeItem[]>;
  info: VodDetailInfo;
}

async function fetchJsonWithCorsFallback(url: string): Promise<unknown> {
  try {
    const direct = await fetch(url);
    if (direct.ok) {
      return await direct.json();
    }
  } catch {
    // Fallback to CORS proxy for remote Xtream portals
  }

  const proxied = await fetch(`/api/proxy?url=${encodeURIComponent(url)}`);
  if (!proxied.ok) {
    let message = `Xtream server returned HTTP ${proxied.status}`;
    try {
      const errJson = (await proxied.json()) as { error?: string };
      if (errJson.error) message = errJson.error;
    } catch {
      // ignore json error
    }
    throw new Error(message);
  }
  return await proxied.json();
}

function PosterArtwork({
  src,
  title,
  badge,
  skin,
}: {
  src?: string;
  title: string;
  badge?: string;
  skin: ReceiverSkin;
}) {
  const [failed, setFailed] = useState(false);
  const validSrc = src && isValidStreamUrl(src) && !failed ? src : undefined;

  return (
    <div
      className="relative w-full aspect-[2/3] overflow-hidden border-b flex items-center justify-center"
      style={{
        borderColor: skin.border,
        background: `linear-gradient(160deg, ${skin.headerBg} 0%, ${skin.appBg} 100%)`,
      }}
    >
      {validSrc ? (
        <img
          src={validSrc}
          alt={title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
        />
      ) : (
        <div className="p-3 text-center flex flex-col items-center justify-center gap-2">
          <Film className="w-8 h-8 opacity-60" style={{ color: skin.accent }} />
          <span
            className="font-osd text-lg leading-tight line-clamp-3"
            style={{ color: skin.textPrimary }}
          >
            {title}
          </span>
        </div>
      )}

      {badge && (
        <span
          className="absolute top-1.5 right-1.5 px-1.5 py-0.5 font-pixel text-[9px] border uppercase"
          style={{
            backgroundColor: `${skin.appBg}dd`,
            borderColor: skin.border,
            color: skin.accent,
          }}
        >
          {badge}
        </span>
      )}
    </div>
  );
}

export const OnDemandHub: React.FC<OnDemandHubProps> = ({
  xtreamPortals,
  skin,
  activeOnDemandChannel,
  onPlayOnDemand,
  onOpenXtreamLogin,
}) => {
  const [selectedPortalId, setSelectedPortalId] = useState<string>(
    () => xtreamPortals[0]?.id ?? ''
  );
  const [tab, setTab] = useState<OnDemandTab>('movies');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<OnDemandSort>('default');
  const [visibleCount, setVisibleCount] = useState(60);

  const [vodCache, setVodCache] = useState<
    Record<string, { categories: XtreamCategory[]; items: XtreamVodItem[] }>
  >({});
  const [seriesCache, setSeriesCache] = useState<
    Record<string, { categories: XtreamCategory[]; items: XtreamSeriesItem[] }>
  >({});

  const [isLoadingCatalog, setIsLoadingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [selectedMovie, setSelectedMovie] = useState<{
    item: XtreamVodItem;
    info: VodDetailInfo;
  } | null>(null);
  const [selectedSeries, setSelectedSeries] = useState<SeriesDetailState | null>(null);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  const activePortal = useMemo(() => {
    if (xtreamPortals.length === 0) return null;
    return (
      xtreamPortals.find((p) => p.id === selectedPortalId) ?? xtreamPortals[0]
    );
  }, [xtreamPortals, selectedPortalId]);

  useEffect(() => {
    if (xtreamPortals.length > 0 && !xtreamPortals.some((p) => p.id === selectedPortalId)) {
      setSelectedPortalId(xtreamPortals[0].id);
    }
  }, [xtreamPortals, selectedPortalId]);

  const loadPortalCatalog = useCallback(
    async (portal: XtreamPortalConnection, targetTab: OnDemandTab, force = false) => {
      if (!force) {
        if (targetTab === 'movies' && vodCache[portal.id]) return;
        if (targetTab === 'series' && seriesCache[portal.id]) return;
      }

      setIsLoadingCatalog(true);
      setCatalogError(null);
      const qsAuth = `username=${encodeURIComponent(
        portal.username
      )}&password=${encodeURIComponent(portal.password)}`;

      try {
        if (targetTab === 'movies') {
          const [catRaw, vodRaw] = await Promise.all([
            fetchJsonWithCorsFallback(
              `${portal.baseUrl}/player_api.php?${qsAuth}&action=get_vod_categories`
            ).catch(() => []),
            fetchJsonWithCorsFallback(
              `${portal.baseUrl}/player_api.php?${qsAuth}&action=get_vod_streams`
            ),
          ]);

          const categories: XtreamCategory[] = Array.isArray(catRaw)
            ? catRaw
                .filter(
                  (c): c is { category_id?: string | number; category_name?: string } =>
                    Boolean(c && typeof c === 'object')
                )
                .map((c) => ({
                  category_id: String(c.category_id ?? ''),
                  category_name: String(c.category_name ?? 'Movies'),
                }))
                .filter((c) => c.category_id)
            : [];

          const items: XtreamVodItem[] = Array.isArray(vodRaw)
            ? vodRaw
                .filter(
                  (v): v is Record<string, unknown> =>
                    Boolean(v && typeof v === 'object' && v.stream_id !== undefined)
                )
                .map((v) => ({
                  stream_id: String(v.stream_id),
                  name: String(v.name || 'Untitled Movie').trim(),
                  stream_icon:
                    typeof v.stream_icon === 'string' ? v.stream_icon.trim() : undefined,
                  rating: v.rating !== undefined ? String(v.rating) : undefined,
                  added: v.added !== undefined ? String(v.added) : undefined,
                  category_id:
                    v.category_id !== undefined ? String(v.category_id) : undefined,
                  container_extension:
                    typeof v.container_extension === 'string' && v.container_extension.trim()
                      ? v.container_extension.trim()
                      : 'mp4',
                  direct_source:
                    typeof v.direct_source === 'string' ? v.direct_source.trim() : undefined,
                }))
            : [];

          setVodCache((prev) => ({
            ...prev,
            [portal.id]: { categories, items },
          }));
        } else {
          const [catRaw, seriesRaw] = await Promise.all([
            fetchJsonWithCorsFallback(
              `${portal.baseUrl}/player_api.php?${qsAuth}&action=get_series_categories`
            ).catch(() => []),
            fetchJsonWithCorsFallback(
              `${portal.baseUrl}/player_api.php?${qsAuth}&action=get_series`
            ),
          ]);

          const categories: XtreamCategory[] = Array.isArray(catRaw)
            ? catRaw
                .filter(
                  (c): c is { category_id?: string | number; category_name?: string } =>
                    Boolean(c && typeof c === 'object')
                )
                .map((c) => ({
                  category_id: String(c.category_id ?? ''),
                  category_name: String(c.category_name ?? 'TV Series'),
                }))
                .filter((c) => c.category_id)
            : [];

          const items: XtreamSeriesItem[] = Array.isArray(seriesRaw)
            ? seriesRaw
                .filter(
                  (s): s is Record<string, unknown> =>
                    Boolean(s && typeof s === 'object' && s.series_id !== undefined)
                )
                .map((s) => ({
                  series_id: String(s.series_id),
                  name: String(s.name || 'Untitled Series').trim(),
                  cover: typeof s.cover === 'string' ? s.cover.trim() : undefined,
                  plot: typeof s.plot === 'string' ? s.plot.trim() : undefined,
                  cast: typeof s.cast === 'string' ? s.cast.trim() : undefined,
                  director: typeof s.director === 'string' ? s.director.trim() : undefined,
                  genre: typeof s.genre === 'string' ? s.genre.trim() : undefined,
                  releaseDate:
                    typeof s.releaseDate === 'string' ? s.releaseDate.trim() : undefined,
                  rating: s.rating !== undefined ? String(s.rating) : undefined,
                  category_id:
                    s.category_id !== undefined ? String(s.category_id) : undefined,
                }))
            : [];

          setSeriesCache((prev) => ({
            ...prev,
            [portal.id]: { categories, items },
          }));
        }
      } catch (err) {
        setCatalogError(
          err instanceof Error
            ? err.message
            : 'Unable to fetch On Demand catalog from Xtream portal.'
        );
      } finally {
        setIsLoadingCatalog(false);
      }
    },
    [vodCache, seriesCache]
  );

  useEffect(() => {
    if (!activePortal) return;
    loadPortalCatalog(activePortal, tab);
  }, [activePortal, tab, loadPortalCatalog]);

  const currentVod = activePortal ? vodCache[activePortal.id] : undefined;
  const currentSeries = activePortal ? seriesCache[activePortal.id] : undefined;

  const categories = useMemo(() => {
    return tab === 'movies'
      ? currentVod?.categories ?? []
      : currentSeries?.categories ?? [];
  }, [tab, currentVod, currentSeries]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.category_id, c.category_name);
    }
    return map;
  }, [categories]);

  const filteredMovies = useMemo(() => {
    if (!currentVod) return [];
    const q = query.trim().toLowerCase();
    const list = currentVod.items.filter((m) => {
      if (selectedCategory !== 'all' && m.category_id !== selectedCategory) {
        return false;
      }
      if (q && !m.name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    if (sortBy === 'default') return list;
    const sorted = [...list];
    if (sortBy === 'asc') {
      sorted.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    } else if (sortBy === 'desc') {
      sorted.sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }));
    } else if (sortBy === 'rating') {
      sorted.sort((a, b) => (parseFloat(b.rating || '0') || 0) - (parseFloat(a.rating || '0') || 0));
    }
    return sorted;
  }, [currentVod, selectedCategory, query, sortBy]);

  const filteredSeries = useMemo(() => {
    if (!currentSeries) return [];
    const q = query.trim().toLowerCase();
    const list = currentSeries.items.filter((s) => {
      if (selectedCategory !== 'all' && s.category_id !== selectedCategory) {
        return false;
      }
      if (
        q &&
        !s.name.toLowerCase().includes(q) &&
        !(s.genre || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (sortBy === 'default') return list;
    const sorted = [...list];
    if (sortBy === 'asc') {
      sorted.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    } else if (sortBy === 'desc') {
      sorted.sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }));
    } else if (sortBy === 'rating') {
      sorted.sort((a, b) => (parseFloat(b.rating || '0') || 0) - (parseFloat(a.rating || '0') || 0));
    }
    return sorted;
  }, [currentSeries, selectedCategory, query, sortBy]);

  const playVodMovie = (item: XtreamVodItem, info?: VodDetailInfo) => {
    if (!activePortal) return;
    const ext = (item.container_extension || 'mp4').replace(/^\./, '');
    const defaultUrl = `${activePortal.baseUrl}/movie/${encodeURIComponent(
      activePortal.username
    )}/${encodeURIComponent(activePortal.password)}/${encodeURIComponent(
      item.stream_id
    )}.${ext}`;
    const streamUrl =
      item.direct_source && isValidStreamUrl(item.direct_source)
        ? item.direct_source
        : defaultUrl;

    onPlayOnDemand({
      id: `vod-${activePortal.id}-${item.stream_id}`,
      number: 0,
      name: item.name,
      callsign: 'VOD',
      url: streamUrl,
      format: detectStreamFormat(streamUrl),
      group:
        (item.category_id && categoryNameMap.get(item.category_id)) ||
        'On Demand · Movies',
      logo: info?.cover || item.stream_icon,
      subtitle: info?.genre || info?.plot || 'Xtream On Demand Movie',
      isOnDemand: true,
    });
  };

  const openMovieDetail = async (item: XtreamVodItem) => {
    if (!activePortal) return;
    setSelectedMovie({
      item,
      info: { cover: item.stream_icon, rating: item.rating },
    });
    setIsLoadingDetail(true);
    try {
      const qsAuth = `username=${encodeURIComponent(
        activePortal.username
      )}&password=${encodeURIComponent(activePortal.password)}`;
      const json = (await fetchJsonWithCorsFallback(
        `${activePortal.baseUrl}/player_api.php?${qsAuth}&action=get_vod_info&vod_id=${encodeURIComponent(
          item.stream_id
        )}`
      )) as {
        info?: {
          movie_image?: string;
          plot?: string;
          cast?: string;
          director?: string;
          genre?: string;
          releasedate?: string;
          duration?: string;
          rating?: string | number;
        };
      };
      if (json.info) {
        setSelectedMovie({
          item,
          info: {
            plot: json.info.plot,
            cast: json.info.cast,
            director: json.info.director,
            genre: json.info.genre,
            releaseDate: json.info.releasedate,
            duration: json.info.duration,
            rating: json.info.rating !== undefined ? String(json.info.rating) : item.rating,
            cover: json.info.movie_image || item.stream_icon,
          },
        });
      }
    } catch {
      // Keep basic item details if get_vod_info isn't supported on this portal
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const openSeriesDetail = async (item: XtreamSeriesItem) => {
    if (!activePortal) return;
    setSelectedSeries({
      item,
      seasons: [],
      episodesBySeason: {},
      info: {
        plot: item.plot,
        cast: item.cast,
        director: item.director,
        genre: item.genre,
        releaseDate: item.releaseDate,
        rating: item.rating,
        cover: item.cover,
      },
    });
    setIsLoadingDetail(true);

    try {
      const qsAuth = `username=${encodeURIComponent(
        activePortal.username
      )}&password=${encodeURIComponent(activePortal.password)}`;
      const json = (await fetchJsonWithCorsFallback(
        `${activePortal.baseUrl}/player_api.php?${qsAuth}&action=get_series_info&series_id=${encodeURIComponent(
          item.series_id
        )}`
      )) as {
        info?: {
          name?: string;
          cover?: string;
          plot?: string;
          genre?: string;
          releaseDate?: string;
          cast?: string;
          director?: string;
          rating?: string | number;
        };
        episodes?: Record<
          string,
          Array<{
            id?: string | number;
            episode_num?: number | string;
            title?: string;
            container_extension?: string;
            season?: number;
            info?: {
              duration?: string;
              plot?: string;
              movie_image?: string;
            };
          }>
        >;
      };

      const episodesBySeason: Record<string, XtreamEpisodeItem[]> = {};
      const seasonNumbers: number[] = [];

      if (json.episodes && typeof json.episodes === 'object') {
        for (const [seasonKey, epList] of Object.entries(json.episodes)) {
          if (!Array.isArray(epList) || epList.length === 0) continue;
          const sNum = Number(seasonKey) || 1;
          seasonNumbers.push(sNum);
          episodesBySeason[String(sNum)] = epList
            .filter((ep) => ep.id !== undefined)
            .map((ep, idx) => ({
              id: String(ep.id),
              episode_num: Number(ep.episode_num) || idx + 1,
              season: Number(ep.season) || sNum,
              title: (ep.title || `Episode ${idx + 1}`).trim(),
              container_extension: (ep.container_extension || 'mp4').replace(/^\./, ''),
              duration: ep.info?.duration,
              plot: ep.info?.plot,
              thumbnail: ep.info?.movie_image,
            }));
        }
      }

      seasonNumbers.sort((a, b) => a - b);
      setSelectedSeason(seasonNumbers[0] ?? 1);
      setSelectedSeries({
        item,
        seasons: seasonNumbers,
        episodesBySeason,
        info: {
          plot: json.info?.plot || item.plot,
          cast: json.info?.cast || item.cast,
          director: json.info?.director || item.director,
          genre: json.info?.genre || item.genre,
          releaseDate: json.info?.releaseDate || item.releaseDate,
          rating:
            json.info?.rating !== undefined ? String(json.info.rating) : item.rating,
          cover: json.info?.cover || item.cover,
        },
      });
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Unable to load series episodes.'
      );
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const playSeriesEpisode = (
    series: SeriesDetailState,
    seasonEps: XtreamEpisodeItem[],
    epIndex: number
  ) => {
    if (!activePortal || !seasonEps[epIndex]) return;
    const queue: ScheduledQueueItem[] = seasonEps.slice(epIndex).map((ep) => {
      const epUrl = `${activePortal.baseUrl}/series/${encodeURIComponent(
        activePortal.username
      )}/${encodeURIComponent(activePortal.password)}/${encodeURIComponent(ep.id)}.${
        ep.container_extension || 'mp4'
      }`;
      return {
        id: ep.id,
        title: `${series.item.name} · S${String(ep.season).padStart(2, '0')}E${String(
          ep.episode_num
        ).padStart(2, '0')} — ${ep.title}`,
        subtitle: ep.plot || series.info.genre || 'TV Series On Demand',
        url: epUrl,
        format: detectStreamFormat(epUrl),
        thumbnail: ep.thumbnail || series.info.cover,
        durationSec: 2700,
      };
    });

    const first = queue[0];
    onPlayOnDemand({
      id: `series-${activePortal.id}-${series.item.series_id}-${first.id}`,
      number: 0,
      name: first.title,
      callsign: 'SERIES',
      url: first.url,
      format: first.format,
      group: 'On Demand · TV Series',
      logo: series.info.cover,
      subtitle: first.subtitle,
      isOnDemand: true,
      playlistItems: queue,
    });
  };

  if (xtreamPortals.length === 0) {
    return (
      <section
        aria-label="On Demand"
        className="stb-bevel border-2 overflow-hidden"
        style={{
          backgroundColor: skin.panelBg,
          borderColor: skin.border,
        }}
      >
        <div
          className="p-3 sm:px-4 border-b-2 flex items-center justify-between gap-3"
          style={{
            backgroundColor: skin.headerBg,
            borderColor: skin.border,
          }}
        >
          <div>
            <h2 className="font-pixel text-sm sm:text-base" style={{ color: skin.accent }}>
              ON DEMAND
            </h2>
            <p className="font-data text-xs mt-0.5" style={{ color: skin.textMuted }}>
              Movies &amp; TV Series from your imported Xtream Codes
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-10 text-center space-y-4">
          <div
            className="w-16 h-16 mx-auto border-2 flex items-center justify-center stb-bevel"
            style={{
              backgroundColor: skin.appBg,
              borderColor: skin.accent,
              color: skin.accent,
            }}
          >
            <Clapperboard className="w-8 h-8" />
          </div>
          <div className="max-w-md mx-auto space-y-2">
            <h3 className="font-osd text-2xl sm:text-3xl" style={{ color: skin.textPrimary }}>
              NO XTREAM CODES PORTAL IMPORTED
            </h3>
            <p className="font-data text-xs leading-relaxed" style={{ color: skin.textMuted }}>
              Import your Xtream Codes login or Xtream M3U link under Playlists to unlock your provider&apos;s On Demand Movies (VOD) and TV Series library directly on the CRT receiver.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenXtreamLogin}
            className="min-h-[44px] px-5 border stb-bevel font-pixel text-xs inline-flex items-center gap-2 cursor-pointer"
            style={{
              backgroundColor: skin.accent,
              borderColor: skin.accent,
              color: skin.accentText,
            }}
          >
            <Server className="w-4 h-4" />
            <span>IMPORT XTREAM CODES</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="On Demand"
      className="stb-bevel border-2 overflow-hidden"
      style={{
        backgroundColor: skin.panelBg,
        borderColor: skin.border,
      }}
    >
      {/* Header Bar */}
      <div
        className="p-3 sm:px-4 border-b-2 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        style={{
          backgroundColor: skin.headerBg,
          borderColor: skin.border,
        }}
      >
        <div>
          <h2 className="font-pixel text-sm sm:text-base" style={{ color: skin.accent }}>
            ON DEMAND · XTREAM VOD &amp; SERIES
          </h2>
          <p className="font-data text-xs mt-0.5" style={{ color: skin.textMuted }}>
            {activePortal?.name} ·{' '}
            {tab === 'movies'
              ? `${filteredMovies.length} movies`
              : `${filteredSeries.length} TV series`}
            {activeOnDemandChannel ? ` · Playing: ${activeOnDemandChannel.name}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {xtreamPortals.length > 1 && (
            <select
              aria-label="Select Xtream Codes portal"
              value={activePortal?.id || ''}
              onChange={(e) => {
                setSelectedPortalId(e.target.value);
                setSelectedCategory('all');
                setSelectedMovie(null);
                setSelectedSeries(null);
              }}
              className="min-h-[40px] px-2.5 font-data text-xs border cursor-pointer"
              style={{
                backgroundColor: skin.appBg,
                borderColor: skin.border,
                color: skin.textPrimary,
              }}
            >
              {xtreamPortals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          <div className="grid grid-cols-2 border" style={{ borderColor: skin.border }}>
            <button
              type="button"
              onClick={() => {
                setTab('movies');
                setSelectedCategory('all');
                setVisibleCount(60);
                setSelectedMovie(null);
                setSelectedSeries(null);
              }}
              className="min-h-[40px] px-3 flex items-center justify-center gap-1.5 font-pixel text-xs cursor-pointer"
              style={{
                backgroundColor: tab === 'movies' ? skin.accent : skin.appBg,
                color: tab === 'movies' ? skin.accentText : skin.textPrimary,
              }}
            >
              <Film className="w-3.5 h-3.5" />
              <span>MOVIES</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('series');
                setSelectedCategory('all');
                setVisibleCount(60);
                setSelectedMovie(null);
                setSelectedSeries(null);
              }}
              className="min-h-[40px] px-3 flex items-center justify-center gap-1.5 font-pixel text-xs cursor-pointer"
              style={{
                backgroundColor: tab === 'series' ? skin.accent : skin.appBg,
                color: tab === 'series' ? skin.accentText : skin.textPrimary,
              }}
            >
              <Tv className="w-3.5 h-3.5" />
              <span>TV SERIES</span>
            </button>
          </div>

          <button
            type="button"
            disabled={isLoadingCatalog || !activePortal}
            onClick={() => activePortal && loadPortalCatalog(activePortal, tab, true)}
            aria-label="Refresh On Demand catalog"
            className="min-h-[40px] px-3 border stb-bevel font-data text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: skin.panelBg,
              borderColor: skin.border,
              color: skin.textPrimary,
            }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingCatalog ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Movie Detail View */}
      {selectedMovie ? (
        <div className="p-4 space-y-4">
          <button
            type="button"
            onClick={() => setSelectedMovie(null)}
            className="min-h-[40px] px-3 border stb-bevel font-data text-xs inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: skin.appBg,
              borderColor: skin.border,
              color: skin.textPrimary,
            }}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Movies</span>
          </button>

          <div
            className="grid grid-cols-1 md:grid-cols-12 gap-4 p-4 border-2"
            style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
          >
            <div className="md:col-span-4 lg:col-span-3 max-w-[240px] w-full mx-auto">
              <div className="border-2 overflow-hidden" style={{ borderColor: skin.border }}>
                <PosterArtwork
                  src={selectedMovie.info.cover || selectedMovie.item.stream_icon}
                  title={selectedMovie.item.name}
                  badge={selectedMovie.item.container_extension || 'MP4'}
                  skin={skin}
                />
              </div>
            </div>

            <div className="md:col-span-8 lg:col-span-9 space-y-3">
              <div>
                <h3 className="font-osd text-3xl leading-none" style={{ color: skin.textPrimary }}>
                  {selectedMovie.item.name}
                </h3>
                <div className="flex flex-wrap items-center gap-2 mt-2 font-data text-xs" style={{ color: skin.textMuted }}>
                  {selectedMovie.info.genre && <span>{selectedMovie.info.genre}</span>}
                  {selectedMovie.info.releaseDate && <span>· {selectedMovie.info.releaseDate}</span>}
                  {selectedMovie.info.duration && <span>· {selectedMovie.info.duration}</span>}
                  {selectedMovie.info.rating && (
                    <span className="inline-flex items-center gap-1" style={{ color: skin.accent }}>
                      <Star className="w-3.5 h-3.5 fill-current" />
                      {selectedMovie.info.rating}
                    </span>
                  )}
                </div>
              </div>

              {isLoadingDetail ? (
                <p className="font-data text-xs" style={{ color: skin.textMuted }}>
                  Fetching movie synopsis &amp; cast...
                </p>
              ) : (
                <>
                  {selectedMovie.info.plot && (
                    <p className="font-data text-xs leading-relaxed" style={{ color: skin.textPrimary }}>
                      {selectedMovie.info.plot}
                    </p>
                  )}
                  {(selectedMovie.info.director || selectedMovie.info.cast) && (
                    <div className="font-data text-xs space-y-1" style={{ color: skin.textMuted }}>
                      {selectedMovie.info.director && (
                        <div>
                          <strong style={{ color: skin.textPrimary }}>Director:</strong>{' '}
                          {selectedMovie.info.director}
                        </div>
                      )}
                      {selectedMovie.info.cast && (
                        <div>
                          <strong style={{ color: skin.textPrimary }}>Cast:</strong>{' '}
                          {selectedMovie.info.cast}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => playVodMovie(selectedMovie.item, selectedMovie.info)}
                  className="min-h-[44px] px-5 border stb-bevel font-pixel text-xs inline-flex items-center gap-2 cursor-pointer"
                  style={{
                    backgroundColor: skin.accent,
                    borderColor: skin.accent,
                    color: skin.accentText,
                  }}
                >
                  <Play className="w-4 h-4" />
                  <span>PLAY MOVIE ON CRT</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : selectedSeries ? (
        /* Series Detail & Episode Browser */
        <div className="p-4 space-y-4">
          <button
            type="button"
            onClick={() => setSelectedSeries(null)}
            className="min-h-[40px] px-3 border stb-bevel font-data text-xs inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: skin.appBg,
              borderColor: skin.border,
              color: skin.textPrimary,
            }}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to TV Series</span>
          </button>

          <div
            className="grid grid-cols-1 md:grid-cols-12 gap-4 p-4 border-2"
            style={{ backgroundColor: skin.cellAltBg, borderColor: skin.border }}
          >
            <div className="md:col-span-4 lg:col-span-3 max-w-[220px] w-full mx-auto">
              <div className="border-2 overflow-hidden" style={{ borderColor: skin.border }}>
                <PosterArtwork
                  src={selectedSeries.info.cover || selectedSeries.item.cover}
                  title={selectedSeries.item.name}
                  badge="SERIES"
                  skin={skin}
                />
              </div>
            </div>

            <div className="md:col-span-8 lg:col-span-9 space-y-3">
              <div>
                <h3 className="font-osd text-3xl leading-none" style={{ color: skin.textPrimary }}>
                  {selectedSeries.item.name}
                </h3>
                <div className="flex flex-wrap items-center gap-2 mt-2 font-data text-xs" style={{ color: skin.textMuted }}>
                  {selectedSeries.info.genre && <span>{selectedSeries.info.genre}</span>}
                  {selectedSeries.info.releaseDate && <span>· {selectedSeries.info.releaseDate}</span>}
                  {selectedSeries.info.rating && (
                    <span className="inline-flex items-center gap-1" style={{ color: skin.accent }}>
                      <Star className="w-3.5 h-3.5 fill-current" />
                      {selectedSeries.info.rating}
                    </span>
                  )}
                </div>
              </div>

              {selectedSeries.info.plot && (
                <p className="font-data text-xs leading-relaxed" style={{ color: skin.textPrimary }}>
                  {selectedSeries.info.plot}
                </p>
              )}

              {/* Season Tabs */}
              {isLoadingDetail ? (
                <p className="font-data text-xs" style={{ color: skin.textMuted }}>
                  Loading seasons &amp; episodes...
                </p>
              ) : selectedSeries.seasons.length === 0 ? (
                <p className="font-data text-xs" style={{ color: skin.textMuted }}>
                  No episodes found for this series on your Xtream portal.
                </p>
              ) : (
                <div className="space-y-3 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedSeries.seasons.map((sNum) => {
                      const active = selectedSeason === sNum;
                      return (
                        <button
                          key={sNum}
                          type="button"
                          onClick={() => setSelectedSeason(sNum)}
                          className="min-h-[38px] px-3 border font-pixel text-[11px] cursor-pointer"
                          style={{
                            backgroundColor: active ? skin.accent : skin.appBg,
                            borderColor: active ? skin.accent : skin.border,
                            color: active ? skin.accentText : skin.textPrimary,
                          }}
                        >
                          SEASON {sNum}
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className="divide-y border max-h-[340px] overflow-y-auto retro-scroll"
                    style={{ borderColor: skin.border, backgroundColor: skin.appBg }}
                  >
                    {(selectedSeries.episodesBySeason[String(selectedSeason)] || []).map(
                      (ep, epIdx, allEps) => (
                        <div
                          key={ep.id}
                          className="p-2.5 flex items-center justify-between gap-3"
                          style={{ borderColor: skin.border }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-osd text-lg truncate" style={{ color: skin.textPrimary }}>
                              S{String(ep.season).padStart(2, '0')}E
                              {String(ep.episode_num).padStart(2, '0')} · {ep.title}
                            </div>
                            <div className="font-data text-[11px] truncate" style={{ color: skin.textMuted }}>
                              <span>{ep.container_extension.toUpperCase()}</span>
                              {ep.duration && <span> · {ep.duration}</span>}
                              {ep.plot && <span> · {ep.plot}</span>}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => playSeriesEpisode(selectedSeries, allEps, epIdx)}
                            className="min-h-[40px] px-3 border stb-bevel font-pixel text-[11px] flex items-center gap-1.5 shrink-0 cursor-pointer"
                            style={{
                              backgroundColor: skin.accent,
                              borderColor: skin.accent,
                              color: skin.accentText,
                            }}
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>PLAY</span>
                          </button>
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Catalog Filters & Poster Grid */
        <>
          <div
            className="px-3 py-2.5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            style={{ backgroundColor: skin.panelBg, borderColor: skin.border }}
          >
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[180px] sm:max-w-xs">
                <Search
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: skin.textMuted }}
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setVisibleCount(60);
                  }}
                  placeholder={tab === 'movies' ? 'Search movies...' : 'Search TV series...'}
                  aria-label="Search On Demand catalog"
                  className="w-full min-h-[40px] pl-9 pr-3 font-data text-xs border focus:outline-none"
                  style={{
                    backgroundColor: skin.appBg,
                    borderColor: skin.border,
                    color: skin.textPrimary,
                  }}
                />
              </div>

              <select
                aria-label="Filter by category"
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  setVisibleCount(60);
                }}
                className="min-h-[40px] px-2.5 font-data text-xs border cursor-pointer max-w-[220px]"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
              >
                <option value="all">All Categories ({categories.length})</option>
                {categories.map((c) => (
                  <option key={c.category_id} value={c.category_id}>
                    {c.category_name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Sort On Demand catalog"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as OnDemandSort)}
                className="min-h-[40px] px-2.5 font-data text-xs border cursor-pointer"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
              >
                <option value="default">Sort: Default</option>
                <option value="asc">Sort: A – Z</option>
                <option value="desc">Sort: Z – A</option>
                <option value="rating">Sort: Top Rated</option>
              </select>
            </div>
          </div>

          {catalogError && (
            <div
              className="m-3 p-3 border-2 font-data text-xs"
              style={{
                backgroundColor: skin.appBg,
                borderColor: '#F43F5E',
                color: '#FDA4AF',
              }}
            >
              {catalogError}
            </div>
          )}

          <div className="max-h-[560px] overflow-y-auto retro-scroll p-3">
            {isLoadingCatalog ? (
              <div className="p-10 text-center font-osd text-2xl" style={{ color: skin.accent }}>
                Loading {tab === 'movies' ? 'Movies (VOD)' : 'TV Series'} from Xtream portal...
              </div>
            ) : tab === 'movies' ? (
              filteredMovies.length === 0 ? (
                <div className="p-10 text-center font-osd text-2xl" style={{ color: skin.textMuted }}>
                  No movies found in this Xtream portal.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                    {filteredMovies.slice(0, visibleCount).map((movie) => (
                      <div
                        key={movie.stream_id}
                        className={`group border-2 flex flex-col overflow-hidden stb-bevel ${
                          skin.roundedCards ? 'rounded-lg' : ''
                        }`}
                        style={{
                          backgroundColor: skin.cellBg,
                          borderColor: skin.border,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => openMovieDetail(movie)}
                          className="text-left cursor-pointer"
                        >
                          <PosterArtwork
                            src={movie.stream_icon}
                            title={movie.name}
                            badge={movie.container_extension || 'MP4'}
                            skin={skin}
                          />
                        </button>

                        <div className="p-2 flex-1 flex flex-col justify-between gap-2">
                          <div>
                            <button
                              type="button"
                              onClick={() => openMovieDetail(movie)}
                              className="font-osd text-lg leading-tight line-clamp-2 text-left cursor-pointer hover:underline"
                              style={{ color: skin.textPrimary }}
                            >
                              {movie.name}
                            </button>
                            <div
                              className="font-data text-[10px] truncate mt-0.5 flex items-center justify-between gap-1"
                              style={{ color: skin.textMuted }}
                            >
                              <span className="truncate">
                                {(movie.category_id &&
                                  categoryNameMap.get(movie.category_id)) ||
                                  'Movie'}
                              </span>
                              {movie.rating && Number(movie.rating) > 0 && (
                                <span
                                  className="inline-flex items-center gap-0.5 shrink-0"
                                  style={{ color: skin.accent }}
                                >
                                  <Star className="w-3 h-3 fill-current" />
                                  {movie.rating}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => playVodMovie(movie)}
                              className="flex-1 min-h-[34px] px-2 border stb-bevel font-pixel text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                              style={{
                                backgroundColor: skin.accent,
                                borderColor: skin.accent,
                                color: skin.accentText,
                              }}
                            >
                              <Play className="w-3 h-3" />
                              <span>PLAY</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openMovieDetail(movie)}
                              className="min-h-[34px] px-2 border font-data text-[10px] cursor-pointer"
                              style={{
                                backgroundColor: skin.panelBg,
                                borderColor: skin.border,
                                color: skin.textPrimary,
                              }}
                            >
                              INFO
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {filteredMovies.length > visibleCount && (
                    <div className="mt-4 text-center">
                      <button
                        type="button"
                        onClick={() => setVisibleCount((c) => c + 60)}
                        className="min-h-[42px] px-5 border stb-bevel font-pixel text-xs cursor-pointer"
                        style={{
                          backgroundColor: skin.headerBg,
                          borderColor: skin.accent,
                          color: skin.accent,
                        }}
                      >
                        LOAD MORE ({visibleCount} / {filteredMovies.length})
                      </button>
                    </div>
                  )}
                </>
              )
            ) : filteredSeries.length === 0 ? (
              <div className="p-10 text-center font-osd text-2xl" style={{ color: skin.textMuted }}>
                No TV series found in this Xtream portal.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {filteredSeries.slice(0, visibleCount).map((series) => (
                    <div
                      key={series.series_id}
                      className={`group border-2 flex flex-col overflow-hidden stb-bevel ${
                        skin.roundedCards ? 'rounded-lg' : ''
                      }`}
                      style={{
                        backgroundColor: skin.cellBg,
                        borderColor: skin.border,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => openSeriesDetail(series)}
                        className="text-left cursor-pointer"
                      >
                        <PosterArtwork
                          src={series.cover}
                          title={series.name}
                          badge="SERIES"
                          skin={skin}
                        />
                      </button>

                      <div className="p-2 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <button
                            type="button"
                            onClick={() => openSeriesDetail(series)}
                            className="font-osd text-lg leading-tight line-clamp-2 text-left cursor-pointer hover:underline"
                            style={{ color: skin.textPrimary }}
                          >
                            {series.name}
                          </button>
                          <div
                            className="font-data text-[10px] truncate mt-0.5 flex items-center justify-between gap-1"
                            style={{ color: skin.textMuted }}
                          >
                            <span className="truncate">
                              {series.genre ||
                                (series.category_id &&
                                  categoryNameMap.get(series.category_id)) ||
                                'TV Series'}
                            </span>
                            {series.rating && Number(series.rating) > 0 && (
                              <span
                                className="inline-flex items-center gap-0.5 shrink-0"
                                style={{ color: skin.accent }}
                              >
                                <Star className="w-3 h-3 fill-current" />
                                {series.rating}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openSeriesDetail(series)}
                          className="w-full min-h-[34px] px-2 border stb-bevel font-pixel text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                          style={{
                            backgroundColor: skin.accent,
                            borderColor: skin.accent,
                            color: skin.accentText,
                          }}
                        >
                          <span>EPISODES</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {filteredSeries.length > visibleCount && (
                  <div className="mt-4 text-center">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + 60)}
                      className="min-h-[42px] px-5 border stb-bevel font-pixel text-xs cursor-pointer"
                      style={{
                        backgroundColor: skin.headerBg,
                        borderColor: skin.accent,
                        color: skin.accent,
                      }}
                    >
                      LOAD MORE ({visibleCount} / {filteredSeries.length})
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
};
