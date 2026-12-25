import React, { useEffect, useRef, useState } from 'react';
import Hls, {
  type LoaderCallbacks,
  type LoaderConfiguration,
  type LoaderContext,
} from 'hls.js';
import * as dashjs from 'dashjs';
import {
  AlertTriangle,
  AudioLines,
  Captions,
  Check,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Film,
  Info,
  List,
  Maximize,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Star,
  Tv,
  X,
} from 'lucide-react';
import type {
  AspectRatioMode,
  Channel,
  EpgProgram,
  ReceiverSkin,
  VhsEffectsConfig,
  Weather3Config,
} from '../types/iptv';
import {
  ASPECT_RATIO_MODES,
  DECODER_OPTIONS,
  OSD_DEFAULT_FONTS,
  OSD_STYLES,
  formatEpisodeInfoForDisplay,
} from '../constants/themes';
import { BARKER_BG_IMAGE, TEST_CARD_IMAGE } from '../data/defaultLineup';
import { resolveFontFamily, useCustomFonts } from '../utils/customFonts';
import { formatBroadcastTime, getProgramsForChannel } from '../utils/epgLookup';
import { buildDashProtectionData } from '../utils/drmHelper';
import {
  WEATHER_LOC_EVENT,
  detectGpsWeatherLocation,
  fetchActiveSevereWeatherAlerts,
  loadSavedWeatherLocation,
  saveWeatherLocation,
  type SevereWeatherAlert,
  type WeatherLocation,
} from '../utils/weatherAstronomy';
import { ReceiverEmblem } from './ReceiverSkinGraphics';
import {
  BroadcastOsdOverlay,
  TransponderAcquisitionOverlay,
} from './PlayerOverlays';
import { WeatherChannelScreen } from './WeatherChannelScreen';
import { PrevueChannelScreen } from './PrevueChannelScreen';
import { EpgJrChannelScreen } from './EpgJrChannelScreen';
import { OnDemandPortalScreen } from './OnDemandPortalScreen';
import { IptvGreetingScreen } from './IptvGreetingScreen';
import { SmpteColorBarsScreen } from './SmpteColorBarsScreen';
import { EbuColorBarsScreen } from './EbuColorBarsScreen';
import { GeometryTestScreen } from './GeometryTestScreen';
import {
  createTranslator,
  translateAspectOption,
  translateDecoderOption,
  translateOsdStyleOption,
} from '../i18n/translations';

interface CrtVideoPlayerProps {
  channel: Channel;
  channels: Channel[];
  guideChannels?: Channel[];
  epgPrograms: EpgProgram[];
  xmltvChannelNames: Record<string, string>;
  playlistName?: string;
  guidePlaylistName?: string;
  currentProgram?: EpgProgram;
  nextProgram?: EpgProgram;
  skin: ReceiverSkin;
  effects: VhsEffectsConfig;
  nowMs: number;
  channelNumberInput: string;
  volume: number;
  isMuted: boolean;
  isSuspended?: boolean;
  volumeOsdTick: number;
  remotePlayToggleTick?: number;
  remoteAspectTick?: number;
  onSetVolume?: (nextVolume: number) => void;
  onChannelStep: (delta: -1 | 1) => void;
  onSelectChannel: (channel: Channel) => void;
  onToggleFavorite?: (channelId: string) => void;
  onUpdateChannelDrm?: (channelId: string, licenseKey: string) => void;
  onUpdateEffects?: (patch: Partial<VhsEffectsConfig>) => void;
  onUpdateWeatherConfig?: (patch: Partial<Weather3Config>) => void;
  onOpenMenu?: () => void;
}

interface QualityOption {
  index: number;
  label: string;
  detail?: string;
}

interface TrackOption {
  index: number;
  label: string;
  detail?: string;
}

type TrackMenuKind = 'subtitles' | 'audio' | 'video';

interface Html5AudioTrackLike {
  label?: string;
  language?: string;
  enabled?: boolean;
}

interface Html5AudioTrackListLike {
  length: number;
  [index: number]: Html5AudioTrackLike;
}

function TvStaticCanvas({
  active,
  className = 'opacity-85 z-10',
}: {
  active: boolean;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const width = 160;
    const height = 90;
    canvas.width = width;
    canvas.height = height;
    const imgData = ctx.createImageData(width, height);

    const drawNoise = () => {
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const shade = Math.floor(Math.random() * 210);
        data[i] = shade;
        data[i + 1] = shade;
        data[i + 2] = shade;
        data[i + 3] = 255;
      }
      ctx.putImageData(imgData, 0, 0);
      rafId = requestAnimationFrame(drawNoise);
    };

    rafId = requestAnimationFrame(drawNoise);
    return () => cancelAnimationFrame(rafId);
  }, [active]);

  if (!active) return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`absolute inset-0 w-full h-full object-cover pointer-events-none ${className}`}
      style={{ imageRendering: 'pixelated' }}
    />
  );
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

function isAlreadyProxied(url: string): boolean {
  return url.startsWith('/api/proxy?') || url.includes('/api/proxy?url=');
}

function toProxyUrl(url: string): string {
  if (!isHttpUrl(url) || isAlreadyProxied(url)) return url;
  return `/api/proxy?url=${encodeURIComponent(url)}`;
}

function fromProxyUrl(url: string): string {
  try {
    if (url.startsWith('/api/proxy')) {
      const parsed = new URL(url, window.location.origin);
      return parsed.searchParams.get('url') || url;
    }
    const parsed = new URL(url);
    if (parsed.pathname === '/api/proxy') {
      return parsed.searchParams.get('url') || url;
    }
  } catch {
    // Ignore malformed URLs
  }
  return url;
}

function shouldStartProxied(url: string): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.protocol === 'https:' && /^http:\/\//i.test(url.trim());
}

function createProxiedHlsLoader(): typeof Hls.DefaultConfig.loader {
  const BaseLoader = Hls.DefaultConfig.loader;
  return class ProxiedHlsLoader extends BaseLoader {
    load(
      context: LoaderContext,
      config: LoaderConfiguration,
      callbacks: LoaderCallbacks<LoaderContext>
    ): void {
      const originalUrl = fromProxyUrl(context.url);
      const proxiedContext: LoaderContext = isHttpUrl(originalUrl)
        ? { ...context, url: toProxyUrl(originalUrl) }
        : context;

      const wrappedCallbacks: LoaderCallbacks<LoaderContext> = {
        ...callbacks,
        onSuccess: (response, stats, ctx, networkDetails) => {
          const upstreamUrl =
            (typeof this.getResponseHeader === 'function'
              ? this.getResponseHeader('X-Proxied-URL')
              : null) || originalUrl;
          callbacks.onSuccess(
            { ...response, url: upstreamUrl },
            stats,
            { ...ctx, url: upstreamUrl },
            networkDetails
          );
        },
        onError: (error, ctx, networkDetails, stats) => {
          callbacks.onError(error, { ...ctx, url: originalUrl }, networkDetails, stats);
        },
        onTimeout: (stats, ctx, networkDetails) => {
          callbacks.onTimeout(stats, { ...ctx, url: originalUrl }, networkDetails);
        },
      };

      super.load(proxiedContext, config, wrappedCallbacks);
    }
  } as unknown as typeof Hls.DefaultConfig.loader;
}

type EngineKind =
  | 'HLS'
  | 'DASH'
  | 'DIRECT'
  | 'BARKER'
  | 'WEATHER'
  | 'PREVUE'
  | 'EPGJR'
  | 'ONDEMAND'
  | 'GREETING'
  | 'TESTBARS'
  | 'EBUTEST'
  | 'GRIDTEST'
  | 'AUDIO';

function formatVodTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatLiveClock12h(epochMs: number): string {
  const d = new Date(epochMs);
  const rawH = d.getHours();
  const period = rawH >= 12 ? 'pm' : 'am';
  const h12 = rawH % 12 === 0 ? 12 : rawH % 12;
  const hh = String(h12).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss} ${period}`;
}

function formatProgramTime12h(epochMs: number): string {
  const d = new Date(epochMs);
  const rawH = d.getHours();
  const period = rawH >= 12 ? 'pm' : 'am';
  const h12 = rawH % 12 === 0 ? 12 : rawH % 12;
  const hh = String(h12).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm} ${period}`;
}

type ScreenOrientationLockType =
  | 'any'
  | 'natural'
  | 'landscape'
  | 'portrait'
  | 'portrait-primary'
  | 'portrait-secondary'
  | 'landscape-primary'
  | 'landscape-secondary';

type ScreenOrientationWithLock = ScreenOrientation & {
  lock?: (orientation: ScreenOrientationLockType) => Promise<void>;
  unlock?: () => void;
};

const AUTO_ROTATE_STORAGE_KEY = 'retrosat_auto_rotate_v1';

function detectMobileOrTabletDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const uaMobileOrTablet =
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Tablet/i.test(
      navigator.userAgent
    );
  const isIpadDesktopMode =
    navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1;
  const compactViewport = window.innerWidth < 1024;
  return (
    coarsePointer ||
    uaMobileOrTablet ||
    isIpadDesktopMode ||
    compactViewport
  );
}

interface PlaybackRouteState {
  channelKey: string;
  useProxy: boolean;
  engineOverride: 'HLS' | 'DASH' | 'DIRECT' | null;
  attempt: number;
}

