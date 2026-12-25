import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Clapperboard,
  Clock,
  Eye,
  Film,
  Folder,
  Grid2x2,
  LayoutGrid,
  List,
  Play,
  RectangleVertical,
  Sparkles,
  Star,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  CategorySortMode,
  CategoryViewMode,
  Channel,
  ChannelSortMode,
  ChannelViewMode,
  EpgProgram,
  GroupsVideosConfig,
  ReceiverSkin,
} from '../types/iptv';
import { DEFAULT_GROUPS_VIDEOS, formatEpisodeInfoForDisplay } from '../constants/themes';
import {
  formatBroadcastTime,
  getCurrentAndNextProgram,
  getProgramsForChannel,
} from '../utils/epgLookup';
import { createTranslator, translateSpecialGroup } from '../i18n/translations';

export const CHANNEL_SORT_OPTIONS: {
  id: ChannelSortMode;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'unsorted', label: 'Unsorted', shortLabel: 'Unsort' },
  { id: 'ascending', label: 'Sort Ascending', shortLabel: 'A–Z' },
  { id: 'descending', label: 'Sort Descending', shortLabel: 'Z–A' },
];

export const CATEGORY_SORT_OPTIONS: {
  id: CategorySortMode;
  label: string;
}[] = [
  { id: 'unsorted', label: 'Unsorted' },
  { id: 'ascending', label: 'Sort Ascending' },
  { id: 'descending', label: 'Sort Descending' },
];

export const CATEGORY_VIEW_OPTIONS: {
  id: CategoryViewMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'list', label: 'List', icon: List },
  { id: 'grid', label: 'Grid', icon: LayoutGrid },
];

export const CHANNEL_VIEW_OPTIONS: {
  id: ChannelViewMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'list', label: 'List', icon: List },
  { id: 'grid', label: 'Grid', icon: LayoutGrid },
  { id: 'tile', label: 'Tile', icon: Grid2x2 },
  { id: 'poster', label: 'Poster', icon: RectangleVertical },
];

export function getChannelDirectoryGroups(
  channels: Channel[],
  groupsVideos: GroupsVideosConfig = DEFAULT_GROUPS_VIDEOS,
  hasXtreamPlaylist = false
): string[] {
  const unique = Array.from(new Set(channels.map((c) => c.group))).filter(Boolean);
  const result: string[] = [];
  if (groupsVideos.showAllCategory) result.push('All');
  if (groupsVideos.showRecentlyWatchedCategory) result.push('Recently watched');
  if (groupsVideos.showFavoritesCategory) result.push('Favorites');

  const hasMovies =
    hasXtreamPlaylist || channels.some((c) => c.mediaKind === 'movie');
  const hasSeries =
    hasXtreamPlaylist || channels.some((c) => c.mediaKind === 'series');
  const hasAdded =
    hasXtreamPlaylist || channels.some((c) => typeof c.addedAt === 'number');

  if (groupsVideos.showAllMoviesCategory && hasMovies && !unique.includes('All movies')) {
    result.push('All movies');
  }
  if (groupsVideos.showAllSeriesCategory && hasSeries && !unique.includes('All series')) {
    result.push('All series');
  }
  if (
    groupsVideos.showRecentlyAddedCategory &&
    hasAdded &&
    !unique.includes('Recently added')
  ) {
    result.push('Recently added');
  }

  for (const grp of unique) {
    if (!result.includes(grp)) {
      result.push(grp);
    }
  }
  return result.length > 0 ? result : ['All'];
}

export function filterAndSortChannels({
  channels,
  activeGroup,
  query,
  sortMode,
  channelViewCounts,
  recentChannelIds = [],
}: {
  channels: Channel[];
  activeGroup: string;
  query: string;
  sortMode: ChannelSortMode;
  channelViewCounts: Record<string, number>;
  recentChannelIds?: string[];
}): Channel[] {
  const q = query.trim().toLowerCase();
  const recentIndexMap = new Map<string, number>();
  recentChannelIds.forEach((id, idx) => {
    if (!recentIndexMap.has(id)) {
      recentIndexMap.set(id, idx);
    }
  });

  const matched = channels.filter((ch) => {
    if (
      activeGroup === 'Recently watched' &&
      !recentIndexMap.has(ch.id) &&
      (channelViewCounts[ch.id] ?? 0) <= 0
    ) {
      return false;
    }
    if (activeGroup === 'Favorites' && !ch.isFavorite) return false;
    if (
      activeGroup === 'All movies' &&
      ch.mediaKind !== 'movie' &&
      !/\b(movie|movies|vod|cinema|film)\b/i.test(ch.group)
    ) {
      return false;
    }
    if (
      activeGroup === 'All series' &&
      ch.mediaKind !== 'series' &&
      !/\b(series|tv shows?|episodes?)\b/i.test(ch.group)
    ) {
      return false;
    }
    if (
      activeGroup === 'Recently added' &&
      typeof ch.addedAt !== 'number' &&
      !ch.sourceId?.startsWith('xtream')
    ) {
      return false;
    }
    if (
      activeGroup !== 'All' &&
      activeGroup !== 'Recently watched' &&
      activeGroup !== 'Favorites' &&
      activeGroup !== 'All movies' &&
      activeGroup !== 'All series' &&
      activeGroup !== 'Recently added' &&
      ch.group !== activeGroup
    ) {
      return false;
    }
    if (!q) return true;
    return (
      ch.name.toLowerCase().includes(q) ||
      String(ch.number).includes(q) ||
      ch.group.toLowerCase().includes(q)
    );
  });

  if (sortMode === 'unsorted') {
    if (activeGroup === 'Recently watched') {
      return [...matched].sort((a, b) => {
        const rankA = recentIndexMap.get(a.id) ?? Number.MAX_SAFE_INTEGER;
        const rankB = recentIndexMap.get(b.id) ?? Number.MAX_SAFE_INTEGER;
        if (rankA !== rankB) return rankA - rankB;
        return (channelViewCounts[b.id] ?? 0) - (channelViewCounts[a.id] ?? 0);
      });
    }
    if (activeGroup === 'Recently added') {
      return [...matched].sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0));
    }
    return matched;
  }

  const sorted = [...matched];
  if (sortMode === 'most_viewed') {
    sorted.sort((a, b) => {
      const diff = (channelViewCounts[b.id] ?? 0) - (channelViewCounts[a.id] ?? 0);
      if (diff !== 0) return diff;
      return a.number - b.number;
    });
  } else if (sortMode === 'ascending') {
    sorted.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
  } else if (sortMode === 'descending') {
    sorted.sort((a, b) =>
      b.name.localeCompare(a.name, undefined, { numeric: true, sensitivity: 'base' })
    );
  }
  return sorted;
}