export const CrtVideoPlayer: React.FC<CrtVideoPlayerProps> = ({
  channel,
  channels,
  guideChannels,
  epgPrograms,
  xmltvChannelNames,
  playlistName,
  guidePlaylistName,
  currentProgram,
  nextProgram,
  skin,
  effects,
  nowMs,
  channelNumberInput,
  volume,
  isMuted,
  isSuspended = false,
  volumeOsdTick,
  remotePlayToggleTick = 0,
  remoteAspectTick = 0,
  onSetVolume,
  onChannelStep,
  onSelectChannel,
  onToggleFavorite,
  onUpdateChannelDrm,
  onUpdateEffects,
  onUpdateWeatherConfig,
  onOpenMenu,
}) => {
  const lang = effects.language;
  const tr = createTranslator(lang);
  const customFonts = useCustomFonts();
  const osdDurationMs = Math.max(1, Math.min(10, Math.round(effects.osdDisplayDuration ?? 5))) * 1000;
  const osdDurationMsRef = useRef(osdDurationMs);
  osdDurationMsRef.current = osdDurationMs;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const dashRef = useRef<dashjs.MediaPlayerClass | null>(null);
  const activeEngineRef = useRef<EngineKind>('DIRECT');
  const togglePlayWithBannerRef = useRef<() => void>(() => {});
  const triggerAspectBannerRef = useRef<() => void>(() => {});
  const prevRemotePlayTickRef = useRef(remotePlayToggleTick);
  const prevRemoteAspectTickRef = useRef(remoteAspectTick);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const isSuspendedRef = useRef(isSuspended);
  isSuspendedRef.current = isSuspended;
  const pendingUnmutedPlayRef = useRef(false);
  const hasChannelsRef = useRef(channels.length > 0);
  hasChannelsRef.current = channels.length > 0;

  const [queueState, setQueueState] = useState<{ channelId: string; index: number }>({
    channelId: channel.id,
    index: 0,
  });

  const queueItems =
    channel.playlistItems && channel.playlistItems.length > 0
      ? channel.playlistItems
      : null;
  const activeQueueIndex =
    queueItems && queueState.channelId === channel.id
      ? queueState.index % queueItems.length
      : 0;
  const activeQueueItem = queueItems ? queueItems[activeQueueIndex] : null;
  const effectiveUrl = (activeQueueItem?.url || channel.url).trim();
  const effectiveFormat = activeQueueItem?.format || channel.format;
  const isAudioChannel = effectiveFormat === 'audio';

  const channelKey = `${channel.id}|${effectiveUrl}|${effectiveFormat}|${activeQueueItem?.id || ''}|${channel.drmLicenseType || ''}|${channel.drmLicenseKey || ''}`;

  const [playbackRoute, setPlaybackRoute] = useState<PlaybackRouteState>(() => ({
    channelKey,
    useProxy: shouldStartProxied(effectiveUrl),
    engineOverride: null,
    attempt: 0,
  }));

  const effectiveUseProxy =
    playbackRoute.channelKey === channelKey
      ? playbackRoute.useProxy
      : shouldStartProxied(effectiveUrl);
  const effectiveEngineOverride =
    playbackRoute.channelKey === channelKey ? playbackRoute.engineOverride : null;
  const effectiveAttempt =
    playbackRoute.channelKey === channelKey ? playbackRoute.attempt : 0;

  const [isPlaying, setIsPlaying] = useState(true);
  const [isBuffering, setIsBuffering] = useState(false);
  const [tuningStatic, setTuningStatic] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [isDrmError, setIsDrmError] = useState(false);
  const [drmKeyDraft, setDrmKeyDraft] = useState('');
  const [weatherLocForAlerts, setWeatherLocForAlerts] = useState<WeatherLocation>(() =>
    loadSavedWeatherLocation()
  );
  const [severeAlerts, setSevereAlerts] = useState<SevereWeatherAlert[]>([]);

  useEffect(() => {
    const handleLocUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<WeatherLocation>).detail;
      if (detail) setWeatherLocForAlerts(detail);
    };
    window.addEventListener(WEATHER_LOC_EVENT, handleLocUpdate);
    return () => window.removeEventListener(WEATHER_LOC_EVENT, handleLocUpdate);
  }, []);

  useEffect(() => {
    if (!effects.weather3.useMyLocation) return;
    let cancelled = false;
    detectGpsWeatherLocation()
      .then((loc) => {
        if (cancelled) return;
        setWeatherLocForAlerts(loc);
        saveWeatherLocation(loc);
      })
      .catch(() => {
        // Keep last known location
      });
    return () => {
      cancelled = true;
    };
  }, [effects.weather3.useMyLocation]);

  useEffect(() => {
    if (!effects.weather3.severeWeatherAlerts) {
      setSevereAlerts([]);
      return;
    }
    let cancelled = false;
    const pollAlerts = async () => {
      const found = await fetchActiveSevereWeatherAlerts(weatherLocForAlerts);
      if (!cancelled) setSevereAlerts(found);
    };
    pollAlerts();
    const timer = window.setInterval(pollAlerts, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [effects.weather3.severeWeatherAlerts, weatherLocForAlerts]);
  const [showTransientOsd, setShowTransientOsd] = useState(true);
  const [showVolumeOsd, setShowVolumeOsd] = useState(false);
  const [qualities, setQualities] = useState<QualityOption[]>([]);
  const [selectedQuality, setSelectedQuality] = useState<number>(-1);
  const [audioTracks, setAudioTracks] = useState<TrackOption[]>([]);
  const [selectedAudioTrack, setSelectedAudioTrack] = useState<number>(0);
  const [subtitleTracks, setSubtitleTracks] = useState<TrackOption[]>([]);
  const [selectedSubtitleTrack, setSelectedSubtitleTrack] = useState<number>(-1);
  const [videoTrackType, setVideoTrackType] = useState<string>('Auto');
  const [audioTrackType, setAudioTrackType] = useState<string>('Stereo AAC');
  const [videoResolution, setVideoResolution] = useState<string>('');
  const [naturalVideoDims, setNaturalVideoDims] = useState<{
    channelKey: string;
    width: number;
    height: number;
  } | null>(null);
  const [showInfoOverlay, setShowInfoOverlay] = useState<boolean>(false);
  const [openTrackMenu, setOpenTrackMenu] = useState<TrackMenuKind | null>(null);
  const [guideOverlayChannelId, setGuideOverlayChannelId] = useState<string | null>(null);
  const [activeEngine, setActiveEngine] = useState<EngineKind>('DIRECT');
  const [barkerLoadFailed, setBarkerLoadFailed] = useState(false);
  const [testCardLoadFailed, setTestCardLoadFailed] = useState(false);
  const [osdLogoFailed, setOsdLogoFailed] = useState(false);
  const [vodTime, setVodTime] = useState(0);
  const [vodDuration, setVodDuration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMobileOrTablet, setIsMobileOrTablet] = useState<boolean>(() =>
    detectMobileOrTabletDevice()
  );
  const [isLandscape, setIsLandscape] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth > window.innerHeight : false
  );
  const [systemBrightness, setSystemBrightness] = useState<number>(1);
  const [showBrightnessOsd, setShowBrightnessOsd] = useState<boolean>(false);
  const brightnessOsdTimerRef = useRef<number | null>(null);
  const [autoRotateEnabled, setAutoRotateEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTO_ROTATE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [gestureBanner, setGestureBanner] = useState<string | null>(null);
  const [fullscreenMoreMenuOpen, setFullscreenMoreMenuOpen] = useState(false);
  const [fullscreenMenuView, setFullscreenMenuView] = useState<
    'main' | 'display_design' | 'video_scaling' | 'processing'
  >('main');
  const [showChannelListOverlay, setShowChannelListOverlay] = useState(false);
  const [channelListCategoryIndex, setChannelListCategoryIndex] = useState(0);
  const gestureBannerTimerRef = useRef<number | null>(null);
  const fullscreenOsdTimerRef = useRef<number | null>(null);
  const autoRotateRef = useRef(autoRotateEnabled);
  autoRotateRef.current = autoRotateEnabled;
  const touchStateRef = useRef<{
    active: boolean;
    identifier: number;
    startX: number;
    startY: number;
    rectLeft: number;
    rectWidth: number;
    rectHeight: number;
    mode: 'pending' | 'volume' | 'brightness' | 'swipe' | 'longpress' | 'ignore';
    startVolume: number;
    startBrightness: number;
    longPressTimer: number | null;
    lastDx: number;
  }>({
    active: false,
    identifier: -1,
    startX: 0,
    startY: 0,
    rectLeft: 0,
    rectWidth: 1,
    rectHeight: 1,
    mode: 'pending',
    startVolume: 0.8,
    startBrightness: 1,
    longPressTimer: null,
    lastDx: 0,
  });
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({
    time: 0,
    x: 0,
    y: 0,
  });
  const suppressNextClickUntilRef = useRef<number>(0);
  const singleTapTimerRef = useRef<number | null>(null);
  const [streamRestartNonce, setStreamRestartNonce] = useState(0);
  const prevFsRef = useRef(false);
  const effectsRef = useRef(effects);
  effectsRef.current = effects;
  const prevTransponderModeRef = useRef(effects.transponderMode);
  const prevTransponderTopLogoRef = useRef(effects.transponderTopLogo);
  const prevOsdStyleRef = useRef(effects.osdStyle);

  useEffect(() => {
    const touchRef = touchStateRef.current;
    return () => {
      if (gestureBannerTimerRef.current) window.clearTimeout(gestureBannerTimerRef.current);
      if (fullscreenOsdTimerRef.current) window.clearTimeout(fullscreenOsdTimerRef.current);
      if (brightnessOsdTimerRef.current) window.clearTimeout(brightnessOsdTimerRef.current);
      if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
      if (touchRef.longPressTimer) window.clearTimeout(touchRef.longPressTimer);
    };
  }, []);

  useEffect(() => {
    const updateDeviceFlag = () => {
      setIsMobileOrTablet(detectMobileOrTabletDevice());
      setIsLandscape(window.innerWidth > window.innerHeight);
    };
    updateDeviceFlag();
    window.addEventListener('resize', updateDeviceFlag);
    const mq = window.matchMedia?.('(pointer: coarse)');
    mq?.addEventListener?.('change', updateDeviceFlag);
    return () => {
      window.removeEventListener('resize', updateDeviceFlag);
      mq?.removeEventListener?.('change', updateDeviceFlag);
    };
  }, []);

  useEffect(() => {
    const updateFullscreen = () => {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
      };
      const videoEl = videoRef.current as
        | (HTMLVideoElement & { webkitDisplayingFullscreen?: boolean })
        | null;
      const nextFs = Boolean(
        doc.fullscreenElement ||
          doc.webkitFullscreenElement ||
          videoEl?.webkitDisplayingFullscreen
      );
      const changed = nextFs !== prevFsRef.current;
      prevFsRef.current = nextFs;
      setIsFullscreen(nextFs);

      if (changed && effectsRef.current.restartVideoStream) {
        setStreamRestartNonce((n) => n + 1);
      }

      const orientation = (typeof screen !== 'undefined'
        ? screen.orientation
        : undefined) as ScreenOrientationWithLock | undefined;
      if (nextFs) {
        setShowTransientOsd(true);
        if (fullscreenOsdTimerRef.current) {
          window.clearTimeout(fullscreenOsdTimerRef.current);
        }
        fullscreenOsdTimerRef.current = window.setTimeout(() => {
          setShowTransientOsd(false);
        }, osdDurationMsRef.current);
        if (effectsRef.current.forceLandscapeFullscreen) {
          try {
            orientation?.lock?.('landscape')?.catch(() => {});
          } catch {
            // Ignore unsupported orientation lock
          }
        } else if (autoRotateRef.current) {
          try {
            orientation?.unlock?.();
          } catch {
            // Ignore orientation API errors on unsupported browsers
          }
        }
      } else {
        setFullscreenMoreMenuOpen(false);
        setFullscreenMenuView('main');
        setShowChannelListOverlay(false);
        try {
          orientation?.unlock?.();
        } catch {
          // Ignore orientation API errors on unsupported browsers
        }
      }
    };

    updateFullscreen();
    document.addEventListener('fullscreenchange', updateFullscreen);
    document.addEventListener('webkitfullscreenchange', updateFullscreen);
    const videoEl = videoRef.current;
    videoEl?.addEventListener('webkitbeginfullscreen', updateFullscreen);
    videoEl?.addEventListener('webkitendfullscreen', updateFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', updateFullscreen);
      document.removeEventListener('webkitfullscreenchange', updateFullscreen);
      videoEl?.removeEventListener('webkitbeginfullscreen', updateFullscreen);
      videoEl?.removeEventListener('webkitendfullscreen', updateFullscreen);
    };
  }, []);

  useEffect(() => {
    setVodTime(0);
    setVodDuration(0);
    setShowInfoOverlay(false);
    setOpenTrackMenu(null);
    setGuideOverlayChannelId(null);
    setFullscreenMoreMenuOpen(false);
    setFullscreenMenuView('main');
    setShowChannelListOverlay(false);
  }, [channelKey]);

  // Trigger transient 90s channel-change OSD and analog transponder acquisition flash
  useEffect(() => {
    setOsdLogoFailed(false);
    setShowTransientOsd(true);
    setTuningStatic(true);
    const staticTimer = window.setTimeout(() => setTuningStatic(false), 650);
    const osdTimer = window.setTimeout(
      () => setShowTransientOsd(false),
      osdDurationMsRef.current
    );
    return () => {
      window.clearTimeout(staticTimer);
      window.clearTimeout(osdTimer);
    };
  }, [channel.id, channel.logo]);

  // Brief preview when switching Acquiring Transponder design or its top logo in CRT FX
  useEffect(() => {
    if (
      prevTransponderModeRef.current === effects.transponderMode &&
      prevTransponderTopLogoRef.current === effects.transponderTopLogo
    ) {
      return;
    }
    prevTransponderModeRef.current = effects.transponderMode;
    prevTransponderTopLogoRef.current = effects.transponderTopLogo;
    setTuningStatic(true);
    const timer = window.setTimeout(() => setTuningStatic(false), 1600);
    return () => window.clearTimeout(timer);
  }, [effects.transponderMode, effects.transponderTopLogo]);

  // Show OSD briefly when switching OSD design in CRT FX
  useEffect(() => {
    if (prevOsdStyleRef.current === effects.osdStyle) return;
    prevOsdStyleRef.current = effects.osdStyle;
    setShowTransientOsd(true);
    const timer = window.setTimeout(() => setShowTransientOsd(false), osdDurationMsRef.current);
    return () => window.clearTimeout(timer);
  }, [effects.osdStyle]);

  // Show transient CRT Volume OSD when volume or mute changes via remote or player controls
  useEffect(() => {
    if (volumeOsdTick <= 0) return;
    setShowVolumeOsd(true);
    const timer = window.setTimeout(() => setShowVolumeOsd(false), 2200);
    return () => window.clearTimeout(timer);
  }, [volumeOsdTick]);

  // Trigger play/pause toggle when Play/Pause is pressed on the remote control
  useEffect(() => {
    if (remotePlayToggleTick <= prevRemotePlayTickRef.current) return;
    prevRemotePlayTickRef.current = remotePlayToggleTick;
    togglePlayWithBannerRef.current();
  }, [remotePlayToggleTick]);

  // Show transient aspect mode banner when ASPECT is pressed on the remote control
  useEffect(() => {
    if (remoteAspectTick <= prevRemoteAspectTickRef.current) return;
    prevRemoteAspectTickRef.current = remoteAspectTick;
    triggerAspectBannerRef.current();
  }, [remoteAspectTick]);

  // Attach HLS / DASH / Native video engine when channel or fallback route changes
  useEffect(() => {
    let cancelled = false;
    const video = videoRef.current;
    setStreamError(null);
    setIsDrmError(false);
    setDrmKeyDraft(channel.drmLicenseKey || '');
    setQualities([]);
    setSelectedQuality(-1);
    setAudioTracks([]);
    setSelectedAudioTrack(0);
    setSubtitleTracks([]);
    setSelectedSubtitleTrack(-1);
    setVideoTrackType(isAudioChannel ? 'Audio Only' : 'Auto');
    setAudioTrackType(isAudioChannel ? 'Audio Stream' : 'Stereo');
    setVideoResolution(isAudioChannel ? 'Audio Only' : '');

    const setEngine = (engine: EngineKind) => {
      activeEngineRef.current = engine;
      setActiveEngine(engine);
    };

    const cleanupEngines = () => {
      cancelled = true;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      if (dashRef.current) {
        const staleDash = dashRef.current;
        dashRef.current = null;
        try {
          staleDash.destroy();
        } catch {
          // ignore teardown errors
        }
      }
    };

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    if (dashRef.current) {
      const staleDash = dashRef.current;
      dashRef.current = null;
      try {
        staleDash.destroy();
      } catch {
        // ignore teardown errors
      }
    }

    if (channels.length === 0 || isSuspended) {
      pendingUnmutedPlayRef.current = false;
      setIsBuffering(false);
      setIsPlaying(false);
      if (isSuspended) {
        setTuningStatic(false);
        setShowTransientOsd(false);
      }
      if (video) {
        video.pause();
        video.removeAttribute('src');
        video.load();
      }
      return cleanupEngines;
    }

    if (
      effectiveFormat === 'barker' ||
      effectiveFormat === 'testcard' ||
      effectiveFormat === 'weather' ||
      effectiveFormat === 'prevue' ||
      effectiveFormat === 'epgjr' ||
      effectiveFormat === 'ondemand' ||
      effectiveFormat === 'greeting' ||
      effectiveFormat === 'testbars' ||
      effectiveFormat === 'ebutest' ||
      effectiveFormat === 'gridtest'
    ) {
      setEngine(
        effectiveFormat === 'weather'
          ? 'WEATHER'
          : effectiveFormat === 'prevue'
            ? 'PREVUE'
            : effectiveFormat === 'epgjr'
              ? 'EPGJR'
              : effectiveFormat === 'ondemand'
                ? 'ONDEMAND'
                : effectiveFormat === 'greeting'
                  ? 'GREETING'
                  : effectiveFormat === 'testbars'
                    ? 'TESTBARS'
                    : effectiveFormat === 'ebutest'
                      ? 'EBUTEST'
                      : effectiveFormat === 'gridtest'
                        ? 'GRIDTEST'
                        : 'BARKER'
      );
      const is43Internal =
        effectiveFormat === 'weather' ||
        effectiveFormat === 'prevue' ||
        effectiveFormat === 'epgjr' ||
        effectiveFormat === 'ondemand' ||
        effectiveFormat === 'greeting' ||
        effectiveFormat === 'testbars' ||
        effectiveFormat === 'ebutest' ||
        effectiveFormat === 'gridtest';
      const isTestSignal =
        effectiveFormat === 'testbars' ||
        effectiveFormat === 'ebutest' ||
        effectiveFormat === 'gridtest';
      setVideoTrackType(is43Internal ? '4:3 Graphics Feed' : '16:9 Graphics Feed');
      setVideoResolution(is43Internal ? '640x480' : '1280x720');
      setAudioTrackType(
        effectiveFormat === 'prevue'
          ? 'WebAudio Synth Stereo'
          : isTestSignal
            ? 'WebAudio 1 kHz Ref Tone'
            : 'Internal Feed Audio'
      );
      setIsBuffering(false);
      setIsPlaying(true);
      if (video) {
        video.pause();
        video.removeAttribute('src');
      }
      return cleanupEngines;
    }

    if (!video) return cleanupEngines;
    video.muted = isMuted;
    video.volume = volume;
    setIsBuffering(true);

    const url = effectiveUrl;
    const isBlobUrl = url.startsWith('blob:');
    const lowerPath = url.toLowerCase().split('?')[0];
    const isExplicitMpd =
      effectiveFormat === 'mpd' || url.toLowerCase().includes('.mpd');
    const isExplicitHls =
      effectiveFormat === 'hls' ||
      lowerPath.endsWith('.m3u8') ||
      lowerPath.endsWith('.m3u') ||
      url.toLowerCase().includes('.m3u8');
    const isExplicitAudio =
      effectiveFormat === 'audio' ||
      /\.(mp3|m4a|flac|wav|ogg|aac|opus)$/i.test(lowerPath);
    const isExplicitDirect =
      isBlobUrl ||
      isExplicitAudio ||
      effectiveFormat === 'mp4' ||
      lowerPath.endsWith('.mp4') ||
      lowerPath.endsWith('.mkv') ||
      lowerPath.endsWith('.avi') ||
      lowerPath.endsWith('.webm') ||
      lowerPath.endsWith('.mov') ||
      lowerPath.endsWith('.m4v') ||
      lowerPath.endsWith('.ogg');

    // Extensionless ('auto') IPTV URLs commonly serve HLS playlists without a file extension
    const targetEngine: 'HLS' | 'DASH' | 'DIRECT' =
      effectiveEngineOverride ||
      (isExplicitMpd
        ? 'DASH'
        : isExplicitHls
          ? 'HLS'
          : isExplicitDirect
            ? 'DIRECT'
            : 'HLS');

    const retryViaProxy = () => {
      if (cancelled) return;
      setPlaybackRoute({
        channelKey,
        useProxy: true,
        engineOverride: effectiveEngineOverride,
        attempt: effectiveAttempt + 1,
      });
    };

    const switchFallbackEngine = (nextEngine: 'HLS' | 'DASH' | 'DIRECT') => {
      if (cancelled) return;
      setPlaybackRoute({
        channelKey,
        useProxy: effectiveUseProxy,
        engineOverride: nextEngine,
        attempt: effectiveAttempt + 1,
      });
    };

    if (targetEngine === 'DASH') {
      setEngine('DASH');
      try {
        const player = dashjs.MediaPlayer().create();
        dashRef.current = player;

        let streamControllerWasReset = false;
        let streamControllerParent: { getStreams?: () => unknown[] } | undefined;

        player.extend(
          'StreamController',
          function (this: {
            parent?: {
              initialize?: (...args: unknown[]) => unknown;
              load?: (...args: unknown[]) => unknown;
              loadWithManifest?: (...args: unknown[]) => unknown;
              reset?: (...args: unknown[]) => unknown;
              getStreams?: () => unknown[];
            };
          }) {
            const parent = this.parent;
            streamControllerParent = parent;
            const origInit = parent?.initialize;
            const origLoad = parent?.load;
            const origLoadWithManifest = parent?.loadWithManifest;
            const origReset = parent?.reset;

            return {
              initialize: (...args: unknown[]) => {
                streamControllerWasReset = false;
                return origInit?.apply(parent, args);
              },
              load: (...args: unknown[]) => {
                streamControllerWasReset = false;
                return origLoad?.apply(parent, args);
              },
              loadWithManifest: (...args: unknown[]) => {
                streamControllerWasReset = false;
                return origLoadWithManifest?.apply(parent, args);
              },
              reset: (...args: unknown[]) => {
                streamControllerWasReset = true;
                return origReset?.apply(parent, args);
              },
            };
          },
          true
        );

        // Guard against dashjs v5 StreamController calling it()[0].getStreamInfo() when streams were cleared during teardown/reset
        player.extend(
          'DashAdapter',
          function (this: {
            parent?: { getIsDynamic?: (manifest?: unknown) => boolean };
          }) {
            const parent = this.parent;
            const originalGetIsDynamic = parent?.getIsDynamic;
            return {
              getIsDynamic: (manifest?: unknown) => {
                const streamCount = streamControllerParent?.getStreams?.().length ?? 0;
                if (cancelled || streamControllerWasReset || streamCount === 0) {
                  return true;
                }
                return originalGetIsDynamic?.call(parent, manifest) ?? false;
              },
            };
          },
          true
        );

        player.extend(
          'PlaybackController',
          function (this: {
            parent?: { getTimeToStreamEnd?: () => number };
          }) {
            const parent = this.parent;
            const originalGetTimeToStreamEnd = parent?.getTimeToStreamEnd;
            return {
              getTimeToStreamEnd: () => {
                if (cancelled || streamControllerWasReset) {
                  return Number.POSITIVE_INFINITY;
                }
                return (
                  originalGetTimeToStreamEnd?.call(parent) ?? Number.POSITIVE_INFINITY
                );
              },
            };
          },
          true
        );

        player.extend(
          'ContentSteeringController',
          function (this: {
            parent?: {
              shouldQueryBeforeStart?: () => boolean;
              loadSteeringData?: () => Promise<unknown>;
            };
          }) {
            const parent = this.parent;
            const originalShouldQuery = parent?.shouldQueryBeforeStart;
            const originalLoadSteering = parent?.loadSteeringData;
            return {
              shouldQueryBeforeStart: () => {
                if (cancelled || streamControllerWasReset) {
                  return true;
                }
                return originalShouldQuery?.call(parent) ?? false;
              },
              loadSteeringData: () => {
                if (cancelled || streamControllerWasReset || !originalLoadSteering) {
                  return new Promise(() => {});
                }
                return originalLoadSteering.call(parent);
              },
            };
          },
          true
        );

        // Guard against dashjs v5 StreamController reading .range on null DVR info during reset or live edge calculation
        player.extend(
          'DashMetrics',
          function (this: {
            parent?: { getCurrentDVRInfo?: (mediaType?: string) => unknown };
          }) {
            const parent = this.parent;
            const originalGetCurrentDVRInfo = parent?.getCurrentDVRInfo;
            return {
              getCurrentDVRInfo: (mediaType?: string) => {
                const info = originalGetCurrentDVRInfo?.call(parent, mediaType);
                return (
                  info || {
                    time: 0,
                    manifestInfo: null,
                    range: { start: 0, end: 0 },
                  }
                );
              },
            };
          },
          true
        );

        // Guard against StreamProcessor calling getContinuousBufferTimeForTargetTime after BufferController reset()
        player.extend(
          'BufferController',
          function (this: {
            parent?: {
              reset?: (errored?: boolean, keepBuffers?: boolean) => void;
              prepareForPlaybackSeek?: () => Promise<unknown>;
              clearBuffers?: (ranges: unknown) => Promise<unknown>;
            };
          }) {
            const parent = this.parent;
            const origReset = parent?.reset;
            const origPrepareSeek = parent?.prepareForPlaybackSeek;
            const origClearBuffers = parent?.clearBuffers;
            let wasReset = false;

            return {
              reset: (errored?: boolean, keepBuffers?: boolean) => {
                wasReset = true;
                return origReset?.call(parent, errored, keepBuffers);
              },
              prepareForPlaybackSeek: () => {
                if (cancelled || wasReset || !origPrepareSeek) {
                  return new Promise(() => {});
                }
                return Promise.resolve(origPrepareSeek.call(parent)).then((res) =>
                  cancelled || wasReset ? new Promise(() => {}) : res
                );
              },
              clearBuffers: (ranges: unknown) => {
                if (cancelled || wasReset || !origClearBuffers) {
                  return new Promise(() => {});
                }
                return Promise.resolve(origClearBuffers.call(parent, ranges)).then((res) =>
                  cancelled || wasReset ? new Promise(() => {}) : res
                );
              },
            };
          },
          true
        );

        player.updateSettings({
          debug: {
            logLevel: dashjs.Debug?.LOG_LEVEL_NONE ?? 0,
          },
          streaming: {
            buffer: { fastSwitchEnabled: true },
            timeShiftBuffer: { fallbackToSegmentTimeline: true },
          },
        });

        if (effectiveUseProxy) {
          player.addRequestInterceptor(async (request) => {
            if (request.url && isHttpUrl(request.url) && !isAlreadyProxied(request.url)) {
              return {
                ...request,
                url: toProxyUrl(request.url),
              };
            }
            return request;
          });

          player.addResponseInterceptor(async (response) => {
            const headerUrl =
              response.headers?.['x-proxied-url'] || response.headers?.['X-Proxied-URL'];
            const restoredUrl =
              headerUrl ||
              (response.request?.url ? fromProxyUrl(response.request.url) : undefined) ||
              (response.url ? fromProxyUrl(response.url) : undefined);
            if (restoredUrl && restoredUrl !== response.url) {
              return {
                ...response,
                url: restoredUrl,
              };
            }
            return response;
          });
        }

        const protData = buildDashProtectionData(
          channel.drmLicenseType,
          channel.drmLicenseKey
        );
        if (protData) {
          player.setProtectionData(protData);
        }

        player.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED, () => {
          if (cancelled) return;
          setIsBuffering(false);
          const reps = player.getRepresentationsByType('video') || [];
          if (reps.length > 0) {
            setQualities(
              reps.map((rep, idx) => ({
                index: idx,
                label: rep.height ? `${rep.height}p` : `${Math.round(rep.bitrateInKbit)}k`,
                detail: rep.codecs || `${Math.round(rep.bitrateInKbit)} kbps`,
              }))
            );
            const activeVideoRep = player.getCurrentRepresentationForType('video');
            if (activeVideoRep) {
              if (activeVideoRep.width && activeVideoRep.height) {
                setVideoResolution(`${activeVideoRep.width}x${activeVideoRep.height}`);
              }
              setVideoTrackType(
                `${activeVideoRep.height ? `${activeVideoRep.height}p` : `${Math.round(activeVideoRep.bitrateInKbit)}k`}${activeVideoRep.codecs ? ` · ${activeVideoRep.codecs}` : ''} · DASH`
              );
            } else {
              setVideoTrackType('DASH Adaptive Video');
            }
          } else {
            setVideoTrackType('DASH Video');
          }

          const dashAudioTracks = player.getTracksFor('audio') || [];
          if (dashAudioTracks.length > 0) {
            const currentAudio = player.getCurrentTrackFor('audio');
            setAudioTracks(
              dashAudioTracks.map((trk, idx) => ({
                index: idx,
                label:
                  trk.labels?.[0]?.text ||
                  (trk.lang ? trk.lang.toUpperCase() : `Audio ${idx + 1}`),
                detail: [trk.lang?.toUpperCase(), trk.codec].filter(Boolean).join(' · '),
              }))
            );
            const activeAudioIdx = currentAudio
              ? dashAudioTracks.findIndex((t) => t === currentAudio || t.id === currentAudio.id)
              : 0;
            const resolvedIdx = activeAudioIdx >= 0 ? activeAudioIdx : 0;
            setSelectedAudioTrack(resolvedIdx);
            const activeTrack = dashAudioTracks[resolvedIdx];
            if (activeTrack) {
              setAudioTrackType(
                [
                  activeTrack.labels?.[0]?.text || activeTrack.lang?.toUpperCase() || 'Audio',
                  activeTrack.codec,
                ]
                  .filter(Boolean)
                  .join(' · ')
              );
            }
          } else {
            setAudioTrackType('DASH Stereo Audio');
          }

          const dashTextTracks = player.getTracksFor('text') || [];
          setSubtitleTracks(
            dashTextTracks.map((trk, idx) => ({
              index: idx,
              label:
                trk.labels?.[0]?.text ||
                (trk.lang ? trk.lang.toUpperCase() : `Subtitles ${idx + 1}`),
              detail: trk.lang?.toUpperCase() || trk.codec || 'Text',
            }))
          );
          const currentTextIdx = player.getCurrentTextTrackIndex();
          setSelectedSubtitleTrack(
            typeof currentTextIdx === 'number' && currentTextIdx >= 0 ? currentTextIdx : -1
          );
        });

        player.on(dashjs.MediaPlayer.events.QUALITY_CHANGE_RENDERED, () => {
          if (cancelled) return;
          const activeRep = player.getCurrentRepresentationForType('video');
          if (activeRep) {
            if (activeRep.width && activeRep.height) {
              setVideoResolution(`${activeRep.width}x${activeRep.height}`);
            }
            setVideoTrackType(
              `${activeRep.height ? `${activeRep.height}p` : `${Math.round(activeRep.bitrateInKbit)}k`}${activeRep.codecs ? ` · ${activeRep.codecs}` : ''} · DASH`
            );
          }
        });

        player.on(dashjs.MediaPlayer.events.ERROR, (ev: unknown) => {
          if (cancelled) return;
          const trErr = createTranslator(effectsRef.current.language);
          const errObj = ev as { error?: { code?: number; message?: string } };
          const msg = errObj?.error?.message || trErr('player.errDashDecode');
          const code = errObj?.error?.code;
          const drmRelated =
            (typeof code === 'number' && code >= 100 && code <= 120) ||
            /drm|license|keysystem|keystatus|session/i.test(msg);

          if (!drmRelated && !effectiveUseProxy && isHttpUrl(url)) {
            retryViaProxy();
            return;
          }

          if (!drmRelated && channel.format === 'auto' && effectiveEngineOverride === 'DASH') {
            switchFallbackEngine('DIRECT');
            return;
          }

          setIsDrmError(drmRelated);
          setStreamError(
            drmRelated
              ? trErr('player.errDashDrm')
              : msg
          );
          setIsBuffering(false);
        });

        player.initialize(video, url, true);
      } catch {
        setStreamError(createTranslator(effectsRef.current.language)('player.errDashInit'));
        setIsBuffering(false);
      }
      return cleanupEngines;
    }

    if (targetEngine === 'HLS') {
      setEngine('HLS');
      if (Hls.isSupported()) {
        let mediaRecoveries = 0;
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
          ...(effectiveUseProxy ? { loader: createProxiedHlsLoader() } : {}),
        });
        hlsRef.current = hls;
        hls.loadSource(url);
        hls.attachMedia(video);

        const syncHlsVideoSummary = (levelIndex?: number) => {
          const idx =
            typeof levelIndex === 'number' && levelIndex >= 0
              ? levelIndex
              : hls.currentLevel >= 0
                ? hls.currentLevel
                : hls.loadLevel;
          const lvl = idx >= 0 ? hls.levels[idx] : hls.levels[0];
          if (lvl) {
            if (lvl.width && lvl.height) {
              setVideoResolution(`${lvl.width}x${lvl.height}`);
            }
            const res = lvl.height ? `${lvl.height}p` : `${Math.round(lvl.bitrate / 1000)}k`;
            const codec = lvl.videoCodec ? ` · ${lvl.videoCodec}` : '';
            const modeTag = hls.autoLevelEnabled ? ' · Auto' : '';
            setVideoTrackType(`${res}${codec}${modeTag}`);
          } else {
            setVideoTrackType('HLS Adaptive Video');
          }
        };

        const syncHlsAudioTracks = () => {
          const list = hls.audioTracks || [];
          setAudioTracks(
            list.map((trk, idx) => ({
              index: idx,
              label: trk.name || (trk.lang ? trk.lang.toUpperCase() : `Audio ${idx + 1}`),
              detail: [trk.lang?.toUpperCase(), trk.audioCodec].filter(Boolean).join(' · '),
            }))
          );
          const activeIdx = hls.audioTrack >= 0 ? hls.audioTrack : 0;
          setSelectedAudioTrack(activeIdx);
          const activeTrk = list[activeIdx];
          if (activeTrk) {
            setAudioTrackType(
              [
                activeTrk.name || activeTrk.lang?.toUpperCase() || 'Audio',
                activeTrk.audioCodec,
              ]
                .filter(Boolean)
                .join(' · ')
            );
          } else {
            const lvl = hls.levels[hls.currentLevel >= 0 ? hls.currentLevel : 0];
            setAudioTrackType(
              lvl?.audioCodec ? `Muxed · ${lvl.audioCodec}` : 'HLS Stereo AAC'
            );
          }
        };

        const syncHlsSubtitleTracks = () => {
          const list = hls.subtitleTracks || [];
          setSubtitleTracks(
            list.map((trk, idx) => ({
              index: idx,
              label: trk.name || (trk.lang ? trk.lang.toUpperCase() : `Subtitles ${idx + 1}`),
              detail: trk.lang?.toUpperCase() || trk.type,
            }))
          );
          setSelectedSubtitleTrack(hls.subtitleTrack >= 0 ? hls.subtitleTrack : -1);
        };

        hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
          if (cancelled) return;
          setIsBuffering(false);
          if (data.levels && data.levels.length > 0) {
            setQualities(
              data.levels.map((lvl, idx) => ({
                index: idx,
                label: lvl.height ? `${lvl.height}p` : `${Math.round(lvl.bitrate / 1000)}k`,
                detail: lvl.videoCodec || `${Math.round(lvl.bitrate / 1000)} kbps`,
              }))
            );
          }
          syncHlsVideoSummary();
          syncHlsAudioTracks();
          syncHlsSubtitleTracks();
          video.play().catch(() => {
            if (!cancelled) {
              setIsPlaying(false);
              if (!video.muted) {
                pendingUnmutedPlayRef.current = true;
              }
            }
          });
        });

        hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
          if (cancelled) return;
          syncHlsVideoSummary(data.level);
        });

        hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
          if (cancelled) return;
          syncHlsAudioTracks();
        });

        hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, () => {
          if (cancelled) return;
          syncHlsAudioTracks();
        });

        hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => {
          if (cancelled) return;
          syncHlsSubtitleTracks();
        });

        hls.on(Hls.Events.SUBTITLE_TRACK_SWITCH, () => {
          if (cancelled) return;
          syncHlsSubtitleTracks();
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (cancelled || !data.fatal) return;

          // If an extensionless ('auto') feed returned MPEG-DASH XML or direct video instead of M3U8
          if (
            data.details === Hls.ErrorDetails.MANIFEST_PARSING_ERROR &&
            channel.format === 'auto'
          ) {
            const payload =
              typeof (data as { response?: { data?: unknown } }).response?.data === 'string'
                ? ((data as { response?: { data?: string } }).response?.data ?? '')
                : '';
            if (payload.includes('<MPD')) {
              switchFallbackEngine('DASH');
            } else {
              switchFallbackEngine('DIRECT');
            }
            return;
          }

          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            if (!effectiveUseProxy && isHttpUrl(url)) {
              retryViaProxy();
              return;
            }
            if (channel.format === 'auto') {
              switchFallbackEngine('DIRECT');
              return;
            }
            setStreamError(createTranslator(effectsRef.current.language)('player.errHlsNetwork'));
            setIsBuffering(false);
            return;
          }

          if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveries < 2) {
            mediaRecoveries += 1;
            hls.recoverMediaError();
            return;
          }

          if (channel.format === 'auto') {
            switchFallbackEngine('DIRECT');
            return;
          }

          setStreamError(createTranslator(effectsRef.current.language)('player.errHlsDecode'));
          setIsBuffering(false);
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        setEngine('DIRECT');
        video.src = effectiveUseProxy ? toProxyUrl(url) : url;
        video.play().catch(() => {
          if (!cancelled) {
            setIsPlaying(false);
            if (!video.muted) {
              pendingUnmutedPlayRef.current = true;
            }
          }
        });
      } else {
        setStreamError(createTranslator(effectsRef.current.language)('player.errHlsUnsupported'));
        setIsBuffering(false);
      }
      return cleanupEngines;
    }

    // Direct MP4 / WebM / Audio / Blob stream
    setEngine(isAudioChannel ? 'AUDIO' : 'DIRECT');
    video.src = effectiveUseProxy ? toProxyUrl(url) : url;
    video.play().catch(() => {
      if (!cancelled) {
        setIsPlaying(false);
        if (!video.muted) {
          pendingUnmutedPlayRef.current = true;
        }
      }
    });

    return cleanupEngines;
  }, [
    channelKey,
    effectiveFormat,
    effectiveUrl,
    isAudioChannel,
    channel.drmLicenseType,
    channel.drmLicenseKey,
    effectiveUseProxy,
    effectiveEngineOverride,
    effectiveAttempt,
    streamRestartNonce,
    channels.length,
    isSuspended,
  ]);

  // If the browser blocks unmuted autoplay on initial load, start playback with sound on the first user interaction
  useEffect(() => {
    const resumePendingAudio = () => {
      if (
        !pendingUnmutedPlayRef.current ||
        isSuspendedRef.current ||
        !hasChannelsRef.current
      ) {
        return;
      }
      const video = videoRef.current;
      if (!video || !video.paused) {
        pendingUnmutedPlayRef.current = false;
        return;
      }
      video.muted = isMutedRef.current;
      video
        .play()
        .then(() => {
          pendingUnmutedPlayRef.current = false;
          setIsPlaying(true);
        })
        .catch(() => {});
    };

    window.addEventListener('pointerdown', resumePendingAudio, { passive: true });
    window.addEventListener('keydown', resumePendingAudio);
    return () => {
      window.removeEventListener('pointerdown', resumePendingAudio);
      window.removeEventListener('keydown', resumePendingAudio);
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = isMuted;
    video.volume = volume;
  }, [isMuted, volume]);

  const handleTogglePlay = () => {
    if (
      effectiveFormat === 'barker' ||
      effectiveFormat === 'testcard' ||
      effectiveFormat === 'weather' ||
      effectiveFormat === 'prevue' ||
      effectiveFormat === 'epgjr' ||
      effectiveFormat === 'ondemand' ||
      effectiveFormat === 'greeting' ||
      effectiveFormat === 'testbars' ||
      effectiveFormat === 'ebutest' ||
      effectiveFormat === 'gridtest'
    ) {
      setIsPlaying((prev) => !prev);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    } else {
      video.pause();
      setIsPlaying(false);
    }
  };

  const togglePlayWithBanner = () => {
    if (
      effectiveFormat === 'barker' ||
      effectiveFormat === 'testcard' ||
      effectiveFormat === 'weather' ||
      effectiveFormat === 'prevue' ||
      effectiveFormat === 'epgjr' ||
      effectiveFormat === 'ondemand' ||
      effectiveFormat === 'greeting' ||
      effectiveFormat === 'testbars' ||
      effectiveFormat === 'ebutest' ||
      effectiveFormat === 'gridtest'
    ) {
      setIsPlaying((prev) => {
        const next = !prev;
        triggerGestureBanner(next ? tr('player.bannerPlay') : tr('player.bannerPause'));
        return next;
      });
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video
        .play()
        .then(() => {
          setIsPlaying(true);
          triggerGestureBanner(tr('player.bannerPlay'));
        })
        .catch(() => setIsPlaying(false));
    } else {
      video.pause();
      setIsPlaying(false);
      triggerGestureBanner(tr('player.bannerPause'));
    }
  };

  const handleQualityChange = (idx: number) => {
    setSelectedQuality(idx);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = idx;
      if (idx === -1) {
        setVideoTrackType('Auto ABR · HLS');
      } else {
        const chosen = qualities.find((q) => q.index === idx);
        if (chosen) {
          setVideoTrackType(
            chosen.detail ? `${chosen.label} · ${chosen.detail}` : chosen.label
          );
        }
      }
    }
    if (dashRef.current) {
      if (idx === -1) {
        dashRef.current.updateSettings({
          streaming: { abr: { autoSwitchBitrate: { video: true } } },
        });
        setVideoTrackType('Auto ABR · DASH');
      } else {
        dashRef.current.updateSettings({
          streaming: { abr: { autoSwitchBitrate: { video: false } } },
        });
        dashRef.current.setRepresentationForTypeByIndex('video', idx, true);
        const chosen = qualities.find((q) => q.index === idx);
        if (chosen) {
          setVideoTrackType(
            chosen.detail ? `${chosen.label} · ${chosen.detail}` : chosen.label
          );
        }
      }
    }
    setOpenTrackMenu(null);
  };

  const handleSelectAudioTrack = (idx: number) => {
    setSelectedAudioTrack(idx);
    if (hlsRef.current && hlsRef.current.audioTracks.length > idx) {
      hlsRef.current.audioTrack = idx;
    }
    if (dashRef.current) {
      const tracks = dashRef.current.getTracksFor('audio') || [];
      if (tracks[idx]) {
        dashRef.current.setCurrentTrack(tracks[idx]);
      }
    }
    const video = videoRef.current as
      | (HTMLVideoElement & { audioTracks?: Html5AudioTrackListLike })
      | null;
    if (video?.audioTracks && video.audioTracks.length > 0) {
      for (let i = 0; i < video.audioTracks.length; i += 1) {
        video.audioTracks[i].enabled = i === idx;
      }
    }
    const chosen = audioTracks.find((t) => t.index === idx);
    if (chosen) {
      setAudioTrackType(
        chosen.detail ? `${chosen.label} · ${chosen.detail}` : chosen.label
      );
    }
    setOpenTrackMenu(null);
  };

  const handleSelectSubtitleTrack = (idx: number) => {
    setSelectedSubtitleTrack(idx);
    if (hlsRef.current) {
      hlsRef.current.subtitleTrack = idx;
      hlsRef.current.subtitleDisplay = idx >= 0;
    }
    if (dashRef.current) {
      dashRef.current.setTextTrack(idx);
    }
    const video = videoRef.current;
    if (video?.textTracks && video.textTracks.length > 0) {
      for (let i = 0; i < video.textTracks.length; i += 1) {
        video.textTracks[i].mode = i === idx ? 'showing' : 'disabled';
      }
    }
    setOpenTrackMenu(null);
  };

  const exitFullscreenIfActive = () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      if (doc.exitFullscreen) {
        doc.exitFullscreen().catch(() => {});
      } else {
        doc.webkitExitFullscreen?.();
      }
    }
  };

  const handleFullscreen = () => {
    const el = containerRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
    };
    const videoEl = videoRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;

    if (!el) return;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      exitFullscreenIfActive();
      return;
    }

    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {
        videoEl?.webkitEnterFullscreen?.();
      });
    } else if (el.webkitRequestFullscreen) {
      Promise.resolve(el.webkitRequestFullscreen()).catch(() => {
        videoEl?.webkitEnterFullscreen?.();
      });
    } else {
      videoEl?.webkitEnterFullscreen?.();
    }
  };

  const revealFullscreenOsd = () => {
    setShowTransientOsd(true);
    if (fullscreenOsdTimerRef.current) {
      window.clearTimeout(fullscreenOsdTimerRef.current);
    }
    fullscreenOsdTimerRef.current = window.setTimeout(() => {
      setShowTransientOsd(false);
    }, osdDurationMsRef.current);
  };

  const applySystemDeviceBrightness = (nextLevel: number) => {
    const clamped = Math.min(1, Math.max(0.1, Math.round(nextLevel * 100) / 100));
    setSystemBrightness(clamped);
    setShowBrightnessOsd(true);
    if (brightnessOsdTimerRef.current) {
      window.clearTimeout(brightnessOsdTimerRef.current);
    }
    brightnessOsdTimerRef.current = window.setTimeout(() => {
      setShowBrightnessOsd(false);
    }, 2200);

    // Invoke system/device brightness bridges if supported by host WebView or browser API (no CSS video filter)
    try {
      const scr = screen as unknown as { brightness?: number };
      if (typeof scr?.brightness === 'number') {
        scr.brightness = clamped;
      }
      const nav = navigator as unknown as {
        mozPower?: { screenBrightness?: number };
      };
      if (nav?.mozPower && typeof nav.mozPower.screenBrightness === 'number') {
        nav.mozPower.screenBrightness = clamped;
      }
      const win = window as unknown as {
        Android?: { setSystemBrightness?: (val: number) => void };
        webkit?: {
          messageHandlers?: {
            brightness?: { postMessage?: (val: number) => void };
          };
        };
      };
      win.Android?.setSystemBrightness?.(clamped);
      win.webkit?.messageHandlers?.brightness?.postMessage?.(clamped);
    } catch {
      // Standard browser sandbox blocks direct OS hardware brightness writes
    }
  };

  const triggerGestureBanner = (label: string) => {
    setGestureBanner(label);
    if (gestureBannerTimerRef.current) {
      window.clearTimeout(gestureBannerTimerRef.current);
    }
    gestureBannerTimerRef.current = window.setTimeout(() => {
      setGestureBanner(null);
    }, 1100);
  };

  const handleToggleAutoRotate = () => {
    const orientation = (typeof screen !== 'undefined'
      ? screen.orientation
      : undefined) as ScreenOrientationWithLock | undefined;

    const currentlyLandscape =
      orientation?.type?.startsWith('landscape') ||
      window.innerWidth > window.innerHeight;
    const targetOrientation: ScreenOrientationLockType = currentlyLandscape
      ? 'portrait'
      : 'landscape';

    const nextEnabled = targetOrientation === 'landscape';
    setAutoRotateEnabled(nextEnabled);
    setIsLandscape(nextEnabled);
    try {
      localStorage.setItem(AUTO_ROTATE_STORAGE_KEY, String(nextEnabled));
    } catch {
      // Ignore storage quota errors
    }

    try {
      orientation?.unlock?.();
      orientation?.lock?.(targetOrientation)?.catch(() => {});
    } catch {
      // Ignore unsupported orientation lock APIs on desktop/iOS Safari
    }

    triggerGestureBanner(
      targetOrientation === 'landscape'
        ? tr('player.bannerLandscape')
        : tr('player.bannerPortrait')
    );

    if (isFullscreen) {
      revealFullscreenOsd();
    }
  };

  const handleScreenTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (Date.now() < suppressNextClickUntilRef.current) {
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, a, select, textarea')) {
      return;
    }
    if (openTrackMenu) {
      setOpenTrackMenu(null);
      return;
    }
    togglePlayWithBanner();
    if (isFullscreen || !isMobileOrTablet) {
      revealFullscreenOsd();
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const st = touchStateRef.current;
    if (e.touches.length !== 1) {
      if (st.longPressTimer) {
        window.clearTimeout(st.longPressTimer);
        st.longPressTimer = null;
      }
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      st.active = false;
      return;
    }

    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, a, select, textarea')) {
      return;
    }

    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const touch = e.touches[0];

    if (st.longPressTimer) {
      window.clearTimeout(st.longPressTimer);
    }

    st.active = true;
    st.identifier = touch.identifier;
    st.startX = touch.clientX;
    st.startY = touch.clientY;
    st.rectLeft = rect.left;
    st.rectWidth = Math.max(1, rect.width);
    st.rectHeight = Math.max(1, rect.height);
    st.mode = 'pending';
    st.startVolume = isMuted ? 0 : volume;
    st.startBrightness = systemBrightness;
    st.lastDx = 0;

    st.longPressTimer = window.setTimeout(() => {
      if (!touchStateRef.current.active || touchStateRef.current.mode !== 'pending') {
        return;
      }
      touchStateRef.current.mode = 'longpress';
      suppressNextClickUntilRef.current = Date.now() + 450;
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = { time: 0, x: 0, y: 0 };
      setOpenTrackMenu(null);
      setShowInfoOverlay(false);
      setGuideOverlayChannelId(channel.id);
    }, 520);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const st = touchStateRef.current;
    if (!st.active) return;

    const touch = Array.from(e.touches).find((t) => t.identifier === st.identifier);
    if (!touch) return;

    const dx = touch.clientX - st.startX;
    const dy = touch.clientY - st.startY;
    st.lastDx = dx;

    if (st.mode === 'longpress' || st.mode === 'ignore') return;

    if (Math.abs(dx) > 12 || Math.abs(dy) > 12) {
      if (st.longPressTimer) {
        window.clearTimeout(st.longPressTimer);
        st.longPressTimer = null;
      }
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }

      if (st.mode === 'pending') {
        if (Math.abs(dy) > Math.abs(dx) * 1.15) {
          const relX = st.startX - st.rectLeft;
          st.mode = relX >= st.rectWidth * 0.5 ? 'volume' : 'brightness';
        } else if (Math.abs(dx) > Math.abs(dy) * 1.15) {
          st.mode = 'swipe';
        }
      }
    }

    if (st.mode === 'volume') {
      const span = Math.max(120, st.rectHeight * 0.72);
      const delta = -dy / span;
      const nextVolume = Math.min(
        1,
        Math.max(0, Math.round((st.startVolume + delta) * 100) / 100)
      );
      onSetVolume?.(nextVolume);
    } else if (st.mode === 'brightness') {
      const span = Math.max(120, st.rectHeight * 0.72);
      const delta = -dy / span;
      const nextBrightness = Math.min(
        1,
        Math.max(0.1, Math.round((st.startBrightness + delta) * 100) / 100)
      );
      applySystemDeviceBrightness(nextBrightness);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const st = touchStateRef.current;
    if (!st.active) return;

    if (st.longPressTimer) {
      window.clearTimeout(st.longPressTimer);
      st.longPressTimer = null;
    }
    st.active = false;

    const changed = Array.from(e.changedTouches).find(
      (t) => t.identifier === st.identifier
    );
    const endX = changed ? changed.clientX : st.startX + st.lastDx;
    const endY = changed ? changed.clientY : st.startY;
    const dx = endX - st.startX;
    const dy = endY - st.startY;

    if (
      st.mode === 'longpress' ||
      st.mode === 'volume' ||
      st.mode === 'brightness' ||
      st.mode === 'ignore'
    ) {
      suppressNextClickUntilRef.current = Date.now() + 450;
      return;
    }

    if (st.mode === 'swipe' || (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2)) {
      suppressNextClickUntilRef.current = Date.now() + 450;
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = { time: 0, x: 0, y: 0 };
      if (dx < -42) {
        onChannelStep(1);
        triggerGestureBanner(tr('player.bannerNext'));
      } else if (dx > 42) {
        onChannelStep(-1);
        triggerGestureBanner(tr('player.bannerPrev'));
      }
      return;
    }

    // Clean short tap -> Double Tap toggles Fullscreen, Single Tap toggles Play/Pause
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, a, select, textarea')) {
      return;
    }
    suppressNextClickUntilRef.current = Date.now() + 450;
    if (openTrackMenu) {
      setOpenTrackMenu(null);
      return;
    }
    const now = Date.now();
    const prev = lastTapRef.current;
    const dist = Math.hypot(endX - prev.x, endY - prev.y);
    if (now - prev.time < 280 && dist < 44) {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = { time: 0, x: 0, y: 0 };
      handleFullscreen();
    } else {
      lastTapRef.current = { time: now, x: endX, y: endY };
      if (isFullscreen) {
        revealFullscreenOsd();
      }
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
      }
      singleTapTimerRef.current = window.setTimeout(() => {
        singleTapTimerRef.current = null;
        togglePlayWithBanner();
      }, 270);
    }
  };

  const handleTouchCancel = () => {
    const st = touchStateRef.current;
    if (st.longPressTimer) {
      window.clearTimeout(st.longPressTimer);
      st.longPressTimer = null;
    }
    if (singleTapTimerRef.current) {
      window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
    st.active = false;
  };

  const targetAspectRatio: AspectRatioMode = isFullscreen
    ? effects.fullscreenAspectRatio || effects.aspectRatio
    : effects.windowAspectRatio || effects.aspectRatio;
  const aspectMode: AspectRatioMode =
    isMobileOrTablet &&
    isLandscape &&
    (targetAspectRatio === 'bezel' || targetAspectRatio === 'bezel_speakers')
      ? '16:9'
      : targetAspectRatio;
  const aspectMeta =
    ASPECT_RATIO_MODES.find((m) => m.id === aspectMode) ?? ASPECT_RATIO_MODES[0];

  togglePlayWithBannerRef.current = togglePlayWithBanner;
  triggerAspectBannerRef.current = () => {
    triggerGestureBanner(
      translateAspectOption(aspectMeta.id, 'shortLabel', lang)
    );
    revealFullscreenOsd();
  };

  const hasBezel = aspectMode === 'bezel' || aspectMode === 'bezel_speakers';
  const hasSpeakers = aspectMode === 'bezel_speakers';

  const isOriginalSize = aspectMode === 'original';
  const mediaSizeClass = isOriginalSize
    ? 'w-auto h-auto max-w-full max-h-full'
    : 'w-full h-full';

  const mediaFitClass =
    aspectMode === 'fill'
      ? 'object-cover'
      : aspectMode === 'zoom'
        ? 'object-cover scale-[1.28]'
        : aspectMode === '4:3' ||
            aspectMode === '16:9' ||
            aspectMode === '21:9' ||
            hasBezel
          ? 'object-fill'
          : 'object-contain';

  const activeNaturalDims =
    naturalVideoDims &&
    naturalVideoDims.channelKey === channelKey &&
    naturalVideoDims.width > 0 &&
    naturalVideoDims.height > 0
      ? naturalVideoDims
      : null;

  const fitAspectRatio = (() => {
    if (
      effectiveFormat === 'weather' ||
      effectiveFormat === 'prevue' ||
      effectiveFormat === 'epgjr' ||
      effectiveFormat === 'ondemand' ||
      effectiveFormat === 'greeting' ||
      effectiveFormat === 'testbars' ||
      effectiveFormat === 'ebutest' ||
      effectiveFormat === 'gridtest'
    ) {
      return 4 / 3;
    }
    if (effectiveFormat === 'barker' || effectiveFormat === 'testcard') {
      return 16 / 9;
    }
    if (activeNaturalDims) {
      return activeNaturalDims.width / activeNaturalDims.height;
    }
    const hintText = `${channel.name} ${effectiveUrl}`;
    if (/tears\s+of\s+steel|21\s*[:x]\s*9|ultrawide/i.test(hintText)) {
      return 21 / 9;
    }
    if (/4\s*[:x]\s*3/i.test(hintText)) {
      return 4 / 3;
    }
    return 16 / 9;
  })();

  const isFlatBezel = effects.screenBezelType === 'flat';
  const showScreenBezel = Boolean(effects.fxScreenBezel) || hasBezel;

  const tubeContainerStyle: React.CSSProperties | undefined =
    !hasBezel && aspectMode === 'fit'
      ? {
          aspectRatio: String(fitAspectRatio),
          width: `min(100cqw, calc(100cqh * ${fitAspectRatio}))`,
        }
      : undefined;

  const bezelRoundingClass = showScreenBezel
    ? isFlatBezel
      ? 'rounded-[4px]'
      : 'rounded-[18px] sm:rounded-[26px]'
    : '';

  const tubeContainerClass = hasBezel
    ? `relative aspect-[4/3] w-[min(100cqw,calc(100cqh*4/3))] max-w-full max-h-full mx-auto bg-black overflow-hidden ${
        isFlatBezel ? 'rounded-[4px]' : 'rounded-[18px] sm:rounded-[24px]'
      } ring-2 ring-[#0A0C10] shadow-[inset_0_0_18px_rgba(0,0,0,0.95)]`
    : aspectMode === 'fill' || aspectMode === 'zoom' || aspectMode === 'original'
      ? `relative w-full h-full bg-black overflow-hidden ${bezelRoundingClass}`
      : aspectMode === 'fit'
        ? `relative max-w-full max-h-full mx-auto bg-black overflow-hidden ${bezelRoundingClass}`
        : aspectMode === '4:3'
          ? `relative aspect-[4/3] w-[min(100cqw,calc(100cqh*4/3))] max-w-full max-h-full mx-auto bg-black overflow-hidden ${bezelRoundingClass}`
          : aspectMode === '21:9'
            ? `relative aspect-[21/9] w-[min(100cqw,calc(100cqh*21/9))] max-w-full max-h-full mx-auto bg-black overflow-hidden ${bezelRoundingClass}`
            : `relative aspect-video w-[min(100cqw,calc(100cqh*16/9))] max-w-full max-h-full mx-auto bg-black overflow-hidden ${bezelRoundingClass}`;

  const shadowMaskClass =
    effects.shadowMaskType === 'slot_mask'
      ? 'crt-mask-slot'
      : effects.shadowMaskType === 'dot_mask'
        ? 'crt-mask-dot'
        : 'crt-mask-aperture';

  const hasChannels = channels.length > 0;
  const isFeedActive = hasChannels && !isSuspended;

  const shouldShowOsd =
    isFeedActive &&
    (!isMobileOrTablet || isFullscreen) &&
    effects.osdOverlay &&
    (showTransientOsd ||
      effects.osdPinned ||
      Boolean(channelNumberInput) ||
      fullscreenMoreMenuOpen);

  const channelListCategories = React.useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const ch of channels) {
      const g = (ch.group || '').trim();
      if (g && !seen.has(g)) {
        seen.add(g);
        list.push(g);
      }
    }
    return ['__all__', ...list];
  }, [channels]);

  const safeCategoryIndex =
    channelListCategories.length > 0
      ? Math.max(0, Math.min(channelListCategoryIndex, channelListCategories.length - 1))
      : 0;
  const activeChannelListCategory = channelListCategories[safeCategoryIndex] ?? '__all__';
  const filteredChannelList = React.useMemo(
    () =>
      activeChannelListCategory === '__all__'
        ? channels
        : channels.filter((ch) => (ch.group || '').trim() === activeChannelListCategory),
    [channels, activeChannelListCategory]
  );

  const fullscreenScalingOptions = React.useMemo(
    () =>
      ASPECT_RATIO_MODES.filter((m) =>
        ['fit', 'fill', 'zoom', 'original', '4:3', '16:9', '21:9', 'bezel', 'bezel_speakers'].includes(
          m.id
        )
      ),
    []
  );

  const upcomingPrograms = React.useMemo(
    () =>
      getProgramsForChannel(channel, epgPrograms, xmltvChannelNames).filter(
        (p) => p.stop > nowMs
      ),
    [channel, epgPrograms, xmltvChannelNames, nowMs]
  );

  const isAcquiringTransponder =
    isFeedActive && (tuningStatic || (isBuffering && !streamError));
  const showSnowCanvas =
    Boolean(streamError) ||
    (isAcquiringTransponder &&
      (effects.transponderMode === 'static' ||
        effects.transponderMode === 'static_standby' ||
        effects.transponderMode === 'signal_search'));

  const progressPct = currentProgram
    ? Math.min(
        100,
        Math.max(
          0,
          ((nowMs - currentProgram.start) / (currentProgram.stop - currentProgram.start)) * 100
        )
      )
    : 0;

  const resolvedVideoQuality = (() => {
    if (videoResolution) return videoResolution;
    const vid = videoRef.current;
    if (vid && vid.videoWidth > 0 && vid.videoHeight > 0) {
      return `${vid.videoWidth}x${vid.videoHeight}`;
    }
    if (isAudioChannel) return tr('player.audioOnly');
    const match4k = /\b(2160p|4K|UHD)\b/i.test(videoTrackType);
    if (match4k) return '3840x2160';
    const matchH = /\b(\d{3,4})p\b/i.exec(videoTrackType);
    if (matchH) {
      const h = Number(matchH[1]);
      const w = Math.round((h * 16) / 9);
      return `${w}x${h}`;
    }
    return tr('player.detecting');
  })();

  const displayVideoTrackType =
    videoTrackType === 'Auto'
      ? tr('player.autoMode')
      : videoTrackType === 'Audio Only'
        ? tr('player.audioOnly')
        : videoTrackType === '4:3 Graphics Feed'
          ? tr('player.graphics43')
          : videoTrackType === '16:9 Graphics Feed'
            ? tr('player.graphics169')
            : videoTrackType;

  const displayAudioTrackType =
    audioTrackType === 'Stereo Audio'
      ? tr('player.stereoAudio')
      : audioTrackType === 'Direct Audio Stream'
        ? tr('player.directAudioStream')
        : audioTrackType === 'Internal Feed Audio'
          ? tr('player.internalFeedAudio')
          : audioTrackType;

  const guideChannelIndex = guideOverlayChannelId
    ? channels.findIndex((c) => c.id === guideOverlayChannelId)
    : -1;
  const guideChannel =
    guideOverlayChannelId !== null
      ? guideChannelIndex >= 0
        ? channels[guideChannelIndex]
        : channel
      : null;
  const guideChannelPrograms = guideChannel
    ? getProgramsForChannel(guideChannel, epgPrograms, xmltvChannelNames)
    : [];

  return (
    <div
      className={`stb-bevel border-2 overflow-hidden ${
        skin.roundedCards ? 'rounded-2xl' : ''
      } ${skin.glassEffect ? 'skin-glass' : ''}`}
      style={{
        backgroundColor: skin.panelBg,
        borderColor: skin.border,
      }}
    >
      {/* Widescreen TV Stage Container (hosts 16:9, 4:3 Crop/Zoom/Letterbox, or CRT Bezel Cabinet) */}
      <div
        ref={containerRef}
        onClick={handleScreenTap}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        className="crt-stage-capped relative aspect-video w-full bg-[#05070B] overflow-hidden select-none touch-none cursor-pointer flex items-center justify-center"
      >
        {/* Optional Classic CRT TV Cabinet (+ Side Speakers) Frame (16:9 cabinet, 4:3 stretch inner screen) */}
        <div
          className={
            hasBezel
              ? 'w-full h-full [container-type:size] flex items-center justify-center p-1 sm:p-2'
              : 'w-full h-full [container-type:size] flex items-center justify-center'
          }
        >
          <div
            className={
              hasBezel
                ? 'aspect-video w-[min(100cqw,calc(100cqh*16/9))] max-w-full max-h-full flex items-stretch justify-center'
                : 'w-full h-full flex items-center justify-center'
            }
          >
          {hasSpeakers && (
            <aside
              aria-hidden="true"
              className="w-7 sm:w-12 md:w-14 shrink-0 rounded-l-lg border border-r-0 border-[#4B5260] flex flex-col justify-between p-1 sm:p-1.5 shadow-[inset_2px_2px_6px_rgba(255,255,255,0.08),inset_-2px_0_6px_rgba(0,0,0,0.8)]"
              style={{
                background:
                  'linear-gradient(180deg, #323741 0%, #20242C 55%, #16181E 100%)',
              }}
            >
              <div className="text-center font-data text-[8px] sm:text-[9px] tracking-widest text-slate-400">
                L · CH
              </div>
              <div
                className="flex-1 my-1.5 rounded border border-black/70 relative overflow-hidden flex flex-col justify-evenly px-1"
                style={{
                  background:
                    'repeating-linear-gradient(to bottom, #0D0F14 0px, #0D0F14 3px, #252A34 4px, #252A34 5px)',
                }}
              >
                <div className="w-4 h-4 sm:w-7 sm:h-7 mx-auto rounded-full bg-black/55 border border-white/10" />
                <div className="w-5 h-5 sm:w-8 sm:h-8 mx-auto rounded-full bg-black/65 border border-white/10" />
              </div>
              <div className="h-1 w-4 sm:w-6 mx-auto rounded-full bg-slate-600/60" />
            </aside>
          )}

          <div
            className={
              hasBezel
                ? `flex-1 min-w-0 h-full flex flex-col justify-between p-1.5 sm:p-3 border border-[#4B5260] shadow-[0_10px_30px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.16)] ${
                    hasSpeakers ? 'rounded-none' : 'rounded-lg'
                  }`
                : 'w-full h-full flex items-center justify-center'
            }
            style={
              hasBezel
                ? {
                    background:
                      'linear-gradient(180deg, #3A404B 0%, #272B34 52%, #191C23 100%)',
                  }
                : undefined
            }
          >
            <div
              className={
                hasBezel
                  ? 'flex-1 min-h-0 w-full [container-type:size] flex items-center justify-center'
                  : 'w-full h-full flex items-center justify-center'
              }
            >
            {/* Video Tube Stage */}
            <div className={tubeContainerClass} style={tubeContainerStyle}>
              {/* Picture Layer */}
              <div
                className="absolute inset-0 w-full h-full flex items-center justify-center"
                style={
                  isFeedActive && effects.fxBlur
                    ? { filter: 'blur(1.1px)' }
                    : undefined
                }
              >
        {!hasChannels && (
          <div className="absolute inset-0 bg-[#05070B] flex flex-col items-center justify-center p-4 text-center z-10">
            <ReceiverEmblem skin={skin} className="w-10 h-9 opacity-75 mb-2" />
            <p
              className="font-osd text-xl sm:text-3xl tracking-wider osd-shadow"
              style={{ color: skin.accent }}
            >
              {tr('player.noChannelsStandby')}
            </p>
          </div>
        )}

        {hasChannels && isSuspended && (
          <div className="absolute inset-0 bg-[#05070B] flex flex-col items-center justify-center p-4 text-center z-10">
            <ReceiverEmblem skin={skin} className="w-10 h-9 opacity-60 mb-2" />
            <p
              className="font-osd text-lg sm:text-2xl tracking-wider osd-shadow uppercase"
              style={{ color: skin.textMuted }}
            >
              {tr('player.stoppedStandby')}
            </p>
          </div>
        )}

        {/* Internal Channel 100: Satellite Barker Preview */}
        {isFeedActive && channel.format === 'barker' && (
          <div className="absolute inset-0 flex flex-col justify-between">
            {!barkerLoadFailed ? (
              <div className="absolute inset-0 flex items-center justify-center bg-black">
                <img
                  src={BARKER_BG_IMAGE}
                  alt="RetroSat Satellite Barker Channel"
                  referrerPolicy="no-referrer"
                  onError={() => setBarkerLoadFailed(true)}
                  className={`${mediaSizeClass} opacity-90 ${mediaFitClass}`}
                />
              </div>
            ) : (
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'radial-gradient(circle at 70% 35%, #1d4ed8 0%, #091534 55%, #030712 100%)',
                }}
              />
            )}
            <div className="relative z-10 p-4 sm:p-6 bg-gradient-to-b from-black/75 via-black/35 to-transparent flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <ReceiverEmblem skin={skin} className="w-9 h-8 shrink-0 mt-0.5" />
                <div>
                  <p
                    className="font-pixel text-xs sm:text-sm tracking-wider"
                    style={{ color: skin.accent }}
                  >
                    {tr('player.barkerPreview', { brand: skin.brandTag })}
                  </p>
                  <h2 className="font-osd text-2xl sm:text-4xl text-white osd-shadow mt-1 leading-none">
                    {tr('player.barkerHeadline')}
                  </h2>
                </div>
              </div>
              <div className="text-right font-data text-xs text-slate-200 osd-shadow hidden sm:block">
                <div>{tr('player.barkerStreamingTech')}</div>
                <div>{tr('player.barkerXmltvActive')}</div>
              </div>
            </div>
            <div className="relative z-10 p-4 sm:p-5 bg-gradient-to-t from-black/90 via-black/60 to-transparent">
              <p className="font-osd text-xl sm:text-2xl text-amber-200 osd-shadow">
                {isPlaying
                  ? tr('player.barkerRunningHint')
                  : tr('player.barkerPausedHint')}
              </p>
            </div>
          </div>
        )}

        {/* Internal Channel 999: SMPTE Broadcast Calibration */}
        {isFeedActive && channel.format === 'testcard' && (
          <div className="absolute inset-0 bg-black flex items-center justify-center">
            {!testCardLoadFailed ? (
              <img
                src={TEST_CARD_IMAGE}
                alt={tr('player.testCardAlt')}
                referrerPolicy="no-referrer"
                onError={() => setTestCardLoadFailed(true)}
                className={`${mediaSizeClass} ${mediaFitClass}`}
              />
            ) : (
              <div className="w-full h-full grid grid-cols-7">
                <div className="bg-slate-200" />
                <div className="bg-amber-300" />
                <div className="bg-cyan-400" />
                <div className="bg-emerald-400" />
                <div className="bg-fuchsia-500" />
                <div className="bg-rose-600" />
                <div className="bg-blue-700" />
              </div>
            )}
          </div>
        )}

        {/* Internal Channel 36: Weather3 (WeatherSTAR Live) */}
        {isFeedActive && channel.format === 'weather' && (
          <WeatherChannelScreen
            skin={skin}
            nowMs={nowMs}
            weatherConfig={effects.weather3}
            language={lang}
            onUpdateWeatherConfig={onUpdateWeatherConfig}
          />
        )}

        {/* Internal Channel 16: EPG Jr. Guide Channel */}
        {isFeedActive && channel.format === 'epgjr' && (
          <EpgJrChannelScreen
            channels={guideChannels ?? channels}
            programs={epgPrograms}
            xmltvChannelNames={xmltvChannelNames}
            playlistName={guidePlaylistName ?? playlistName}
            scrollSpeed={effects.guideScrollSpeed}
            prevueStyle={effects.epgJrPrevueStyle}
            skin={skin}
            nowMs={nowMs}
            onSelectChannel={onSelectChannel}
          />
        )}

        {/* Internal Channel 12: Prevue Guide Channel */}
        {isFeedActive && channel.format === 'prevue' && (
          <PrevueChannelScreen
            channels={guideChannels ?? channels}
            programs={epgPrograms}
            xmltvChannelNames={xmltvChannelNames}
            scrollSpeed={effects.guideScrollSpeed}
            skin={skin}
            nowMs={nowMs}
            isMuted={isMuted}
            volume={volume}
            language={lang}
            onSelectChannel={onSelectChannel}
          />
        )}

        {/* Internal Channel 02: ON DEMAND Interactive Portal Slate */}
        {isFeedActive && channel.format === 'ondemand' && (
          <OnDemandPortalScreen onOpenMenu={onOpenMenu} />
        )}

        {/* Internal Channel 03: IPTV Greeting Teletext Welcome Slate */}
        {isFeedActive && channel.format === 'greeting' && (
          <IptvGreetingScreen />
        )}

        {/* Internal Channel 73: SMPTE Color Bars Test Signal */}
        {isFeedActive && channel.format === 'testbars' && (
          <SmpteColorBarsScreen isMuted={isMuted} volume={volume} />
        )}

        {/* Internal Channel 74: EBU Color Bars Test Signal */}
        {isFeedActive && channel.format === 'ebutest' && (
          <EbuColorBarsScreen isMuted={isMuted} volume={volume} />
        )}

        {/* Internal Channel 75: Geometry Test Signal */}
        {isFeedActive && channel.format === 'gridtest' && (
          <GeometryTestScreen isMuted={isMuted} volume={volume} />
        )}

        {/* Live Video & On-Demand Video Element */}
        <video
          id="retrosat-main-video"
          ref={videoRef}
          playsInline
          autoPlay
          muted={isMuted}
          onLoadedMetadata={(e) => {
            const vid = e.currentTarget as HTMLVideoElement & {
              audioTracks?: Html5AudioTrackListLike;
            };
            const dur = vid.duration;
            if (Number.isFinite(dur) && dur > 0) setVodDuration(dur);

            if (vid.videoWidth > 0 && vid.videoHeight > 0) {
              setVideoResolution(`${vid.videoWidth}x${vid.videoHeight}`);
              setNaturalVideoDims({
                channelKey,
                width: vid.videoWidth,
                height: vid.videoHeight,
              });
            }

            if (activeEngineRef.current === 'DIRECT' || activeEngineRef.current === 'AUDIO') {
              if (vid.videoWidth > 0 && vid.videoHeight > 0) {
                setVideoTrackType(`${vid.videoWidth}x${vid.videoHeight} · Direct`);
              } else if (isAudioChannel) {
                setVideoTrackType('Audio Only');
              }

              if (vid.audioTracks && vid.audioTracks.length > 0) {
                const tracks: TrackOption[] = [];
                let enabledIdx = 0;
                for (let i = 0; i < vid.audioTracks.length; i += 1) {
                  const t = vid.audioTracks[i];
                  if (t.enabled) enabledIdx = i;
                  tracks.push({
                    index: i,
                    label: t.label || (t.language ? t.language.toUpperCase() : `Audio ${i + 1}`),
                    detail: t.language?.toUpperCase(),
                  });
                }
                setAudioTracks(tracks);
                setSelectedAudioTrack(enabledIdx);
                const activeT = tracks[enabledIdx];
                if (activeT) {
                  setAudioTrackType(
                    activeT.detail ? `${activeT.label} · ${activeT.detail}` : activeT.label
                  );
                }
              } else {
                setAudioTrackType(isAudioChannel ? 'Direct Audio Stream' : 'Stereo Audio');
              }

              if (vid.textTracks && vid.textTracks.length > 0) {
                const subs: TrackOption[] = [];
                let showingIdx = -1;
                for (let i = 0; i < vid.textTracks.length; i += 1) {
                  const t = vid.textTracks[i];
                  if (t.mode === 'showing') showingIdx = i;
                  subs.push({
                    index: i,
                    label: t.label || (t.language ? t.language.toUpperCase() : `Subtitles ${i + 1}`),
                    detail: t.language?.toUpperCase() || t.kind,
                  });
                }
                setSubtitleTracks(subs);
                setSelectedSubtitleTrack(showingIdx);
              }
            }
          }}
          onResize={(e) => {
            const vid = e.currentTarget;
            if (vid.videoWidth > 0 && vid.videoHeight > 0) {
              setVideoResolution(`${vid.videoWidth}x${vid.videoHeight}`);
              setNaturalVideoDims({
                channelKey,
                width: vid.videoWidth,
                height: vid.videoHeight,
              });
            }
          }}
          onTimeUpdate={(e) => {
            if (channel.isOnDemand) {
              setVodTime(e.currentTarget.currentTime);
              const dur = e.currentTarget.duration;
              if (Number.isFinite(dur) && dur > 0) setVodDuration(dur);
            }
          }}
          onEnded={() => {
            if (queueItems && queueItems.length > 1) {
              setQueueState({
                channelId: channel.id,
                index: (activeQueueIndex + 1) % queueItems.length,
              });
            } else if (videoRef.current) {
              videoRef.current.currentTime = 0;
              videoRef.current.play().catch(() => {});
            }
          }}
          onWaiting={() => setIsBuffering(true)}
          onPlaying={() => {
            setIsBuffering(false);
            setIsPlaying(true);
          }}
          onPause={() => setIsPlaying(false)}
          onError={(e) => {
            if (
              effectiveFormat === 'barker' ||
              effectiveFormat === 'testcard' ||
              effectiveFormat === 'weather' ||
              effectiveFormat === 'prevue' ||
              effectiveFormat === 'epgjr' ||
              effectiveFormat === 'ondemand' ||
              effectiveFormat === 'greeting' ||
              effectiveFormat === 'testbars' ||
              effectiveFormat === 'ebutest' ||
              effectiveFormat === 'gridtest' ||
              activeEngineRef.current !== 'DIRECT'
            ) {
              return;
            }
            const videoEl = e.currentTarget;
            if (!videoEl.getAttribute('src')) return;

            if (!effectiveUseProxy && isHttpUrl(effectiveUrl)) {
              setPlaybackRoute({
                channelKey,
                useProxy: true,
                engineOverride: effectiveEngineOverride,
                attempt: effectiveAttempt + 1,
              });
              return;
            }

            const trErr = createTranslator(effectsRef.current.language);
            const errCode = videoEl.error?.code;
            const detail =
              errCode === MediaError.MEDIA_ERR_NETWORK
                ? trErr('player.errDirectNetwork')
                : errCode === MediaError.MEDIA_ERR_DECODE
                  ? trErr('player.errDirectDecode')
                  : errCode === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED
                    ? trErr('player.errDirectUnsupported')
                    : trErr('player.errDirectUnknown');

            setStreamError(detail);
            setIsBuffering(false);
          }}
          className={`${mediaSizeClass} transition-transform duration-200 ${mediaFitClass} ${
            effectiveFormat === 'barker' ||
            effectiveFormat === 'testcard' ||
            effectiveFormat === 'weather' ||
            effectiveFormat === 'prevue' ||
            effectiveFormat === 'epgjr' ||
            effectiveFormat === 'ondemand' ||
            effectiveFormat === 'greeting' ||
            effectiveFormat === 'testbars' ||
            effectiveFormat === 'ebutest' ||
            effectiveFormat === 'gridtest'
              ? 'hidden'
              : 'block'
          }`}
        />
              </div>

        {/* Tuning Static Snow or Error Snow */}
        <TvStaticCanvas active={showSnowCanvas} />

        {/* Stream Error Banner */}
        {streamError && !tuningStatic && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-0 z-20 flex flex-col items-center justify-center p-4 bg-black/70 text-center"
          >
            <div
              className="border-2 px-5 py-4 max-w-md w-full stb-bevel"
              style={{
                backgroundColor: skin.panelBg,
                borderColor: skin.accent,
              }}
            >
              <p className="font-pixel text-sm" style={{ color: skin.accent }}>
                {isDrmError ? tr('player.drmTitle') : tr('player.signalErrTitle')}
              </p>
              <p className="font-osd text-xl mt-1" style={{ color: skin.textPrimary }}>
                {streamError}
              </p>

              {isDrmError && onUpdateChannelDrm ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (drmKeyDraft.trim()) {
                      onUpdateChannelDrm(channel.id, drmKeyDraft.trim());
                    }
                  }}
                  className="mt-3 space-y-2 text-left"
                >
                  <input
                    type="text"
                    required
                    value={drmKeyDraft}
                    onChange={(e) => setDrmKeyDraft(e.target.value)}
                    placeholder={tr('player.drmPlaceholder')}
                    aria-label={tr('player.drmPlaceholder')}
                    className="w-full min-h-[44px] px-3 font-data text-xs border focus:outline-none"
                    style={{
                      backgroundColor: skin.appBg,
                      borderColor: skin.border,
                      color: skin.textPrimary,
                    }}
                  />
                  <button
                    type="submit"
                    className="w-full min-h-[44px] px-4 font-pixel text-xs stb-bevel cursor-pointer"
                    style={{
                      backgroundColor: skin.accent,
                      color: skin.accentText,
                    }}
                  >
                    {tr('player.applyKeyRetry')}
                  </button>
                </form>
              ) : (
                <div className="mt-3 space-y-2.5">
                  <p className="font-data text-xs" style={{ color: skin.textMuted }}>
                    {tr('player.errHint')}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPlaybackRoute({
                          channelKey,
                          useProxy: effectiveUseProxy,
                          engineOverride: effectiveEngineOverride,
                          attempt: effectiveAttempt + 1,
                        })
                      }
                      className="min-h-[44px] px-4 flex items-center justify-center gap-1.5 font-pixel text-xs stb-bevel cursor-pointer"
                      style={{
                        backgroundColor: skin.accent,
                        color: skin.accentText,
                      }}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{tr('player.retrySignal')}</span>
                    </button>

                    {isHttpUrl(channel.url) && (
                      <button
                        type="button"
                        onClick={() =>
                          setPlaybackRoute({
                            channelKey,
                            useProxy: !effectiveUseProxy,
                            engineOverride: effectiveEngineOverride,
                            attempt: effectiveAttempt + 1,
                          })
                        }
                        className="min-h-[44px] px-3.5 font-data text-xs border stb-bevel cursor-pointer"
                        style={{
                          backgroundColor: skin.appBg,
                          borderColor: skin.border,
                          color: skin.textPrimary,
                        }}
                      >
                        {effectiveUseProxy ? tr('player.tryDirect') : tr('player.tryProxy')}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Visual Effects Overlays (Noise, Scanlines, Shadow Mask) */}
        {isFeedActive && effects.fxNoise && (
          <TvStaticCanvas
            active
            className="opacity-[0.14] mix-blend-screen z-[12]"
          />
        )}
        {isFeedActive && effects.fxScanlines && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none crt-scanlines z-[13]"
          />
        )}
        {isFeedActive && effects.fxShadowMask && (
          <div
            aria-hidden="true"
            className={`absolute inset-0 pointer-events-none z-[14] ${shadowMaskClass}`}
          />
        )}
        {isFeedActive && showScreenBezel && (
          <div
            aria-hidden="true"
            className={`absolute inset-0 pointer-events-none z-[15] ${
              isFlatBezel ? 'crt-bezel-flat' : 'crt-bezel-cylindrical'
            }`}
          />
        )}

        {/* Acquiring Transponder Screen (9 Selectable Broadcast Modes) */}
        {isAcquiringTransponder && !streamError && (
          <TransponderAcquisitionOverlay
            mode={effects.transponderMode}
            channel={channel}
            skin={skin}
            nowMs={nowMs}
            showTopLogo={effects.transponderTopLogo}
            titleFont={effects.titleFont}
            bodyFont={effects.bodyFont}
            osdLogoFailed={osdLogoFailed}
            language={lang}
            onOsdLogoError={() => setOsdLogoFailed(true)}
          />
        )}

            </div>
            </div>

            {hasBezel && (
              <div className="pt-1 sm:pt-1.5 px-1.5 flex items-center justify-between gap-2 text-[9px] sm:text-[10px] font-data text-slate-300 shrink-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isPlaying
                        ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]'
                        : 'bg-amber-400 shadow-[0_0_6px_#fbbf24]'
                    }`}
                  />
                  <span className="tracking-widest text-slate-400">{tr('player.power')}</span>
                </div>

                <div className="px-2 py-0.5 rounded bg-black/50 border border-white/10 font-pixel text-[9px] tracking-widest text-slate-200">
                  {skin.brandTag} · CRT
                </div>

                <div className="hidden sm:flex items-center gap-1 text-slate-500">
                  <span className="w-3 h-1.5 rounded-sm bg-slate-700 border border-slate-500/40" />
                  <span className="w-3 h-1.5 rounded-sm bg-slate-700 border border-slate-500/40" />
                  <span className="w-3 h-1.5 rounded-sm bg-slate-700 border border-slate-500/40" />
                </div>
              </div>
            )}
          </div>

          {hasSpeakers && (
            <aside
              aria-hidden="true"
              className="w-7 sm:w-12 md:w-14 shrink-0 rounded-r-lg border border-l-0 border-[#4B5260] flex flex-col justify-between p-1 sm:p-1.5 shadow-[inset_-2px_2px_6px_rgba(255,255,255,0.08),inset_2px_0_6px_rgba(0,0,0,0.8)]"
              style={{
                background:
                  'linear-gradient(180deg, #323741 0%, #20242C 55%, #16181E 100%)',
              }}
            >
              <div className="text-center font-data text-[8px] sm:text-[9px] tracking-widest text-slate-400">
                R · CH
              </div>
              <div
                className="flex-1 my-1.5 rounded border border-black/70 relative overflow-hidden flex flex-col justify-evenly px-1"
                style={{
                  background:
                    'repeating-linear-gradient(to bottom, #0D0F14 0px, #0D0F14 3px, #252A34 4px, #252A34 5px)',
                }}
              >
                <div className="w-4 h-4 sm:w-7 sm:h-7 mx-auto rounded-full bg-black/55 border border-white/10" />
                <div className="w-5 h-5 sm:w-8 sm:h-8 mx-auto rounded-full bg-black/65 border border-white/10" />
              </div>
              <div className="h-1 w-4 sm:w-6 mx-auto rounded-full bg-slate-600/60" />
            </aside>
          )}
          </div>
        </div>

        {/* 6 Selectable On-Screen Display (OSD) Designs (Outer container so OSDs always fit the device screen) */}
        {shouldShowOsd && (
          <BroadcastOsdOverlay
            channel={channel}
            currentProgram={currentProgram}
            nextProgram={nextProgram}
            upcomingPrograms={upcomingPrograms}
            skin={skin}
            effects={effects}
            nowMs={nowMs}
            channelNumberInput={channelNumberInput}
            isPlaying={isPlaying}
            activeEngine={activeEngine}
            aspectShortLabel={translateAspectOption(aspectMeta.id, 'shortLabel', lang)}
            osdLogoFailed={osdLogoFailed}
            onOsdLogoError={() => setOsdLogoFailed(true)}
            progressPct={progressPct}
            showAutoRotateButton={isFullscreen}
            autoRotateEnabled={autoRotateEnabled}
            onToggleAutoRotate={handleToggleAutoRotate}
            showUtilityControls={isFullscreen}
            isMoreMenuOpen={fullscreenMoreMenuOpen}
            isLandscape={isLandscape}
            onToggleMoreMenu={() => {
              setOpenTrackMenu(null);
              setShowInfoOverlay(false);
              setFullscreenMoreMenuOpen((prev) => {
                const next = !prev;
                if (next) {
                  setFullscreenMenuView('main');
                }
                return next;
              });
              revealFullscreenOsd();
            }}
            isFullscreen={isFullscreen}
            showInfoOverlay={showInfoOverlay}
            openTrackMenu={openTrackMenu}
            onTogglePlay={() => {
              handleTogglePlay();
              revealFullscreenOsd();
            }}
            onToggleInfo={() => {
              setOpenTrackMenu(null);
              setFullscreenMoreMenuOpen(false);
              setShowInfoOverlay((prev) => !prev);
              revealFullscreenOsd();
            }}
            onToggleFavorite={() => {
              onToggleFavorite?.(channel.id);
              revealFullscreenOsd();
            }}
            onToggleTrackMenu={(kind) => {
              setShowInfoOverlay(false);
              setFullscreenMoreMenuOpen(false);
              setOpenTrackMenu((prev) => (prev === kind ? null : kind));
              revealFullscreenOsd();
            }}
            onToggleFullscreen={handleFullscreen}
          />
        )}

        {/* Fullscreen Three-Dot Options Popup Menu */}
        {isFullscreen && fullscreenMoreMenuOpen && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              setFullscreenMoreMenuOpen(false);
              setFullscreenMenuView('main');
            }}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            className="absolute inset-0 z-50 flex items-center justify-center p-3 bg-black/55 backdrop-blur-[1px]"
          >
            <div
              role="menu"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xs max-h-full flex flex-col border-2 stb-bevel shadow-2xl overflow-hidden"
              style={{
                backgroundColor: skin.panelBg,
                borderColor: skin.accent,
                color: skin.textPrimary,
              }}
            >
              <div
                className="px-3 py-2 border-b flex items-center justify-between gap-2 shrink-0"
                style={{ backgroundColor: skin.headerBg, borderColor: skin.border }}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  {fullscreenMenuView !== 'main' && (
                    <button
                      type="button"
                      onClick={() => setFullscreenMenuView('main')}
                      className="h-7 w-7 flex items-center justify-center border cursor-pointer shrink-0"
                      style={{
                        backgroundColor: skin.appBg,
                        borderColor: skin.border,
                        color: skin.textPrimary,
                      }}
                      aria-label={tr('common.back')}
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  )}
                  <span
                    className="font-pixel text-[11px] truncate"
                    style={{ color: skin.accent }}
                  >
                    {fullscreenMenuView === 'display_design'
                      ? tr('overlay.displayDesign')
                      : fullscreenMenuView === 'video_scaling'
                        ? tr('overlay.videoScaling')
                        : fullscreenMenuView === 'processing'
                          ? tr('overlay.videoAudioProcessing')
                          : tr('overlay.moreOptions')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFullscreenMoreMenuOpen(false);
                    setFullscreenMenuView('main');
                  }}
                  className="h-7 w-7 flex items-center justify-center border cursor-pointer shrink-0"
                  style={{
                    backgroundColor: skin.appBg,
                    borderColor: skin.border,
                    color: skin.textPrimary,
                  }}
                  aria-label={tr('common.close')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5 retro-scroll">
                {fullscreenMenuView === 'main' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setFullscreenMoreMenuOpen(false);
                        setFullscreenMenuView('main');
                        setShowChannelListOverlay(true);
                      }}
                      className="w-full min-h-[42px] px-3 py-2 border flex items-center justify-between gap-2 text-left cursor-pointer"
                      style={{
                        backgroundColor: skin.cellAltBg,
                        borderColor: skin.border,
                        color: skin.textPrimary,
                      }}
                    >
                      <span className="flex items-center gap-2 font-data text-xs font-semibold">
                        <List className="w-4 h-4 shrink-0" style={{ color: skin.accent }} />
                        {tr('overlay.channelList')}
                      </span>
                      <ChevronRight className="w-4 h-4 opacity-70 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setFullscreenMoreMenuOpen(false);
                        setFullscreenMenuView('main');
                        setGuideOverlayChannelId(channel.id);
                      }}
                      className="w-full min-h-[42px] px-3 py-2 border flex items-center justify-between gap-2 text-left cursor-pointer"
                      style={{
                        backgroundColor: skin.cellAltBg,
                        borderColor: skin.border,
                        color: skin.textPrimary,
                      }}
                    >
                      <span className="flex items-center gap-2 font-data text-xs font-semibold">
                        <Tv className="w-4 h-4 shrink-0" style={{ color: skin.accent }} />
                        {tr('overlay.programGuide')}
                      </span>
                      <ChevronRight className="w-4 h-4 opacity-70 shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setFullscreenMenuView('display_design')}
                      className="w-full min-h-[42px] px-3 py-2 border flex items-center justify-between gap-2 text-left cursor-pointer"
                      style={{
                        backgroundColor: skin.cellAltBg,
                        borderColor: skin.border,
                        color: skin.textPrimary,
                      }}
                    >
                      <span className="flex items-center gap-2 font-data text-xs font-semibold min-w-0">
                        <Monitor className="w-4 h-4 shrink-0" style={{ color: skin.accent }} />
                        <span className="truncate">{tr('overlay.displayDesign')}</span>
                      </span>
                      <span className="flex items-center gap-1 font-data text-[10px] shrink-0" style={{ color: skin.textMuted }}>
                        <span>{translateOsdStyleOption(effects.osdStyle, lang)}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFullscreenMenuView('video_scaling')}
                      className="w-full min-h-[42px] px-3 py-2 border flex items-center justify-between gap-2 text-left cursor-pointer"
                      style={{
                        backgroundColor: skin.cellAltBg,
                        borderColor: skin.border,
                        color: skin.textPrimary,
                      }}
                    >
                      <span className="flex items-center gap-2 font-data text-xs font-semibold min-w-0">
                        <Maximize className="w-4 h-4 shrink-0" style={{ color: skin.accent }} />
                        <span className="truncate">{tr('overlay.videoScaling')}</span>
                      </span>
                      <span className="flex items-center gap-1 font-data text-[10px] shrink-0" style={{ color: skin.textMuted }}>
                        <span>{translateAspectOption(aspectMeta.id, 'shortLabel', lang)}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFullscreenMenuView('processing')}
                      className="w-full min-h-[42px] px-3 py-2 border flex items-center justify-between gap-2 text-left cursor-pointer"
                      style={{
                        backgroundColor: skin.cellAltBg,
                        borderColor: skin.border,
                        color: skin.textPrimary,
                      }}
                    >
                      <span className="flex items-center gap-2 font-data text-xs font-semibold min-w-0">
                        <Cpu className="w-4 h-4 shrink-0" style={{ color: skin.accent }} />
                        <span className="truncate">{tr('overlay.videoAudioProcessing')}</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 opacity-70 shrink-0" />
                    </button>
                  </>
                )}

                {fullscreenMenuView === 'display_design' &&
                  OSD_STYLES.map((opt) => {
                    const active = effects.osdStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onUpdateEffects?.({ osdStyle: opt.id });
                          setFullscreenMoreMenuOpen(false);
                          setFullscreenMenuView('main');
                          revealFullscreenOsd();
                        }}
                        className="w-full min-h-[40px] px-3 py-2 border flex items-center justify-between gap-2 text-left cursor-pointer"
                        style={{
                          backgroundColor: active ? skin.accent : skin.cellAltBg,
                          borderColor: active ? skin.accent : skin.border,
                          color: active ? skin.accentText : skin.textPrimary,
                        }}
                      >
                        <span className="font-data text-xs font-semibold">
                          {translateOsdStyleOption(opt.id, lang)}
                        </span>
                        {active && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}

                {fullscreenMenuView === 'video_scaling' &&
                  fullscreenScalingOptions.map((opt) => {
                    const active = targetAspectRatio === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onUpdateEffects?.(
                            isFullscreen
                              ? { fullscreenAspectRatio: opt.id, aspectRatio: opt.id }
                              : { windowAspectRatio: opt.id, aspectRatio: opt.id }
                          );
                          setFullscreenMoreMenuOpen(false);
                          setFullscreenMenuView('main');
                          revealFullscreenOsd();
                        }}
                        className="w-full min-h-[40px] px-3 py-2 border flex items-center justify-between gap-2 text-left cursor-pointer"
                        style={{
                          backgroundColor: active ? skin.accent : skin.cellAltBg,
                          borderColor: active ? skin.accent : skin.border,
                          color: active ? skin.accentText : skin.textPrimary,
                        }}
                      >
                        <span className="font-data text-xs font-semibold">
                          {opt.id === 'fit'
                            ? 'Fit'
                            : opt.id === 'fill'
                              ? 'Fill'
                              : opt.id === 'zoom'
                                ? 'Zoom'
                                : opt.id === 'bezel_speakers'
                                  ? 'Bezels+Speakers'
                                  : opt.label}
                        </span>
                        {active && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}

                {fullscreenMenuView === 'processing' &&
                  DECODER_OPTIONS.map((opt) => {
                    const active = effects.decoderMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onUpdateEffects?.({ decoderMode: opt.id });
                          setFullscreenMoreMenuOpen(false);
                          setFullscreenMenuView('main');
                          revealFullscreenOsd();
                        }}
                        className="w-full min-h-[40px] px-3 py-2 border flex items-center justify-between gap-2 text-left cursor-pointer"
                        style={{
                          backgroundColor: active ? skin.accent : skin.cellAltBg,
                          borderColor: active ? skin.accent : skin.border,
                          color: active ? skin.accentText : skin.textPrimary,
                        }}
                      >
                        <span className="font-data text-xs font-semibold">
                          {translateDecoderOption(opt.id, lang)}
                        </span>
                        {active && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        )}

        {/* Fullscreen On-Screen Channel List Overlay (Left/Right Category Switch) */}
        {isFullscreen && showChannelListOverlay && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              setShowChannelListOverlay(false);
            }}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            className="absolute inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-[2px]"
          >
            <div
              role="dialog"
              aria-label={tr('overlay.channelList')}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-full flex flex-col border-2 stb-bevel shadow-2xl overflow-hidden"
              style={{
                backgroundColor: skin.panelBg,
                borderColor: skin.accent,
                color: skin.textPrimary,
              }}
            >
              <div
                className="px-2.5 py-2 border-b flex items-center justify-between gap-2 shrink-0"
                style={{ backgroundColor: skin.headerBg, borderColor: skin.border }}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (channelListCategories.length <= 1) return;
                      setChannelListCategoryIndex(
                        (prev) =>
                          (prev - 1 + channelListCategories.length) %
                          channelListCategories.length
                      );
                    }}
                    disabled={channelListCategories.length <= 1}
                    aria-label={tr('overlay.prevCategory')}
                    className="h-8 w-8 flex items-center justify-center border stb-bevel cursor-pointer shrink-0 disabled:opacity-40"
                    style={{
                      backgroundColor: skin.panelBg,
                      borderColor: skin.border,
                      color: skin.textPrimary,
                    }}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <div className="min-w-0 flex-1 text-center px-1">
                    <div
                      className="font-pixel text-[11px] sm:text-xs truncate"
                      style={{ color: skin.accent }}
                    >
                      {activeChannelListCategory === '__all__'
                        ? tr('overlay.allCategories')
                        : activeChannelListCategory}
                    </div>
                    <div
                      className="font-data text-[9px] truncate uppercase"
                      style={{ color: skin.textMuted }}
                    >
                      {tr('overlay.channelList')} · {filteredChannelList.length}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (channelListCategories.length <= 1) return;
                      setChannelListCategoryIndex(
                        (prev) => (prev + 1) % channelListCategories.length
                      );
                    }}
                    disabled={channelListCategories.length <= 1}
                    aria-label={tr('overlay.nextCategory')}
                    className="h-8 w-8 flex items-center justify-center border stb-bevel cursor-pointer shrink-0 disabled:opacity-40"
                    style={{
                      backgroundColor: skin.panelBg,
                      borderColor: skin.border,
                      color: skin.textPrimary,
                    }}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowChannelListOverlay(false)}
                  aria-label={tr('common.close')}
                  className="h-8 w-8 flex items-center justify-center border stb-bevel cursor-pointer shrink-0"
                  style={{
                    backgroundColor: skin.appBg,
                    borderColor: skin.border,
                    color: skin.textPrimary,
                  }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1 retro-scroll">
                {filteredChannelList.map((ch) => {
                  const isActive = ch.id === channel.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        onSelectChannel(ch);
                        setShowChannelListOverlay(false);
                      }}
                      className="w-full px-2.5 py-2 border flex items-center gap-2.5 text-left cursor-pointer"
                      style={{
                        backgroundColor: isActive ? skin.headerBg : skin.appBg,
                        borderColor: isActive ? skin.accent : skin.border,
                        color: skin.textPrimary,
                      }}
                    >
                      <span
                        className="font-pixel text-[10px] w-9 shrink-0 tabular-nums"
                        style={{ color: skin.accent }}
                      >
                        {String(ch.number).padStart(3, '0')}
                      </span>
                      {ch.logo && (
                        <img
                          src={ch.logo}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-7 h-5 object-contain shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="font-data text-xs font-semibold truncate">
                          {ch.name}
                        </div>
                        <div
                          className="font-data text-[10px] truncate"
                          style={{ color: skin.textMuted }}
                        >
                          {ch.group}
                        </div>
                      </div>
                      {isActive && (
                        <Check className="w-4 h-4 shrink-0" style={{ color: skin.accent }} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Independent 90s TV Volume Bar Overlay */}
        {showVolumeOsd && (
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-40 pointer-events-none flex justify-center px-4">
            <div
              className="w-full max-w-xs bg-black/85 border-2 px-3 py-2"
              style={
                {
                  borderColor: skin.border,
                  zoom: (skin.theme?.overlaySize ?? 100) / 100,
                  '--font-osd': resolveFontFamily(
                    skin.theme?.overlayFont,
                    (OSD_DEFAULT_FONTS[effects.osdStyle] ?? OSD_DEFAULT_FONTS.receiver).title,
                    customFonts
                  ),
                } as React.CSSProperties
              }
            >
              <div
                className="flex items-center justify-between font-osd text-xl leading-none"
                style={{ color: skin.osdColor }}
              >
                <span>{isMuted ? tr('player.muteX') : tr('player.volume')}</span>
                <span>{isMuted ? '0%' : `${Math.round(volume * 100)}%`}</span>
              </div>
              <div className="mt-1.5 grid grid-cols-10 gap-1">
                {Array.from({ length: 10 }).map((_, idx) => {
                  const filled = !isMuted && idx < Math.round(volume * 10);
                  return (
                    <div
                      key={idx}
                      className="h-2.5"
                      style={{
                        backgroundColor: filled ? skin.osdColor : 'rgba(255,255,255,0.16)',
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* System Device Brightness Bar Overlay (Left-side Touch Gesture) */}
        {showBrightnessOsd && (
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-40 pointer-events-none flex justify-center px-4">
            <div
              className="w-full max-w-xs bg-black/85 border-2 px-3 py-2"
              style={
                {
                  borderColor: skin.border,
                  zoom: (skin.theme?.overlaySize ?? 100) / 100,
                  '--font-osd': resolveFontFamily(
                    skin.theme?.overlayFont,
                    (OSD_DEFAULT_FONTS[effects.osdStyle] ?? OSD_DEFAULT_FONTS.receiver).title,
                    customFonts
                  ),
                } as React.CSSProperties
              }
            >
              <div
                className="flex items-center justify-between font-osd text-xl leading-none"
                style={{ color: skin.osdColor }}
              >
                <span>{tr('player.brightness')}</span>
                <span>{Math.round(systemBrightness * 100)}%</span>
              </div>
              <div className="mt-1.5 grid grid-cols-10 gap-1">
                {Array.from({ length: 10 }).map((_, idx) => {
                  const filled = idx < Math.round(systemBrightness * 10);
                  return (
                    <div
                      key={idx}
                      className="h-2.5"
                      style={{
                        backgroundColor: filled ? skin.osdColor : 'rgba(255,255,255,0.16)',
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Touch Swipe / Rotation Feedback Pill */}
        {gestureBanner && (
          <div
            className="absolute top-3 left-1/2 -translate-x-1/2 z-40 pointer-events-none px-3 py-1 bg-black/85 border-2 font-pixel text-xs whitespace-nowrap"
            style={{ borderColor: skin.accent, color: skin.accent }}
          >
            {gestureBanner}
          </div>
        )}

        {/* Severe Weather Alert Scrolling Crawler (IPTV Screen & Fullscreen) */}
        {effects.weather3.severeWeatherAlerts && severeAlerts.length > 0 && (
          <div
            role="alert"
            aria-live="assertive"
            className="absolute top-0 inset-x-0 z-40 pointer-events-none bg-red-700/95 border-b-2 border-yellow-300 text-white py-1 px-2 flex items-center gap-2 overflow-hidden shadow-lg"
          >
            <span className="shrink-0 px-1.5 py-0.5 bg-yellow-300 text-red-950 font-pixel text-[9px] sm:text-[10px] flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" />
              <span>{tr('player.weatherAlert')}</span>
            </span>
            <div className="flex-1 overflow-hidden whitespace-nowrap">
              <div className="weather-ticker-track font-data text-[11px] sm:text-xs font-bold tracking-wide text-yellow-100">
                <span className="pr-12">
                  {severeAlerts
                    .map((a) => `${a.event.toUpperCase()}: ${a.headline}`)
                    .join('  •••  ')}
                </span>
                <span className="pr-12" aria-hidden="true">
                  {severeAlerts
                    .map((a) => `${a.event.toUpperCase()}: ${a.headline}`)
                    .join('  •••  ')}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Fullscreen Clock Overlay */}
        {isFullscreen && effects.showFullscreenClock && (
          <div
            aria-label="Fullscreen clock"
            className={`absolute ${
              effects.weather3.severeWeatherAlerts && severeAlerts.length > 0
                ? 'top-9'
                : 'top-2.5'
            } z-40 pointer-events-none px-2.5 py-1 bg-black/80 border font-data text-xs font-semibold tabular-nums ${
              effects.fullscreenClockPosition === 'top_left'
                ? 'left-3'
                : effects.fullscreenClockPosition === 'top_middle'
                  ? 'left-1/2 -translate-x-1/2'
                  : 'right-3'
            }`}
            style={{
              borderColor: skin.border,
              color: skin.osdColor,
            }}
          >
            {formatLiveClock12h(nowMs).toUpperCase()}
          </div>
        )}

        {/* On-Screen Channel Program Guide Overlay (Long-Press Gesture) */}
        {guideChannel && (
          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            className="absolute inset-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-[2px]"
          >
            <div
              role="dialog"
              aria-label={tr('dir.programGuideFor', { name: guideChannel.name })}
              className="w-full max-w-lg max-h-full flex flex-col border-2 stb-bevel shadow-2xl overflow-hidden"
              style={{
                backgroundColor: skin.panelBg,
                borderColor: skin.accent,
                color: skin.textPrimary,
              }}
            >
              <div
                className="px-2.5 py-2 border-b flex items-center justify-between gap-2 shrink-0"
                style={{
                  backgroundColor: skin.headerBg,
                  borderColor: skin.border,
                }}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (channels.length <= 1) return;
                      const currentIdx = guideChannelIndex >= 0 ? guideChannelIndex : 0;
                      const prevIdx = (currentIdx - 1 + channels.length) % channels.length;
                      setGuideOverlayChannelId(channels[prevIdx].id);
                    }}
                    aria-label={tr('player.prevChGuideAria')}
                    title={tr('player.prevChTitle')}
                    className="h-8 w-8 flex items-center justify-center border stb-bevel cursor-pointer shrink-0"
                    style={{
                      backgroundColor: skin.panelBg,
                      borderColor: skin.border,
                      color: skin.textPrimary,
                    }}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <div className="flex items-center gap-2 min-w-0 px-1">
                    {guideChannel.logo && (
                      <img
                        src={guideChannel.logo}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-6 h-4 object-contain shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div
                        className="font-pixel text-[11px] sm:text-xs truncate"
                        style={{ color: skin.accent }}
                      >
                        {tr('common.ch')} {guideChannel.number} · {guideChannel.name}
                      </div>
                      <div
                        className="font-data text-[9px] truncate uppercase"
                        style={{ color: skin.textMuted }}
                      >
                        {tr('dir.programGuide')}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (channels.length <= 1) return;
                      const currentIdx = guideChannelIndex >= 0 ? guideChannelIndex : 0;
                      const nextIdx = (currentIdx + 1) % channels.length;
                      setGuideOverlayChannelId(channels[nextIdx].id);
                    }}
                    aria-label={tr('player.nextChGuideAria')}
                    title={tr('player.nextChTitle')}
                    className="h-8 w-8 flex items-center justify-center border stb-bevel cursor-pointer shrink-0"
                    style={{
                      backgroundColor: skin.panelBg,
                      borderColor: skin.border,
                      color: skin.textPrimary,
                    }}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  {guideChannel.id !== channel.id && (
                    <button
                      type="button"
                      onClick={() => onSelectChannel(guideChannel)}
                      className="h-8 px-2.5 font-pixel text-[10px] stb-bevel cursor-pointer shrink-0"
                      style={{
                        backgroundColor: skin.accent,
                        color: skin.accentText,
                      }}
                    >
                      {tr('dir.tune')}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setGuideOverlayChannelId(null)}
                    aria-label={tr('dir.closeProgramGuide')}
                    title={tr('common.close')}
                    className="h-8 w-8 flex items-center justify-center border stb-bevel cursor-pointer shrink-0"
                    style={{
                      backgroundColor: skin.appBg,
                      borderColor: skin.border,
                      color: skin.textPrimary,
                    }}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-2 sm:p-2.5 space-y-1.5 retro-scroll">
                {guideChannelPrograms.length === 0 ? (
                  <p className="font-data text-xs py-4 text-center" style={{ color: skin.textMuted }}>
                    {tr('player.noGuideEntries')}
                  </p>
                ) : (
                  guideChannelPrograms.slice(0, 12).map((prog) => {
                    const isLive = prog.start <= nowMs && prog.stop > nowMs;
                    const isPast = prog.stop <= nowMs;
                    return (
                      <div
                        key={prog.id}
                        className="px-2.5 py-1.5 border"
                        style={{
                          backgroundColor: isLive ? skin.headerBg : skin.appBg,
                          borderColor: isLive ? skin.accent : skin.border,
                          opacity: isPast ? 0.65 : 1,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="font-data text-[10px] tabular-nums"
                            style={{ color: isLive ? skin.accent : skin.textMuted }}
                          >
                            {formatBroadcastTime(prog.start)} – {formatBroadcastTime(prog.stop)}
                          </span>
                          {isLive && (
                            <span
                              className="px-1.5 py-0.5 font-pixel text-[9px] leading-none"
                              style={{
                                backgroundColor: skin.theme?.statusLive ?? skin.accent,
                                color: skin.theme?.statusLive ? '#052E16' : skin.accentText,
                              }}
                            >
                              {tr('common.onAir')}
                            </span>
                          )}
                        </div>
                        <div className="font-data text-xs font-semibold truncate mt-0.5">
                          {prog.title}
                        </div>
                        {formatEpisodeInfoForDisplay(
                          prog.episodeInfo,
                          skin.theme?.episodeCodeFormat
                        ) && (
                          <div
                            className="font-data text-[10px] font-semibold truncate mt-0.5"
                            style={{ color: skin.accent }}
                          >
                            {formatEpisodeInfoForDisplay(
                              prog.episodeInfo,
                              skin.theme?.episodeCodeFormat
                            )}
                          </div>
                        )}
                        {prog.description && (
                          <p
                            className="font-data text-[10px] line-clamp-1 mt-0.5"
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
            </div>
          </div>
        )}

        {/* Channel & Program Info Overlay (dismisses with OK button) */}
        {showInfoOverlay && (
          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            className="absolute inset-0 z-40 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-[2px]"
          >
            <div
              role="dialog"
              aria-label={tr('player.infoAria')}
              className={`w-full max-w-md border-2 p-3 sm:p-4 stb-bevel shadow-2xl space-y-2.5 ${
                skin.roundedCards ? 'rounded-xl' : ''
              } ${skin.glassEffect ? 'skin-glass' : ''}`}
              style={{
                backgroundColor: skin.infoPanelBg ?? skin.panelBg,
                borderColor: skin.accent,
                color: skin.infoPanelText ?? skin.textPrimary,
                zoom: (skin.theme?.infoPanelFontSize ?? 100) / 100,
              }}
            >
              <div
                className="flex items-center justify-between gap-2 pb-2 border-b"
                style={{ borderColor: skin.border }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {channel.logo && (
                    <img
                      src={channel.logo}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-7 h-5 object-contain shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="font-pixel text-[11px] sm:text-xs truncate" style={{ color: skin.accent }}>
                      {tr('common.ch')} {channel.number} · {channel.name}
                    </div>
                  </div>
                </div>
                <span
                  className="font-data text-[10px] shrink-0"
                  style={{ color: skin.textMuted }}
                >
                  {channel.group}
                </span>
              </div>

              <div className="space-y-1.5 text-left">
                <div>
                  <div className="font-data text-[10px] uppercase tracking-wider" style={{ color: skin.textMuted }}>
                    {tr('player.program')}
                  </div>
                  <div className="font-pixel text-xs sm:text-sm leading-snug">
                    {currentProgram?.title || activeQueueItem?.title || channel.name}
                  </div>
                </div>

                <div>
                  <div className="font-data text-[10px] uppercase tracking-wider" style={{ color: skin.textMuted }}>
                    {tr('player.description')}
                  </div>
                  <p className="font-data text-[11px] sm:text-xs leading-relaxed line-clamp-3" style={{ color: skin.textPrimary }}>
                    {currentProgram?.description ||
                      activeQueueItem?.subtitle ||
                      channel.subtitle ||
                      tr('player.feedDescriptionFallback', { group: channel.group })}
                  </p>
                </div>

                <div
                  className="grid grid-cols-3 gap-2 pt-1.5 border-t"
                  style={{ borderColor: skin.border }}
                >
                  <div>
                    <div className="font-data text-[10px] uppercase tracking-wider" style={{ color: skin.textMuted }}>
                      {tr('player.videoQuality')}
                    </div>
                    <div className="font-data text-[11px] truncate tabular-nums" style={{ color: skin.accent }}>
                      {resolvedVideoQuality}
                    </div>
                  </div>
                  <div>
                    <div className="font-data text-[10px] uppercase tracking-wider" style={{ color: skin.textMuted }}>
                      {tr('player.audioTrackType')}
                    </div>
                    <div className="font-data text-[11px] truncate" style={{ color: skin.accent }}>
                      {displayAudioTrackType}
                    </div>
                  </div>
                  <div>
                    <div className="font-data text-[10px] uppercase tracking-wider" style={{ color: skin.textMuted }}>
                      {tr('player.videoTrackType')}
                    </div>
                    <div className="font-data text-[11px] truncate" style={{ color: skin.accent }}>
                      {displayVideoTrackType}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowInfoOverlay(false)}
                  className="h-8 min-w-[72px] px-4 font-pixel text-xs stb-bevel cursor-pointer transition-transform active:scale-95"
                  style={{
                    backgroundColor: skin.accent,
                    color: skin.accentText,
                  }}
                >
                  {tr('common.ok')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Subtitles / Audio Tracks / Video Tracks Screen Popover */}
        {openTrackMenu && (
          <div
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
            className={`absolute ${
              shouldShowOsd && effects.osdStyle !== 'satellite' ? 'bottom-12' : 'bottom-2'
            } right-2 z-40 w-60 max-w-[calc(100%-1rem)] border-2 p-2 stb-bevel shadow-2xl`}
            style={{
              backgroundColor: skin.panelBg,
              borderColor: skin.accent,
              color: skin.textPrimary,
            }}
          >
            <div
              className="flex items-center justify-between pb-1.5 mb-1.5 border-b"
              style={{ borderColor: skin.border }}
            >
              <span className="font-pixel text-[10px] uppercase" style={{ color: skin.accent }}>
                {openTrackMenu === 'subtitles'
                  ? tr('player.subtitles')
                  : openTrackMenu === 'audio'
                    ? tr('player.audioTracks')
                    : tr('player.videoTracks')}
              </span>
              <button
                type="button"
                onClick={() => setOpenTrackMenu(null)}
                className="font-data text-[10px] px-1.5 py-0.5 border cursor-pointer"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.border,
                  color: skin.textMuted,
                }}
              >
                {tr('common.close')}
              </button>
            </div>

            <div className="max-h-40 overflow-y-auto space-y-1 retro-scroll">
              {openTrackMenu === 'subtitles' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleSelectSubtitleTrack(-1)}
                    className="w-full px-2 py-1.5 text-left font-data text-[11px] border flex items-center justify-between gap-2 cursor-pointer"
                    style={{
                      backgroundColor: selectedSubtitleTrack === -1 ? skin.accent : skin.appBg,
                      borderColor: skin.border,
                      color: selectedSubtitleTrack === -1 ? skin.accentText : skin.textPrimary,
                    }}
                  >
                    <span>{tr('common.off')}</span>
                    {selectedSubtitleTrack === -1 && <Check className="w-3 h-3 shrink-0" />}
                  </button>
                  {subtitleTracks.length > 0 ? (
                    subtitleTracks.map((trk) => {
                      const active = selectedSubtitleTrack === trk.index;
                      return (
                        <button
                          key={trk.index}
                          type="button"
                          onClick={() => handleSelectSubtitleTrack(trk.index)}
                          className="w-full px-2 py-1.5 text-left font-data text-[11px] border flex items-center justify-between gap-2 cursor-pointer"
                          style={{
                            backgroundColor: active ? skin.accent : skin.appBg,
                            borderColor: skin.border,
                            color: active ? skin.accentText : skin.textPrimary,
                          }}
                        >
                          <span className="truncate">
                            {trk.label}
                            {trk.detail ? ` (${trk.detail})` : ''}
                          </span>
                          {active && <Check className="w-3 h-3 shrink-0" />}
                        </button>
                      );
                    })
                  ) : (
                    <p className="font-data text-[10px] px-1 py-1" style={{ color: skin.textMuted }}>
                      {tr('player.noSubtitles')}
                    </p>
                  )}
                </>
              )}

              {openTrackMenu === 'audio' && (
                <>
                  {audioTracks.length > 0 ? (
                    audioTracks.map((trk) => {
                      const active = selectedAudioTrack === trk.index;
                      return (
                        <button
                          key={trk.index}
                          type="button"
                          onClick={() => handleSelectAudioTrack(trk.index)}
                          className="w-full px-2 py-1.5 text-left font-data text-[11px] border flex items-center justify-between gap-2 cursor-pointer"
                          style={{
                            backgroundColor: active ? skin.accent : skin.appBg,
                            borderColor: skin.border,
                            color: active ? skin.accentText : skin.textPrimary,
                          }}
                        >
                          <span className="truncate">
                            {trk.label}
                            {trk.detail ? ` · ${trk.detail}` : ''}
                          </span>
                          {active && <Check className="w-3 h-3 shrink-0" />}
                        </button>
                      );
                    })
                  ) : (
                    <div
                      className="px-2 py-1.5 font-data text-[11px] border flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: skin.accent,
                        borderColor: skin.border,
                        color: skin.accentText,
                      }}
                    >
                      <span className="truncate">
                        {tr('player.defaultTrack', { track: displayAudioTrackType })}
                      </span>
                      <Check className="w-3 h-3 shrink-0" />
                    </div>
                  )}
                </>
              )}

              {openTrackMenu === 'video' && (
                <>
                  {qualities.length > 0 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleQualityChange(-1)}
                        className="w-full px-2 py-1.5 text-left font-data text-[11px] border flex items-center justify-between gap-2 cursor-pointer"
                        style={{
                          backgroundColor: selectedQuality === -1 ? skin.accent : skin.appBg,
                          borderColor: skin.border,
                          color: selectedQuality === -1 ? skin.accentText : skin.textPrimary,
                        }}
                      >
                        <span>{tr('player.autoAdaptive')}</span>
                        {selectedQuality === -1 && <Check className="w-3 h-3 shrink-0" />}
                      </button>
                      {qualities.map((q) => {
                        const active = selectedQuality === q.index;
                        return (
                          <button
                            key={q.index}
                            type="button"
                            onClick={() => handleQualityChange(q.index)}
                            className="w-full px-2 py-1.5 text-left font-data text-[11px] border flex items-center justify-between gap-2 cursor-pointer"
                            style={{
                              backgroundColor: active ? skin.accent : skin.appBg,
                              borderColor: skin.border,
                              color: active ? skin.accentText : skin.textPrimary,
                            }}
                          >
                            <span className="truncate">
                              {q.label}
                              {q.detail ? ` · ${q.detail}` : ''}
                            </span>
                            {active && <Check className="w-3 h-3 shrink-0" />}
                          </button>
                        );
                      })}
                    </>
                  ) : (
                    <div
                      className="px-2 py-1.5 font-data text-[11px] border flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: skin.accent,
                        borderColor: skin.border,
                        color: skin.accentText,
                      }}
                    >
                      <span className="truncate">{displayVideoTrackType}</span>
                      <Check className="w-3 h-3 shrink-0" />
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Player Metadata, Timeline & Compact Transport Strip */}
      <div
        className={`px-2 py-1.5 border-t-2 space-y-1 ${
          skin.uiScanlines ? 'skin-ui-scanlines' : ''
        }`}
        style={{
          backgroundColor: skin.headerBg,
          borderColor: skin.border,
        }}
      >
        {/* Row 1: Program Name (Left) & Live Clock HH:MM:SS am/pm (Right) */}
        <div className="flex items-center justify-between gap-2">
          <div
            className="font-data text-[10px] font-semibold leading-tight truncate min-w-0"
            style={{ color: skin.textPrimary }}
          >
            {currentProgram?.title || activeQueueItem?.title || channel.name}
          </div>
          <div
            className="font-data text-[10px] leading-tight tabular-nums whitespace-nowrap shrink-0"
            style={{ color: skin.accent }}
          >
            {formatLiveClock12h(nowMs)}
          </div>
        </div>

        {/* Row 2: Start Time (Left), Duration Progress Bar (Middle), End Time (Right) */}
        <div className="flex items-center gap-2">
          <span
            className="font-data text-[9px] leading-none tabular-nums whitespace-nowrap shrink-0"
            style={{ color: skin.textMuted }}
          >
            {channel.isOnDemand && vodDuration > 0
              ? formatVodTime(vodTime)
              : currentProgram
                ? formatProgramTime12h(currentProgram.start)
                : tr('common.live')}
          </span>

          <div className="flex-1 min-w-0 flex items-center">
            {channel.isOnDemand && vodDuration > 0 ? (
              <input
                type="range"
                min={0}
                max={vodDuration}
                step={1}
                value={Math.min(vodTime, vodDuration)}
                onChange={(e) => {
                  const nextTime = Number(e.target.value);
                  setVodTime(nextTime);
                  if (videoRef.current) {
                    videoRef.current.currentTime = nextTime;
                  }
                }}
                aria-label={tr('player.playbackTimeAria')}
                className="w-full h-1.5 accent-amber-400 cursor-pointer"
              />
            ) : (
              <div
                className="w-full h-1.5 overflow-hidden border"
                style={{
                  backgroundColor: skin.appBg,
                  borderColor: skin.border,
                }}
                aria-label={tr('player.programProgressAria')}
              >
                <div
                  className="h-full transition-[width] duration-300"
                  style={{
                    width: `${currentProgram ? progressPct : 100}%`,
                    backgroundColor: skin.accent,
                    opacity: currentProgram ? 1 : 0.65,
                  }}
                />
              </div>
            )}
          </div>

          <span
            className="font-data text-[9px] leading-none tabular-nums whitespace-nowrap shrink-0"
            style={{ color: skin.textMuted }}
          >
            {channel.isOnDemand && vodDuration > 0
              ? formatVodTime(vodDuration)
              : currentProgram
                ? formatProgramTime12h(currentProgram.stop)
                : tr('common.onAir')}
          </span>
        </div>

        {/* Row 3: Play/Pause (Left) & Info, Star, Subtitles, Audio Tracks, Video Tracks, Fullscreen (Right) */}
        <div className="flex items-center justify-between gap-1.5 pt-0.5">
          {/* Left: Play/Pause Only */}
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={isPlaying ? tr('player.pauseAria') : tr('player.playAria')}
            className="min-h-[44px] min-w-[44px] px-3 sm:px-3.5 flex items-center justify-center gap-1.5 font-pixel text-xs leading-none stb-bevel active:stb-bevel-pressed transition-transform active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: skin.accent,
              color: skin.accentText,
            }}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span className="hidden sm:inline max-lg:landscape:hidden">
              {isPlaying ? tr('player.pause') : tr('player.play')}
            </span>
          </button>

          {/* Right: Info, Star, Subtitles, Audio Tracks, Video Tracks, Fullscreen */}
          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => {
                setOpenTrackMenu(null);
                setShowInfoOverlay((prev) => !prev);
              }}
              aria-label={tr('player.infoBtnAria')}
              aria-pressed={showInfoOverlay}
              title={tr('player.infoBtnTitle')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center border stb-bevel cursor-pointer shrink-0"
              style={{
                backgroundColor: showInfoOverlay ? skin.accent : skin.panelBg,
                borderColor: skin.border,
                color: showInfoOverlay ? skin.accentText : skin.textPrimary,
              }}
            >
              <Info className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onToggleFavorite?.(channel.id)}
              aria-label={
                channel.isFavorite ? tr('dir.removeFromFavorites') : tr('dir.addToFavorites')
              }
              aria-pressed={Boolean(channel.isFavorite)}
              title={channel.isFavorite ? tr('dir.removeFromFavorites') : tr('dir.addToFavorites')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center border stb-bevel cursor-pointer shrink-0"
              style={{
                backgroundColor: channel.isFavorite ? skin.accent : skin.panelBg,
                borderColor: skin.border,
                color: channel.isFavorite ? skin.accentText : skin.textPrimary,
              }}
            >
              <Star
                className="w-4 h-4"
                fill={channel.isFavorite ? 'currentColor' : 'none'}
              />
            </button>

            <button
              type="button"
              onClick={() => {
                setShowInfoOverlay(false);
                setOpenTrackMenu((prev) =>
                  prev === 'subtitles' ? null : 'subtitles'
                );
              }}
              aria-label={tr('player.subtitles')}
              aria-pressed={openTrackMenu === 'subtitles'}
              title={tr('player.subtitles')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center border stb-bevel cursor-pointer shrink-0"
              style={{
                backgroundColor:
                  openTrackMenu === 'subtitles' ? skin.accent : skin.panelBg,
                borderColor: skin.border,
                color:
                  openTrackMenu === 'subtitles' ? skin.accentText : skin.textPrimary,
              }}
            >
              <Captions className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setShowInfoOverlay(false);
                setOpenTrackMenu((prev) => (prev === 'audio' ? null : 'audio'));
              }}
              aria-label={tr('player.audioTracks')}
              aria-pressed={openTrackMenu === 'audio'}
              title={tr('player.audioTracks')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center border stb-bevel cursor-pointer shrink-0"
              style={{
                backgroundColor:
                  openTrackMenu === 'audio' ? skin.accent : skin.panelBg,
                borderColor: skin.border,
                color:
                  openTrackMenu === 'audio' ? skin.accentText : skin.textPrimary,
              }}
            >
              <AudioLines className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setShowInfoOverlay(false);
                setOpenTrackMenu((prev) => (prev === 'video' ? null : 'video'));
              }}
              aria-label={tr('player.videoTracks')}
              aria-pressed={openTrackMenu === 'video'}
              title={tr('player.videoTracks')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center border stb-bevel cursor-pointer shrink-0"
              style={{
                backgroundColor:
                  openTrackMenu === 'video' ? skin.accent : skin.panelBg,
                borderColor: skin.border,
                color:
                  openTrackMenu === 'video' ? skin.accentText : skin.textPrimary,
              }}
            >
              <Film className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleFullscreen}
              aria-label={tr('player.fullscreenAria')}
              title={tr('player.fullscreen')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center border stb-bevel cursor-pointer shrink-0"
              style={{
                backgroundColor: skin.panelBg,
                borderColor: skin.border,
                color: skin.textPrimary,
              }}
            >
              <Maximize className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