interface ChannelDirectoryProps {
  channels: Channel[];
  allChannels?: Channel[];
  groups: string[];
  activeGroup: string;
  isCategoryOpen?: boolean;
  programs: EpgProgram[];
  xmltvChannelNames: Record<string, string>;
  activeChannelId: string;
  skin: ReceiverSkin;
  nowMs: number;
  sortMode: ChannelSortMode;
  viewMode: ChannelViewMode;
  categorySortMode?: CategorySortMode;
  categoryViewMode?: CategoryViewMode;
  categoryQuery?: string;
  channelViewCounts: Record<string, number>;
  recentChannelIds?: string[];
  groupsVideos?: GroupsVideosConfig;
  language?: AppLanguage;
  onSelectGroup: (group: string) => void;
  onBackToCategories?: () => void;
  onSelectChannel: (channel: Channel) => void;
  onToggleFavorite: (channelId: string) => void;
  onRemoveRecentlyWatched?: (channelId: string) => void;
}

function CategoryLogoIcon({
  group,
  logoUrl,
  skin,
}: {
  group: string;
  logoUrl?: string;
  skin: ReceiverSkin;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (logoUrl && !imgFailed) {
    return (
      <img
        src={logoUrl}
        alt=""
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setImgFailed(true)}
        className="w-8 h-8 shrink-0 object-contain"
      />
    );
  }

  const iconClass = 'w-5 h-5 shrink-0';
  if (group === 'All') return <Tv className={iconClass} style={{ color: skin.accent }} />;
  if (group === 'Recently watched')
    return <Clock className={iconClass} style={{ color: skin.accent }} />;
  if (group === 'Favorites')
    return <Star className={iconClass} style={{ color: skin.accent }} fill="currentColor" />;
  if (group === 'All movies')
    return <Film className={iconClass} style={{ color: skin.accent }} />;
  if (group === 'All series')
    return <Clapperboard className={iconClass} style={{ color: skin.accent }} />;
  if (group === 'Recently added')
    return <Sparkles className={iconClass} style={{ color: skin.accent }} />;
  return <Folder className={iconClass} style={{ color: skin.accent }} />;
}

function ChannelLogoTile({
  channel,
  isActive,
  skin,
}: {
  channel: Channel;
  isActive: boolean;
  skin: ReceiverSkin;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const showLogo = Boolean(channel.logo) && !imgFailed;

  return (
    <div className="flex items-center gap-2 shrink-0">
      {/* Channel Number Badge */}
      <div
        className="w-11 h-11 border flex items-center justify-center font-pixel text-xs"
        style={{
          backgroundColor: isActive ? skin.accent : skin.appBg,
          color: isActive ? skin.accentText : skin.accent,
          borderColor: skin.border,
        }}
      >
        <span>{channel.number}</span>
      </div>

      {/* M3U Channel Logo (no box) */}
      {showLogo ? (
        <img
          src={channel.logo}
          alt={`${channel.name} logo`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-12 h-11 shrink-0 object-contain"
        />
      ) : null}
    </div>
  );
}

function ChannelArtworkStage({
  channel,
  skin,
  variant,
}: {
  channel: Channel;
  skin: ReceiverSkin;
  variant: 'tile' | 'poster';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const showLogo = Boolean(channel.logo) && !imgFailed;

  return (
    <div
      className="relative w-full h-full flex items-center justify-center overflow-hidden p-3"
      style={{
        background: `linear-gradient(160deg, ${skin.headerBg} 0%, ${skin.appBg} 100%)`,
      }}
    >
      {showLogo ? (
        <img
          src={channel.logo}
          alt={`${channel.name} logo`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className={`object-contain transition-transform duration-200 group-hover:scale-105 ${
            variant === 'poster' ? 'w-4/5 max-h-28' : 'w-4/5 max-h-14'
          }`}
        />
      ) : (
        <div className="relative z-10 flex flex-col items-center justify-center text-center px-2">
          <div
            className={`font-osd leading-tight ${
              variant === 'poster' ? 'text-xl' : 'text-lg'
            }`}
            style={{ color: skin.accent }}
          >
            {channel.name}
          </div>
          <span
            className="font-data text-[10px] uppercase tracking-wider mt-1"
            style={{ color: skin.textMuted }}
          >
            {channel.format.toUpperCase()} · {channel.group}
          </span>
        </div>
      )}
    </div>
  );
}

export const ChannelDirectory: React.FC<ChannelDirectoryProps> = ({
  channels: filtered,
  allChannels,
  groups,
  activeGroup,
  isCategoryOpen = true,
  programs,
  xmltvChannelNames,
  activeChannelId,
  skin,
  nowMs,
  sortMode,
  viewMode,
  categorySortMode = 'unsorted',
  categoryViewMode = 'list',
  categoryQuery = '',
  channelViewCounts,
  recentChannelIds = [],
  language = 'en',
  onSelectGroup,
  onBackToCategories,
  onSelectChannel,
  onToggleFavorite,
  onRemoveRecentlyWatched,
}) => {
  const tr = createTranslator(language);
  const [actionChannel, setActionChannel] = useState<Channel | null>(null);
  const [guideModalChannel, setGuideModalChannel] = useState<Channel | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const touchOriginRef = useRef<{ x: number; y: number } | null>(null);
  const suppressNextTapRef = useRef(false);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchOriginRef.current = null;
  };

  const makeLongPressHandlers = (ch: Channel) => ({
    onTouchStart: (e: React.TouchEvent) => {
      if (e.touches.length !== 1) {
        clearLongPressTimer();
        return;
      }
      const touch = e.touches[0];
      touchOriginRef.current = { x: touch.clientX, y: touch.clientY };
      suppressNextTapRef.current = false;
      if (longPressTimerRef.current) {
        window.clearTimeout(longPressTimerRef.current);
      }
      longPressTimerRef.current = window.setTimeout(() => {
        suppressNextTapRef.current = true;
        setActionChannel(ch);
      }, 480);
    },
    onTouchMove: (e: React.TouchEvent) => {
      if (!touchOriginRef.current || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dist = Math.hypot(
        touch.clientX - touchOriginRef.current.x,
        touch.clientY - touchOriginRef.current.y
      );
      if (dist > 10) {
        clearLongPressTimer();
      }
    },
    onTouchEnd: () => {
      clearLongPressTimer();
    },
    onTouchCancel: () => {
      clearLongPressTimer();
    },
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      setActionChannel(ch);
    },
  });

  const handleChannelCardClick = (ch: Channel) => {
    if (suppressNextTapRef.current) {
      suppressNextTapRef.current = false;
      return;
    }
    onSelectChannel(ch);
  };

  const liveActionChannel = actionChannel
    ? filtered.find((c) => c.id === actionChannel.id) ?? actionChannel
    : null;
  const guideModalPrograms = guideModalChannel
    ? getProgramsForChannel(guideModalChannel, programs, xmltvChannelNames).filter(
        (p) => p.stop > nowMs
      )
    : [];

  const episodeCodeFormat = skin.theme?.episodeCodeFormat ?? 's01e01';
  const glassClass = skin.theme?.glassEffect || skin.glassEffect ? 'skin-glass' : '';
  const roundedClass = skin.roundedCards ? 'rounded-xl' : '';

  const sourcePool = allChannels ?? filtered;
  const trimmedCatQuery = categoryQuery.trim().toLowerCase();

  const categoryItems = React.useMemo(() => {
    const specialSet = new Set([
      'All',
      'Recently watched',
      'Favorites',
      'All movies',
      'All series',
      'Recently added',
    ]);
    const items = groups.map((grp) => {
      const label = translateSpecialGroup(grp, language);
      const matched = filterAndSortChannels({
        channels: sourcePool,
        activeGroup: grp,
        query: '',
        sortMode: 'unsorted',
        channelViewCounts,
        recentChannelIds,
      });
      const logoUrl = !specialSet.has(grp)
        ? matched.find((ch) => Boolean(ch.logo))?.logo
        : undefined;
      return {
        id: grp,
        label,
        count: matched.length,
        logoUrl,
      };
    });

    const filteredItems = trimmedCatQuery
      ? items.filter(
          (item) =>
            item.label.toLowerCase().includes(trimmedCatQuery) ||
            item.id.toLowerCase().includes(trimmedCatQuery)
        )
      : items;

    if (categorySortMode === 'ascending') {
      return [...filteredItems].sort((a, b) =>
        a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' })
      );
    }
    if (categorySortMode === 'descending') {
      return [...filteredItems].sort((a, b) =>
        b.label.localeCompare(a.label, undefined, { numeric: true, sensitivity: 'base' })
      );
    }
    return filteredItems;
  }, [
    groups,
    sourcePool,
    language,
    channelViewCounts,
    recentChannelIds,
    trimmedCatQuery,
    categorySortMode,
  ]);

  if (!isCategoryOpen) {
    return (
      <section
        aria-label={tr('dir.aria')}
        className={`stb-bevel border-2 overflow-hidden relative ${roundedClass} ${glassClass}`}
        style={{
          backgroundColor: skin.panelBg,
          borderColor: skin.border,
        }}
      >
        <div
          className="lg:max-h-[600px] lg:overflow-y-auto retro-scroll"
          style={{ borderColor: skin.border }}
        >
          {categoryItems.length === 0 ? (
            <div className="p-8 text-center font-osd text-2xl" style={{ color: skin.textMuted }}>
              {tr('dir.emptyFilter')}
            </div>
          ) : categoryViewMode === 'grid' ? (
            <div className="grid grid-cols-2 gap-2.5 p-3">
              {categoryItems.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSelectGroup(cat.id)}
                  className={`min-h-[68px] border-2 px-3 py-2.5 stb-bevel flex items-center justify-between gap-2 text-left cursor-pointer transition-colors hover:brightness-105 ${
                    skin.roundedCards ? 'rounded-lg' : ''
                  }`}
                  style={{
                    backgroundColor: skin.cellBg,
                    borderColor: skin.border,
                    color: skin.textPrimary,
                  }}
                >
                  <span className="flex items-center gap-2 min-w-0 flex-1">
                    <CategoryLogoIcon group={cat.id} logoUrl={cat.logoUrl} skin={skin} />
                    <span className="font-osd text-base sm:text-lg leading-tight truncate">
                      {cat.label}
                    </span>
                  </span>
                  <span
                    className="font-data text-xs font-semibold tabular-nums px-2 py-0.5 border shrink-0"
                    style={{
                      backgroundColor: skin.appBg,
                      borderColor: skin.border,
                      color: skin.accent,
                    }}
                  >
                    {cat.count}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: skin.border }}>
              {categoryItems.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSelectGroup(cat.id)}
                  className="w-full min-h-[58px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors hover:brightness-105"
                  style={{
                    backgroundColor: skin.cellBg,
                    borderColor: skin.border,
                    color: skin.textPrimary,
                  }}
                >
                  <span className="flex items-center gap-3 min-w-0 flex-1">
                    <CategoryLogoIcon group={cat.id} logoUrl={cat.logoUrl} skin={skin} />
                    <span className="font-osd text-xl sm:text-2xl leading-tight truncate">
                      {cat.label}
                    </span>
                  </span>
                  <span
                    className="font-data text-xs font-semibold tabular-nums px-2.5 py-0.5 border shrink-0"
                    style={{
                      backgroundColor: skin.appBg,
                      borderColor: skin.border,
                      color: skin.accent,
                    }}
                  >
                    {cat.count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={tr('dir.aria')}
      className={`stb-bevel border-2 overflow-hidden relative ${roundedClass} ${glassClass}`}
      style={{
        backgroundColor: skin.panelBg,
        borderColor: skin.border,
      }}
    >
      {/* Category Top Bar with Back Button at the Left */}
      <div
        className="px-3 py-2 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: skin.headerBg,
          borderColor: skin.border,
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {onBackToCategories && (
            <button
              type="button"
              onClick={onBackToCategories}
              aria-label={tr('common.back')}
              className="min-h-[38px] px-2.5 border stb-bevel font-data text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor: skin.panelBg,
                borderColor: skin.border,
                color: skin.textPrimary,
              }}
            >
              <ArrowLeft className="w-4 h-4 shrink-0" style={{ color: skin.accent }} />
              <span>{tr('common.back')}</span>
            </button>
          )}
          <div
            className="font-osd text-xl sm:text-2xl leading-none truncate"
            style={{ color: skin.accent }}
          >
            {translateSpecialGroup(activeGroup, language)}
          </div>
        </div>
        <span
          className="font-data text-xs font-semibold tabular-nums px-2 py-0.5 border shrink-0"
          style={{
            backgroundColor: skin.appBg,
            borderColor: skin.border,
            color: skin.textMuted,
          }}
        >
          {filtered.length}
        </span>
      </div>

      {/* Channel Lineup Content */}
      <div
        className="lg:max-h-[540px] lg:overflow-y-auto retro-scroll"
        style={{ borderColor: skin.border }}
      >
        {filtered.length === 0 ? (
          <div className="p-8 text-center font-osd text-2xl" style={{ color: skin.textMuted }}>
            {activeGroup === 'Recently watched'
              ? tr('dir.emptyRecent')
              : activeGroup === 'Favorites'
                ? tr('dir.emptyFavorites')
                : activeGroup === 'All movies'
                  ? tr('dir.emptyMovies')
                  : activeGroup === 'All series'
                    ? tr('dir.emptySeries')
                    : activeGroup === 'Recently added'
                      ? tr('dir.emptyAdded')
                      : tr('dir.emptyFilter')}
          </div>
        ) : viewMode === 'list' ? (
          <div className="divide-y" style={{ borderColor: skin.border }}>
            {filtered.map((ch) => {
              const isActive = ch.id === activeChannelId;
              const views = channelViewCounts[ch.id] ?? 0;
              const { current } = getCurrentAndNextProgram(
                ch,
                programs,
                nowMs,
                xmltvChannelNames
              );

              return (
                <div
                  key={ch.id}
                  {...makeLongPressHandlers(ch)}
                  className="flex items-center justify-between gap-2 px-3 py-2 min-h-[64px] select-none"
                  style={{
                    backgroundColor: isActive ? skin.headerBg : skin.cellBg,
                    borderColor: skin.border,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => handleChannelCardClick(ch)}
                    className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer py-1"
                  >
                    <ChannelLogoTile
                      channel={ch}
                      isActive={isActive}
                      skin={skin}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="font-osd text-xl sm:text-2xl truncate leading-none"
                          style={{ color: skin.textPrimary }}
                        >
                          {ch.name}
                        </span>
                      </div>
                      {/* Mobile & Tablet: Program directly below channel name */}
                      <div
                        className="lg:hidden font-data text-xs truncate mt-0.5"
                        style={{ color: current ? skin.accent : skin.textMuted }}
                      >
                        {current ? current.title : ch.group}
                      </div>
                      {/* Desktop: Detailed metadata line */}
                      <div
                        className="hidden lg:block font-data text-xs truncate mt-0.5"
                        style={{ color: skin.textMuted }}
                      >
                        <span>{ch.format.toUpperCase()}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{ch.group}</span>
                        {(views > 0 || sortMode === 'most_viewed') && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>
                              {views} {views === 1 ? tr('dir.viewSingular') : tr('dir.viewPlural')}
                            </span>
                          </>
                        )}
                        {current && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span style={{ color: skin.textPrimary }}>{current.title}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  {/* Star & Play buttons retained on Desktop only */}
                  <div className="hidden lg:flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(ch.id)}
                      aria-label={ch.isFavorite ? tr('dir.removeFavorite') : tr('dir.addFavorite')}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
                      style={{ color: ch.isFavorite ? skin.accent : skin.textMuted }}
                    >
                      <Star
                        className="w-5 h-5"
                        fill={ch.isFavorite ? 'currentColor' : 'none'}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectChannel(ch)}
                      aria-label={tr('dir.tuneTo', { name: ch.name })}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center border stb-bevel cursor-pointer"
                      style={{
                        backgroundColor: isActive ? skin.accent : skin.panelBg,
                        color: isActive ? skin.accentText : skin.textPrimary,
                        borderColor: skin.border,
                      }}
                    >
                      <Play className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-2 max-lg:landscape:grid-cols-3 lg:grid-cols-2 gap-2.5 p-3">
            {filtered.map((ch) => {
              const isActive = ch.id === activeChannelId;
              const views = channelViewCounts[ch.id] ?? 0;
              const { current } = getCurrentAndNextProgram(
                ch,
                programs,
                nowMs,
                xmltvChannelNames
              );

              return (
                <div
                  key={ch.id}
                  {...makeLongPressHandlers(ch)}
                  className={`border-2 p-2.5 flex flex-col justify-between gap-2 stb-bevel select-none ${
                    skin.roundedCards ? 'rounded-lg' : ''
                  }`}
                  style={{
                    backgroundColor: isActive ? skin.headerBg : skin.cellBg,
                    borderColor: isActive ? skin.accent : skin.border,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleChannelCardClick(ch)}
                      className="flex-1 min-w-0 flex flex-col items-stretch gap-1.5 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ChannelLogoTile
                          channel={ch}
                          isActive={isActive}
                          skin={skin}
                        />
                        <div className="min-w-0 flex-1">
                          <div
                            className="font-osd text-lg sm:text-xl truncate leading-tight"
                            style={{ color: skin.textPrimary }}
                          >
                            {ch.name}
                          </div>
                          <div
                            className="hidden lg:block font-data text-[11px] truncate"
                            style={{ color: skin.textMuted }}
                          >
                            {ch.format.toUpperCase()} · {ch.group}
                          </div>
                        </div>
                      </div>
                      {/* Mobile & Tablet: Program directly below channel logo & name */}
                      <div
                        className="lg:hidden font-data text-[11px] truncate pt-1 border-t"
                        style={{
                          borderColor: skin.border,
                          color: current ? skin.accent : skin.textMuted,
                        }}
                      >
                        {current ? current.title : ch.group}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleFavorite(ch.id)}
                      aria-label={ch.isFavorite ? tr('dir.removeFavorite') : tr('dir.addFavorite')}
                      className="hidden lg:flex min-h-[38px] min-w-[38px] items-center justify-center cursor-pointer shrink-0"
                      style={{ color: ch.isFavorite ? skin.accent : skin.textMuted }}
                    >
                      <Star
                        className="w-4 h-4"
                        fill={ch.isFavorite ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>

                  {/* Desktop Card Footer */}
                  <div
                    className="hidden lg:flex items-center justify-between gap-2 pt-2 border-t"
                    style={{ borderColor: skin.border }}
                  >
                    <div className="min-w-0 flex-1 font-data text-[11px] truncate" style={{ color: skin.textMuted }}>
                      {current ? (
                        <span style={{ color: skin.textPrimary }}>
                          {tr('dir.nowPrefix', { title: current.title })}
                        </span>
                      ) : (
                        <span>{ch.group}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {(views > 0 || sortMode === 'most_viewed') && (
                        <span
                          className="font-data text-[10px] px-1.5 py-0.5 border flex items-center gap-1"
                          style={{
                            borderColor: skin.border,
                            color: skin.textMuted,
                            backgroundColor: skin.appBg,
                          }}
                        >
                          <Eye className="w-3 h-3" />
                          {views}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelectChannel(ch)}
                        aria-label={tr('dir.tuneTo', { name: ch.name })}
                        className="min-h-[34px] px-2.5 flex items-center gap-1 border stb-bevel font-data text-xs cursor-pointer"
                        style={{
                          backgroundColor: isActive ? skin.accent : skin.panelBg,
                          color: isActive ? skin.accentText : skin.textPrimary,
                          borderColor: skin.border,
                        }}
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{isActive ? tr('common.live') : tr('dir.tune')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : viewMode === 'tile' ? (
          <div className="grid grid-cols-3 max-lg:landscape:grid-cols-4 lg:grid-cols-4 gap-2.5 p-3">
            {filtered.map((ch) => {
              const isActive = ch.id === activeChannelId;
              const views = channelViewCounts[ch.id] ?? 0;

              return (
                <div
                  key={ch.id}
                  {...makeLongPressHandlers(ch)}
                  className={`group border-2 flex flex-col overflow-hidden stb-bevel select-none ${
                    skin.roundedCards ? 'rounded-lg' : ''
                  }`}
                  style={{
                    backgroundColor: isActive ? skin.headerBg : skin.cellBg,
                    borderColor: isActive ? skin.accent : skin.border,
                  }}
                >
                  <div className="relative aspect-[4/3] w-full border-b" style={{ borderColor: skin.border }}>
                    <button
                      type="button"
                      onClick={() => handleChannelCardClick(ch)}
                      aria-label={tr('dir.tuneTo', { name: ch.name })}
                      className="w-full h-full block cursor-pointer"
                    >
                      <ChannelArtworkStage
                        channel={ch}
                        skin={skin}
                        variant="tile"
                      />
                    </button>

                    <span
                      className="absolute top-1.5 left-1.5 px-1.5 py-0.5 font-pixel text-[10px] border pointer-events-none"
                      style={{
                        backgroundColor: isActive ? skin.accent : skin.appBg,
                        color: isActive ? skin.accentText : skin.accent,
                        borderColor: skin.border,
                      }}
                    >
                      {tr('common.ch')} {ch.number}
                    </span>

                    <button
                      type="button"
                      onClick={() => onToggleFavorite(ch.id)}
                      aria-label={ch.isFavorite ? tr('dir.removeFavorite') : tr('dir.addFavorite')}
                      className="hidden lg:flex absolute top-1 right-1 w-8 h-8 items-center justify-center cursor-pointer"
                      style={{
                        color: ch.isFavorite ? skin.accent : skin.textMuted,
                        backgroundColor: `${skin.appBg}cc`,
                      }}
                    >
                      <Star
                        className="w-4 h-4"
                        fill={ch.isFavorite ? 'currentColor' : 'none'}
                      />
                    </button>

                    {isActive && (
                      <span
                        className="hidden lg:inline-block absolute bottom-1.5 right-1.5 px-1.5 py-0.5 font-pixel text-[9px] pointer-events-none"
                        style={{
                          backgroundColor: skin.accent,
                          color: skin.accentText,
                        }}
                      >
                        {tr('common.onAir')}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleChannelCardClick(ch)}
                    className="px-2 py-1.5 text-center lg:text-left cursor-pointer flex-1 flex flex-col justify-center lg:justify-between"
                  >
                    <div
                      className="font-osd text-base sm:text-lg truncate leading-tight w-full"
                      style={{ color: skin.textPrimary }}
                    >
                      {ch.name}
                    </div>
                    <div
                      className="hidden lg:flex font-data text-[10px] truncate mt-0.5 items-center justify-between gap-1"
                      style={{ color: skin.textMuted }}
                    >
                      <span className="truncate">{ch.group}</span>
                      {(views > 0 || sortMode === 'most_viewed') && (
                        <span className="shrink-0">
                          {views}
                          {tr('dir.viewsShort')}
                        </span>
                      )}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          /* Poster View Mode */
          <div className="grid grid-cols-2 max-lg:landscape:grid-cols-5 lg:grid-cols-5 gap-3 p-3">
            {filtered.map((ch) => {
              const isActive = ch.id === activeChannelId;
              const views = channelViewCounts[ch.id] ?? 0;
              const { current } = getCurrentAndNextProgram(
                ch,
                programs,
                nowMs,
                xmltvChannelNames
              );

              return (
                <div
                  key={ch.id}
                  {...makeLongPressHandlers(ch)}
                  className={`group border-2 flex flex-col overflow-hidden stb-bevel select-none ${
                    skin.roundedCards ? 'rounded-lg' : ''
                  }`}
                  style={{
                    backgroundColor: isActive ? skin.headerBg : skin.cellBg,
                    borderColor: isActive ? skin.accent : skin.border,
                  }}
                >
                  <div
                    className="relative aspect-[2/3] w-full lg:border-b flex flex-col"
                    style={{ borderColor: skin.border }}
                  >
                    {/* Mobile & Tablet Poster: Number upper-left, Logo centered middle, Channel name centered below logo */}
                    <button
                      type="button"
                      onClick={() => handleChannelCardClick(ch)}
                      aria-label={tr('dir.tuneTo', { name: ch.name })}
                      className="lg:hidden w-full h-full flex flex-col items-center justify-center p-2.5 pt-8 gap-2 cursor-pointer"
                      style={{
                        background: `linear-gradient(160deg, ${skin.headerBg} 0%, ${skin.appBg} 100%)`,
                      }}
                    >
                      <div className="w-full flex items-center justify-center flex-1 min-h-0">
                        {ch.logo ? (
                          <img
                            src={ch.logo}
                            alt={`${ch.name} logo`}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            className="w-4/5 max-h-24 object-contain"
                          />
                        ) : (
                          <span
                            className="font-osd text-xl text-center leading-tight"
                            style={{ color: skin.accent }}
                          >
                            {ch.callsign}
                          </span>
                        )}
                      </div>
                      <div
                        className="font-osd text-base sm:text-lg text-center leading-tight line-clamp-2 w-full"
                        style={{ color: skin.textPrimary }}
                      >
                        {ch.name}
                      </div>
                    </button>

                    {/* Desktop Poster Stage */}
                    <button
                      type="button"
                      onClick={() => onSelectChannel(ch)}
                      aria-label={tr('dir.tuneTo', { name: ch.name })}
                      className="hidden lg:block w-full h-full cursor-pointer"
                    >
                      <ChannelArtworkStage
                        channel={ch}
                        skin={skin}
                        variant="poster"
                      />
                    </button>

                    {/* Top Poster Badges */}
                    <div className="absolute top-2 left-2 right-2 flex items-start justify-between gap-1 pointer-events-none">
                      <span
                        className="px-1.5 py-0.5 font-pixel text-[10px] border"
                        style={{
                          backgroundColor: isActive ? skin.accent : skin.appBg,
                          color: isActive ? skin.accentText : skin.accent,
                          borderColor: skin.border,
                        }}
                      >
                        {tr('common.ch')} {ch.number}
                      </span>
                      <span
                        className="hidden lg:inline-block px-1.5 py-0.5 font-data text-[10px] border uppercase"
                        style={{
                          backgroundColor: `${skin.appBg}dd`,
                          color: skin.textMuted,
                          borderColor: skin.border,
                        }}
                      >
                        {ch.format}
                      </span>
                    </div>

                    {/* Desktop Poster Overlay Synopsis / Live Program */}
                    <div
                      className="hidden lg:block absolute inset-x-0 bottom-0 p-2 border-t pointer-events-none"
                      style={{
                        backgroundColor: `${skin.appBg}e8`,
                        borderColor: skin.border,
                      }}
                    >
                      <div
                        className="font-osd text-lg truncate leading-tight"
                        style={{ color: skin.textPrimary }}
                      >
                        {ch.name}
                      </div>
                      <div
                        className="font-data text-[10px] truncate mt-0.5"
                        style={{ color: current ? skin.accent : skin.textMuted }}
                      >
                        {current ? current.title : ch.group}
                      </div>
                    </div>
                  </div>

                  {/* Desktop Poster Card Footer Actions */}
                  <div
                    className="hidden lg:flex px-2 py-1.5 items-center justify-between gap-1"
                    style={{ backgroundColor: skin.panelBg }}
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(ch.id)}
                        aria-label={ch.isFavorite ? tr('dir.removeFavorite') : tr('dir.addFavorite')}
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center cursor-pointer"
                        style={{ color: ch.isFavorite ? skin.accent : skin.textMuted }}
                      >
                        <Star
                          className="w-4 h-4"
                          fill={ch.isFavorite ? 'currentColor' : 'none'}
                        />
                      </button>
                      {(views > 0 || sortMode === 'most_viewed') && (
                        <span
                          className="font-data text-[10px] flex items-center gap-1 truncate"
                          style={{ color: skin.textMuted }}
                        >
                          <Eye className="w-3 h-3 shrink-0" />
                          <span>{views}</span>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectChannel(ch)}
                      aria-label={tr('dir.tuneTo', { name: ch.name })}
                      className="min-h-[34px] px-2.5 flex items-center gap-1 border stb-bevel font-data text-[11px] cursor-pointer"
                      style={{
                        backgroundColor: isActive ? skin.accent : skin.appBg,
                        color: isActive ? skin.accentText : skin.textPrimary,
                        borderColor: skin.border,
                      }}
                    >
                      <Play className="w-3 h-3" />
                      <span>{isActive ? tr('common.live') : tr('dir.watch')}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Long-Press Channel Action Popup */}
      {liveActionChannel && (
        <div
          onClick={() => setActionChannel(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-label={tr('dir.optionsFor', { name: liveActionChannel.name })}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs border-2 p-3.5 stb-bevel shadow-2xl space-y-3"
            style={{
              backgroundColor: skin.panelBg,
              borderColor: skin.accent,
              color: skin.textPrimary,
            }}
          >
            <div
              className="flex items-center justify-between gap-2 pb-2 border-b"
              style={{ borderColor: skin.border }}
            >
              <div className="flex items-center gap-2 min-w-0">
                {liveActionChannel.logo && (
                  <img
                    src={liveActionChannel.logo}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-8 h-6 object-contain shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div
                    className="font-pixel text-xs truncate"
                    style={{ color: skin.accent }}
                  >
                    {tr('common.ch')} {liveActionChannel.number} · {liveActionChannel.name}
                  </div>
                  <div
                    className="font-data text-[10px] truncate"
                    style={{ color: skin.textMuted }}
                  >
                    {liveActionChannel.group}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActionChannel(null)}
                aria-label={tr('dir.closeOptions')}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center border cursor-pointer shrink-0"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  onToggleFavorite(liveActionChannel.id);
                  setActionChannel(null);
                }}
                className="w-full min-h-[44px] px-3 border stb-bevel font-data text-xs font-semibold flex items-center gap-2.5 cursor-pointer"
                style={{
                  backgroundColor: liveActionChannel.isFavorite
                    ? skin.headerBg
                    : skin.appBg,
                  borderColor: liveActionChannel.isFavorite
                    ? skin.accent
                    : skin.border,
                  color: liveActionChannel.isFavorite
                    ? skin.accent
                    : skin.textPrimary,
                }}
              >
                <Star
                  className="w-4 h-4 shrink-0"
                  style={{ color: skin.accent }}
                  fill={liveActionChannel.isFavorite ? 'currentColor' : 'none'}
                />
                <span>
                  {liveActionChannel.isFavorite
                    ? tr('dir.removeFromFavorites')
                    : tr('dir.addToFavorites')}
                </span>
              </button>

              {activeGroup === 'Recently watched' &&
                onRemoveRecentlyWatched &&
                (recentChannelIds.includes(liveActionChannel.id) ||
                  (channelViewCounts[liveActionChannel.id] ?? 0) > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      onRemoveRecentlyWatched(liveActionChannel.id);
                      setActionChannel(null);
                    }}
                    className="w-full min-h-[44px] px-3 border stb-bevel font-data text-xs font-semibold flex items-center gap-2.5 cursor-pointer"
                    style={{
                      backgroundColor: skin.appBg,
                      borderColor: skin.border,
                      color: skin.textPrimary,
                    }}
                  >
                    <Trash2 className="w-4 h-4 shrink-0" style={{ color: skin.accent }} />
                    <span>{tr('dir.removeFromRecent')}</span>
                  </button>
                )}

              <button
                type="button"
                onClick={() => {
                  setGuideModalChannel(liveActionChannel);
                  setActionChannel(null);
                }}
                className="w-full min-h-[44px] px-3 border stb-bevel font-data text-xs font-semibold flex items-center gap-2.5 cursor-pointer"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
              >
                <Tv className="w-4 h-4 shrink-0" style={{ color: skin.accent }} />
                <span>{tr('dir.programGuide')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Channel Program Guide Modal (opened from long-press Program Guide button) */}
      {guideModalChannel && (
        <div
          onClick={() => setGuideModalChannel(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-label={tr('dir.programGuideFor', { name: guideModalChannel.name })}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[82dvh] flex flex-col border-2 stb-bevel shadow-2xl overflow-hidden"
            style={{
              backgroundColor: skin.panelBg,
              borderColor: skin.accent,
              color: skin.textPrimary,
            }}
          >
            <div
              className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
              style={{
                background: skin.headerGradient,
                borderColor: skin.border,
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {guideModalChannel.logo && (
                  <img
                    src={guideModalChannel.logo}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-8 h-6 object-contain shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div
                    className="font-pixel text-xs sm:text-sm truncate"
                    style={{ color: skin.accent }}
                  >
                    {tr('common.ch')} {guideModalChannel.number} · {guideModalChannel.name}
                  </div>
                  <div
                    className="font-data text-[11px] truncate"
                    style={{ color: skin.textMuted }}
                  >
                    {tr('dir.channelProgramGuide')}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setGuideModalChannel(null)}
                aria-label={tr('dir.closeProgramGuide')}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center border stb-bevel cursor-pointer shrink-0"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.border,
                  color: skin.textPrimary,
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto divide-y retro-scroll">
              {guideModalPrograms.length === 0 ? (
                <div
                  className="p-6 text-center font-data text-xs"
                  style={{ color: skin.textMuted }}
                >
                  {tr('dir.noEpgForChannel', { name: guideModalChannel.name })}
                </div>
              ) : (
                guideModalPrograms.map((prog) => {
                  const isLiveNow = prog.start <= nowMs && prog.stop > nowMs;
                  const formattedEp = formatEpisodeInfoForDisplay(
                    prog.episodeInfo,
                    episodeCodeFormat
                  );
                  return (
                    <div
                      key={prog.id}
                      className="p-3 space-y-1"
                      style={{
                        backgroundColor: isLiveNow ? skin.headerBg : skin.cellBg,
                        borderColor: skin.border,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-data text-[11px] font-semibold"
                          style={{ color: isLiveNow ? skin.accent : skin.textMuted }}
                        >
                          {formatBroadcastTime(prog.start)} –{' '}
                          {formatBroadcastTime(prog.stop)}
                        </span>
                        {isLiveNow && (
                          <span
                            className="px-1.5 py-0.5 font-pixel text-[9px]"
                            style={{
                              backgroundColor: skin.theme?.statusLive ?? skin.accent,
                              color: skin.theme?.statusLive ? '#052E16' : skin.accentText,
                            }}
                          >
                            {tr('common.onAir')}
                          </span>
                        )}
                      </div>
                      <div className="font-osd text-xl leading-tight">
                        {prog.title}
                      </div>
                      {formattedEp && (
                        <div
                          className="font-data text-[11px] font-semibold"
                          style={{ color: skin.accent }}
                        >
                          {formattedEp}
                        </div>
                      )}
                      {prog.description && (
                        <p
                          className="font-data text-xs leading-snug"
                          style={{ color: skin.textMuted }}
                        >
                          {prog.description}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div
              className="p-2.5 border-t flex items-center justify-end gap-2 shrink-0"
              style={{
                backgroundColor: skin.headerBg,
                borderColor: skin.border,
              }}
            >
              <button
                type="button"
                onClick={() => {
                  const target = guideModalChannel;
                  setGuideModalChannel(null);
                  onSelectChannel(target);
                }}
                className="min-h-[38px] px-4 font-pixel text-xs stb-bevel flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: skin.accent,
                  color: skin.accentText,
                }}
              >
                <Play className="w-3.5 h-3.5" />
                <span>{tr('dir.watchChannel')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
