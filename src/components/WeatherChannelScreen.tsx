import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSun,
  Sun,
} from 'lucide-react';
import type { AppLanguage, ReceiverSkin, Weather3Config } from '../types/iptv';
import { DEFAULT_WEATHER3_CONFIG } from '../constants/themes';
import {
  PRESET_CITIES,
  US_PRESET_CITIES,
  WEATHER_LOC_EVENT,
  detectGpsWeatherLocation,
  fetchActiveSevereWeatherAlerts,
  getMoonAlmanac,
  formatIsoLocalTime,
  isLikelyUsLocation,
  loadSavedWeatherLocation,
  saveWeatherLocation,
  type SevereWeatherAlert,
  type WeatherLocation,
} from '../utils/weatherAstronomy';
import {
  createTranslator,
  translateMonth,
  translateMoonNoRiseSet,
  translateMoonPhaseName,
  translateWeatherCode,
  translateWeatherTrivia,
  translateWeekday,
} from '../i18n/translations';

interface WeatherData {
  fetchedAt: number;
  utcOffsetSeconds: number;
  tempC: number;
  dewpointC: number;
  humidity: number;
  visibilityM: number;
  windKmh: number;
  windDirDeg: number;
  pressureHpa: number;
  cloudCover: number;
  weatherCode: number;
  isDay: boolean;
  daily: Array<{
    dateStr: string;
    dayLabel: string;
    code: number;
    minC: number;
    maxC: number;
    precipProb: number;
  }>;
  almanac: {
    todayRise: string;
    todaySet: string;
    tomorrowRise: string;
    tomorrowSet: string;
  };
  nwsStationName?: string;
  nwsPeriods?: Array<{
    name: string;
    shortForecast: string;
    detailedForecast: string;
    tempF: number;
    isDaytime: boolean;
  }>;
}

type WeatherPage = 'current' | 'extended' | 'almanac' | 'nws_local';

const STAGE_W = 640;
const STAGE_H = 480;
const PAGE_DURATION_MS = 15000;



function compassDirection16(deg: number): string {
  const dirs = [
    'N',
    'NNE',
    'NE',
    'ENE',
    'E',
    'ESE',
    'SE',
    'SSE',
    'S',
    'SSW',
    'SW',
    'WSW',
    'W',
    'WNW',
    'NW',
    'NNW',
  ];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

function formatClockBySetting(ms: number, timeFormat: '12h' | '24h'): string {
  const d = new Date(ms);
  const h24 = d.getHours();
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  if (timeFormat === '24h') {
    return `${String(h24).padStart(2, '0')}:${mm}:${ss}`;
  }
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const hh = String(h12).padStart(2, '0');
  return `${hh}:${mm}:${ss} ${ampm}`;
}

function formatCalendarTop(ms: number, lang: AppLanguage = 'en'): string {
  const d = new Date(ms);
  const weekday = translateWeekday(d, lang, 'short').toUpperCase();
  const month = translateMonth(d, lang, 'short').toUpperCase();
  const day = String(d.getDate()).padStart(2, '0');
  return `${weekday} ${month} ${day}`;
}

function WeatherGlyph({
  code,
  className = 'w-12 h-12',
}: {
  code: number;
  className?: string;
}) {
  if (code >= 95) return <CloudLightning className={`${className} text-yellow-300`} />;
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return <CloudRain className={`${className} text-sky-300`} />;
  }
  if (code === 1 || code === 2) return <CloudSun className={`${className} text-yellow-200`} />;
  if (code === 3 || code === 45 || code === 48) {
    return <Cloud className={`${className} text-slate-200`} />;
  }
  return <Sun className={`${className} text-yellow-300`} />;
}

function MoonPhaseGlyph({
  phaseFraction,
  className = 'w-14 h-14',
}: {
  phaseFraction: number;
  className?: string;
}) {
  const p = ((phaseFraction % 1) + 1) % 1;
  const r = 24;
  const cx = 32;
  const cy = 32;
  const topY = cy - r;
  const botY = cy + r;
  const rx = Math.max(0.1, Math.abs(Math.cos(p * 2 * Math.PI)) * r);

  let litPath = '';
  if (p >= 0.47 && p <= 0.53) {
    // Full Moon
    litPath = `M ${cx} ${topY} A ${r} ${r} 0 1 1 ${cx} ${botY} A ${r} ${r} 0 1 1 ${cx} ${topY} Z`;
  } else if (p < 0.03 || p > 0.97) {
    // New Moon
    litPath = '';
  } else if (p < 0.5) {
    // Waxing: right side illuminated
    const sweepTerm = p < 0.25 ? 0 : 1;
    litPath = `M ${cx} ${topY} A ${r} ${r} 0 0 1 ${cx} ${botY} A ${rx} ${r} 0 0 ${sweepTerm} ${cx} ${topY} Z`;
  } else {
    // Waning: left side illuminated
    const sweepTerm = p > 0.75 ? 1 : 0;
    litPath = `M ${cx} ${topY} A ${r} ${r} 0 0 0 ${cx} ${botY} A ${rx} ${r} 0 0 ${sweepTerm} ${cx} ${topY} Z`;
  }

  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="#0B1638"
        stroke="#93C5FD"
        strokeWidth="2"
      />
      {litPath && <path d={litPath} fill="#FDE047" />}
    </svg>
  );
}

interface WeatherChannelScreenProps {
  skin: ReceiverSkin;
  nowMs: number;
  weatherConfig?: Weather3Config;
  language?: AppLanguage;
  onUpdateWeatherConfig?: (patch: Partial<Weather3Config>) => void;
}

export const WeatherChannelScreen: React.FC<WeatherChannelScreenProps> = ({
  nowMs,
  weatherConfig = DEFAULT_WEATHER3_CONFIG,
  language = 'en',
}) => {
  const tr = createTranslator(language);
  const outerRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState({ w: STAGE_W, h: STAGE_H });
  const [location, setLocation] = useState<WeatherLocation>(() =>
    loadSavedWeatherLocation()
  );
  const [page, setPage] = useState<WeatherPage>('current');
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [nwsAlerts, setNwsAlerts] = useState<SevereWeatherAlert[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const unit = weatherConfig.temperatureUnit;
  const timeFormat = weatherConfig.timeFormat;
  const isWs4000Plus = weatherConfig.useWeatherStar4000Plus;

  const activeLocation = useMemo(() => {
    if (isWs4000Plus && !isLikelyUsLocation(location)) {
      return US_PRESET_CITIES[0];
    }
    return location;
  }, [isWs4000Plus, location]);

  // Listen to shared location updates from Settings / GPS
  useEffect(() => {
    const onLocEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<WeatherLocation>).detail;
      if (detail) setLocation(detail);
    };
    window.addEventListener(WEATHER_LOC_EVENT, onLocEvent);
    return () => window.removeEventListener(WEATHER_LOC_EVENT, onLocEvent);
  }, []);

  // Auto-detect GPS when "Use My Location" is enabled
  useEffect(() => {
    if (!weatherConfig.useMyLocation) return;
    let cancelled = false;
    detectGpsWeatherLocation()
      .then((gpsLoc) => {
        if (cancelled) return;
        setLocation(gpsLoc);
        saveWeatherLocation(gpsLoc);
      })
      .catch(() => {
        // Keep last known station silently
      });
    return () => {
      cancelled = true;
    };
  }, [weatherConfig.useMyLocation]);

  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const sync = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ w: rect.width, h: rect.height });
      }
    };
    sync();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(sync);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  const convertTemp = (c: number) =>
    unit === 'F' ? Math.round((c * 9) / 5 + 32) : Math.round(c);

  const fmtTempWithUnit = (c: number) => `${convertTemp(c)}°${unit}`;
  const fmtTempDeg = (c: number) => `${convertTemp(c)}°`;

  const fmtVisibility = (meters: number) => {
    if (unit === 'F') {
      const miles = Math.max(0.1, meters / 1609.344);
      return `${miles >= 10 ? Math.round(miles) : miles.toFixed(1)} mi`;
    }
    const km = Math.max(0.1, meters / 1000);
    return `${km >= 10 ? Math.round(km) : km.toFixed(1)} km`;
  };

  const fmtWindSpeedValue = (kmh: number) => {
    if (unit === 'F') {
      return Math.round(kmh * 0.621371);
    }
    return Math.round(kmh);
  };

  const fmtPressure = (hpa: number) => {
    if (unit === 'F') {
      return `${(hpa * 0.02953).toFixed(2)} in`;
    }
    return `${Math.round(hpa)} hPa`;
  };

  const fetchWeather = useCallback(
    async (loc: WeatherLocation, plusMode: boolean, fmtTime: '12h' | '24h') => {
      setIsLoading(true);
      try {
        const apiUrl = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat.toFixed(
          4
        )}&longitude=${loc.lon.toFixed(
          4
        )}&current=temperature_2m,relative_humidity_2m,dew_point_2m,visibility,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,cloud_cover,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=auto&forecast_days=4`;

        const resp = await fetch(apiUrl);
        if (!resp.ok) throw new Error(`Weather feed HTTP ${resp.status}`);
        const json = (await resp.json()) as {
          utc_offset_seconds?: number;
          current?: {
            temperature_2m: number;
            relative_humidity_2m: number;
            dew_point_2m?: number;
            visibility?: number;
            weather_code: number;
            surface_pressure: number;
            wind_speed_10m: number;
            wind_direction_10m: number;
            cloud_cover?: number;
            is_day: number;
          };
          daily?: {
            time: string[];
            weather_code: number[];
            temperature_2m_max: number[];
            temperature_2m_min: number[];
            precipitation_probability_max: number[];
            sunrise?: string[];
            sunset?: string[];
          };
        };

        if (!json.current) throw new Error('Incomplete weather telemetry.');

        const dailyDates = json.daily?.time || [];
        const extendedIndices = dailyDates.length >= 4 ? [1, 2, 3] : [0, 1, 2];
        const daily = extendedIndices
          .filter((idx) => idx < dailyDates.length)
          .map((idx) => {
            const dateStr = dailyDates[idx];
            const d = new Date(`${dateStr}T12:00:00`);
            const dayLabel = d.toLocaleDateString('en-US', { weekday: 'long' });
            return {
              dateStr,
              dayLabel,
              code: json.daily?.weather_code[idx] ?? 0,
              minC: json.daily?.temperature_2m_min[idx] ?? json.current!.temperature_2m - 4,
              maxC: json.daily?.temperature_2m_max[idx] ?? json.current!.temperature_2m + 4,
              precipProb: json.daily?.precipitation_probability_max[idx] ?? 0,
            };
          });

        const estimatedDewpointC =
          typeof json.current.dew_point_2m === 'number'
            ? json.current.dew_point_2m
            : json.current.temperature_2m - (100 - json.current.relative_humidity_2m) / 5;

        let nwsStationName: string | undefined;
        let nwsPeriods: WeatherData['nwsPeriods'];

        if (plusMode && isLikelyUsLocation(loc)) {
          try {
            const ptResp = await fetch(
              `https://api.weather.gov/points/${loc.lat.toFixed(4)},${loc.lon.toFixed(4)}`,
              { headers: { Accept: 'application/geo+json' } }
            );
            if (ptResp.ok) {
              const ptJson = (await ptResp.json()) as {
                properties?: {
                  forecast?: string;
                  relativeLocation?: {
                    properties?: { city?: string; state?: string };
                  };
                };
              };
              const rel = ptJson.properties?.relativeLocation?.properties;
              if (rel?.city && rel?.state) {
                nwsStationName = `${rel.city}, ${rel.state}`;
              }
              const fcUrl = ptJson.properties?.forecast;
              if (fcUrl) {
                const fcResp = await fetch(fcUrl, {
                  headers: { Accept: 'application/geo+json' },
                });
                if (fcResp.ok) {
                  const fcJson = (await fcResp.json()) as {
                    properties?: {
                      periods?: Array<{
                        name?: string;
                        shortForecast?: string;
                        detailedForecast?: string;
                        temperature?: number;
                        isDaytime?: boolean;
                      }>;
                    };
                  };
                  nwsPeriods = (fcJson.properties?.periods || [])
                    .slice(0, 3)
                    .map((p) => ({
                      name: p.name || 'Period',
                      shortForecast: p.shortForecast || 'Fair',
                      detailedForecast: p.detailedForecast || p.shortForecast || '',
                      tempF: typeof p.temperature === 'number' ? p.temperature : 70,
                      isDaytime: p.isDaytime !== false,
                    }));
                }
              }
            }
          } catch {
            // Keep Open-Meteo data if NWS points endpoint is temporarily unavailable
          }
        }

        const alerts = await fetchActiveSevereWeatherAlerts(loc);
        setNwsAlerts(alerts);

        setWeather({
          fetchedAt: Date.now(),
          utcOffsetSeconds: json.utc_offset_seconds ?? 0,
          tempC: json.current.temperature_2m,
          dewpointC: estimatedDewpointC,
          humidity: json.current.relative_humidity_2m,
          visibilityM: json.current.visibility ?? 10000,
          windKmh: json.current.wind_speed_10m,
          windDirDeg: json.current.wind_direction_10m,
          pressureHpa: json.current.surface_pressure,
          cloudCover: json.current.cloud_cover ?? 0,
          weatherCode: json.current.weather_code,
          isDay: json.current.is_day === 1,
          daily,
          almanac: {
            todayRise: formatIsoLocalTime(json.daily?.sunrise?.[0], fmtTime),
            todaySet: formatIsoLocalTime(json.daily?.sunset?.[0], fmtTime),
            tomorrowRise: formatIsoLocalTime(json.daily?.sunrise?.[1], fmtTime),
            tomorrowSet: formatIsoLocalTime(json.daily?.sunset?.[1], fmtTime),
          },
          nwsStationName,
          nwsPeriods,
        });
      } catch {
        // Keep previously loaded telemetry on transient error
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    fetchWeather(activeLocation, isWs4000Plus, timeFormat);
  }, [activeLocation, isWs4000Plus, timeFormat, fetchWeather]);

  // Automatic 15-second rotation across broadcast pages
  useEffect(() => {
    const order: WeatherPage[] = isWs4000Plus
      ? ['current', 'nws_local', 'extended', 'almanac']
      : ['current', 'extended', 'almanac'];
    const timer = window.setInterval(() => {
      setPage((prev) => {
        const idx = order.indexOf(prev);
        return order[(idx + 1) % order.length];
      });
    }, PAGE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [isWs4000Plus]);

  // Ensure page falls back if 4000+ is turned off while on nws_local
  useEffect(() => {
    if (!isWs4000Plus && page === 'nws_local') {
      setPage('current');
    }
  }, [isWs4000Plus, page]);

  const moonAlmanac = useMemo(
    () =>
      getMoonAlmanac(
        nowMs,
        activeLocation.lat,
        activeLocation.lon,
        weather?.utcOffsetSeconds ?? 0,
        timeFormat
      ),
    [nowMs, activeLocation.lat, activeLocation.lon, weather?.utcOffsetSeconds, timeFormat]
  );

  const timeStr = formatClockBySetting(nowMs, timeFormat);
  const calendarStr = formatCalendarTop(nowMs, language);
  const triviaIdx = Math.floor(nowMs / 45000) % 3;

  const tickerDescription =
    nwsAlerts.length > 0
      ? tr('weather.alertPrefix', {
          event: nwsAlerts[0].event,
          headline: nwsAlerts[0].headline,
        })
      : translateWeatherTrivia(triviaIdx, language);

  const tickerSegment = weather
    ? tr('weather.tickerSegment', {
        vis: fmtVisibility(weather.visibilityM),
        dew: fmtTempWithUnit(weather.dewpointC),
        hum: weather.humidity,
        dir: compassDirection16(weather.windDirDeg),
        wind: fmtWindSpeedValue(weather.windKmh),
        desc: tickerDescription,
      })
    : tr('weather.tickerEmpty', {
        desc: translateWeatherTrivia(0, language),
      });

  const scaleX = stageSize.w / STAGE_W;
  const scaleY = stageSize.h / STAGE_H;

  const stageBackground = isWs4000Plus
    ? 'linear-gradient(180deg, #0D2F8B 0%, #10328C 52%, #07194E 100%)'
    : 'linear-gradient(180deg, #9f6831 0%, #39223f 25%, #603e41 50%, #7f523e 75%, #a76c32 100%)';
  const headerBackground = isWs4000Plus
    ? 'linear-gradient(90deg, #7C2D12 0%, #EA580C 48%, #9A3412 100%)'
    : '#1e1450';
  const accentBorder = '#FACC15';
  const accentText = '#FDE047';
  const secondaryText = '#BAE6FD';
  const primaryText = '#FFFFFF';
  const cardBg = isWs4000Plus
    ? 'rgba(8, 26, 82, 0.88)'
    : 'linear-gradient(180deg, #847efb 0%, #0306ce 100%)';
  const cardBorder = 'rgba(125, 211, 252, 0.45)';
  const rowDivider = 'rgba(56, 189, 248, 0.25)';
  const footerBg = isWs4000Plus ? '#9A3412' : '#2b386c';
  const badgeBackground = isWs4000Plus
    ? 'linear-gradient(180deg, #C2410C 0%, #1D4ED8 100%)'
    : 'linear-gradient(180deg, #1E64D8 0%, #0E3B94 100%)';

  return (
    <div
      ref={outerRef}
      className="font-star4 absolute inset-0 overflow-hidden select-none pointer-events-none"
      style={
        {
          background: stageBackground,
          color: primaryText,
          fontFamily: '"Star4000", "VT323", monospace',
          '--font-pixel': '"Star4000", "VT323", monospace',
          '--font-osd': '"Star4000", "VT323", monospace',
          '--font-data': '"Star4000", "VT323", monospace',
        } as React.CSSProperties
      }
    >
      <div
        className="absolute top-0 left-0 flex flex-col justify-between overflow-hidden"
        style={{
          width: `${STAGE_W}px`,
          height: `${STAGE_H}px`,
          transform: `scale(${scaleX}, ${scaleY})`,
          transformOrigin: 'top left',
        }}
      >
        {/* Adjusted WeatherSTAR Top Bar */}
        <header
          className="h-[64px] px-4 border-b-[3px] grid grid-cols-12 items-center shrink-0"
          style={{
            background: headerBackground,
            borderColor: accentBorder,
          }}
        >
          {/* Left: Live Clock + Live Calendar in STAR 4 Small */}
          <div
            className="col-span-4 font-star4-small flex flex-col justify-center leading-none min-w-0"
            style={{
              fontFamily: '"Star4000Small", "Share Tech Mono", monospace',
              textShadow: '2px 2px 0 rgba(0, 0, 0, 0.85)',
            }}
          >
            <div
              className="text-[16px] tracking-wide tabular-nums whitespace-nowrap"
              style={{ color: primaryText }}
            >
              {timeStr}
            </div>
            <div
              className="text-[14px] tracking-wider tabular-nums whitespace-nowrap mt-1"
              style={{ color: secondaryText }}
            >
              {calendarStr}
            </div>
          </div>

          {/* Center: Section Title */}
          <div
            className="col-span-5 flex flex-col items-center justify-center text-center leading-none"
            style={{
              color: accentText,
              textShadow: '2px 2px 0 rgba(0, 0, 0, 0.92)',
            }}
          >
            {page === 'current' && (
              <>
                <span className="text-[22px] leading-[1.02]">{tr('weather.titleCurrent1')}</span>
                <span className="text-[22px] leading-[1.02]">{tr('weather.titleCurrent2')}</span>
              </>
            )}
            {page === 'nws_local' && (
              <>
                <span className="text-[22px] leading-[1.02]">{tr('weather.titleLocal1')}</span>
                <span className="text-[22px] leading-[1.02]">{tr('weather.titleLocal2')}</span>
              </>
            )}
            {page === 'extended' && (
              <>
                <span className="text-[22px] leading-[1.02]">{tr('weather.titleExtended1')}</span>
                <span className="text-[22px] leading-[1.02]">{tr('weather.titleExtended2')}</span>
              </>
            )}
            {page === 'almanac' && (
              <span className="text-[26px] leading-none">{tr('weather.titleAlmanac')}</span>
            )}
          </div>

          {/* Right: Retro Weather 44cast / WeatherSTAR 4000+ Broadcast Icon */}
          <div className="col-span-3 flex items-center justify-end">
            {isWs4000Plus ? (
              <div
                className="w-[62px] h-[46px] border-2 flex flex-col items-center justify-center shadow-md"
                style={{
                  background: badgeBackground,
                  borderColor: primaryText,
                  boxShadow: '2px 2px 0 rgba(0, 0, 0, 0.65)',
                }}
              >
                <span
                  className="text-[10px] leading-none tracking-wider"
                  style={{ color: primaryText }}
                >
                  STAR
                </span>
                <span
                  className="text-[13px] leading-none my-0.5"
                  style={{ color: accentText }}
                >
                  4000+
                </span>
                <span
                  className="text-[8px] leading-none"
                  style={{ color: secondaryText }}
                >
                  US NWS
                </span>
              </div>
            ) : (
              <div
                className="w-[48px] h-[48px] border-2 overflow-hidden shrink-0"
                style={{
                  backgroundColor: '#004E9A',
                  borderColor: primaryText,
                  boxShadow: '2px 2px 0 rgba(0, 0, 0, 0.65)',
                }}
              >
                <img
                  src="/assets/aistudio/images_2_1b79de7d.png"
                  alt="Retro Weather 44cast"
                  className="w-full h-full object-contain block"
                />
              </div>
            )}
          </div>
        </header>

        {/* Main Broadcast Stage (382px height) */}
        <main className="relative flex-1 px-5 py-3 flex flex-col justify-center overflow-hidden">
          {isLoading && !weather ? (
            <div
              className="h-full flex items-center justify-center text-[24px] text-center"
              style={{
                color: accentText,
                textShadow: '2px 2px 0 rgba(0,0,0,0.9)',
              }}
            >
              {isWs4000Plus
                ? tr('weather.acquiringPlus')
                : tr('weather.acquiringBase')}
            </div>
          ) : weather && page === 'current' ? (
            <div
              className="w-full h-full grid grid-cols-12 gap-4 items-stretch"
              style={{ textShadow: '2px 2px 0 rgba(0, 0, 0, 0.85)' }}
            >
              {/* Left Side: Temp -> Condition + Icon below -> Wind */}
              <div
                className="col-span-6 border-2 px-4 py-3.5 flex flex-col items-center justify-between text-center"
                style={{ background: cardBg, borderColor: cardBorder }}
              >
                <div
                  className="text-[52px] leading-none tabular-nums"
                  style={{ color: accentText }}
                >
                  {fmtTempWithUnit(weather.tempC)}
                </div>

                <div className="flex flex-col items-center justify-center gap-2 my-1">
                  <div
                    className="text-[25px] leading-tight"
                    style={{ color: primaryText }}
                  >
                    {translateWeatherCode(weather.weatherCode, weather.isDay, language)}
                  </div>
                  <WeatherGlyph code={weather.weatherCode} className="w-[74px] h-[74px]" />
                </div>

                <div
                  className="text-[24px] leading-none tabular-nums"
                  style={{ color: secondaryText }}
                >
                  {tr('weather.wind')} {compassDirection16(weather.windDirDeg)}{' '}
                  {fmtWindSpeedValue(weather.windKmh)}
                </div>
              </div>

              {/* Right Side: City -> Humidity, Dewpoint, Visibility, Pressure */}
              <div
                className="col-span-6 border-2 px-5 py-3.5 flex flex-col justify-between"
                style={{ background: cardBg, borderColor: cardBorder }}
              >
                <div>
                  <div
                    className="text-left text-[32px] leading-tight truncate w-full"
                    style={{ color: accentText }}
                  >
                    {weather.nwsStationName || activeLocation.name}
                  </div>
                  {isWs4000Plus && nwsAlerts.length > 0 && (
                    <div className="mt-1 px-2 py-0.5 bg-red-700/90 border border-yellow-300 text-[13px] text-yellow-200 flex items-center gap-1.5 truncate">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{nwsAlerts[0].event}</span>
                    </div>
                  )}
                </div>

                <div className="space-y-3 text-[23px] leading-snug tabular-nums">
                  <div
                    className="flex items-center justify-between border-b pb-1"
                    style={{ borderColor: rowDivider }}
                  >
                    <span style={{ color: secondaryText }}>{tr('weather.humidity')}</span>
                    <span style={{ color: primaryText }}>{weather.humidity}%</span>
                  </div>
                  <div
                    className="flex items-center justify-between border-b pb-1"
                    style={{ borderColor: rowDivider }}
                  >
                    <span style={{ color: secondaryText }}>{tr('weather.dewpoint')}</span>
                    <span style={{ color: primaryText }}>
                      {fmtTempWithUnit(weather.dewpointC)}
                    </span>
                  </div>
                  <div
                    className="flex items-center justify-between border-b pb-1"
                    style={{ borderColor: rowDivider }}
                  >
                    <span style={{ color: secondaryText }}>{tr('weather.visibility')}</span>
                    <span style={{ color: primaryText }}>
                      {fmtVisibility(weather.visibilityM)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span style={{ color: secondaryText }}>{tr('weather.pressure')}</span>
                    <span style={{ color: primaryText }}>
                      {fmtPressure(weather.pressureHpa)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : weather && page === 'nws_local' ? (
            <div
              className="w-full h-full border-2 px-5 py-3 flex flex-col justify-between"
              style={{
                background: cardBg,
                borderColor: cardBorder,
                textShadow: '2px 2px 0 rgba(0, 0, 0, 0.85)',
              }}
            >
              <div
                className="flex items-center justify-between border-b pb-1.5"
                style={{ borderColor: rowDivider }}
              >
                <span className="text-[22px] truncate" style={{ color: accentText }}>
                  {weather.nwsStationName || activeLocation.name} · {tr('weather.nwsOutlook')}
                </span>
                <span className="text-[14px]" style={{ color: secondaryText }}>
                  WS 4000+
                </span>
              </div>
              <div className="flex-1 flex flex-col justify-evenly py-1">
                {(weather.nwsPeriods && weather.nwsPeriods.length > 0
                  ? weather.nwsPeriods
                  : weather.daily.slice(0, 3).map((d) => {
                      const localizedDay = translateWeekday(
                        new Date(`${d.dateStr}T12:00:00`),
                        language,
                        'long'
                      );
                      const cond = translateWeatherCode(d.code, true, language);
                      return {
                        name: localizedDay,
                        shortForecast: cond,
                        detailedForecast: tr('weather.detailedFallback', {
                          cond,
                          high: fmtTempWithUnit(d.maxC),
                          low: fmtTempWithUnit(d.minC),
                          prob: d.precipProb,
                        }),
                        tempF: Math.round((d.maxC * 9) / 5 + 32),
                        isDaytime: true,
                      };
                    })
                ).map((period) => {
                  const tempC = ((period.tempF - 32) * 5) / 9;
                  return (
                    <div
                      key={period.name}
                      className="border-b last:border-b-0 py-1.5"
                      style={{ borderColor: rowDivider }}
                    >
                      <div className="flex items-center justify-between gap-2 text-[20px]">
                        <span style={{ color: accentText }}>{period.name}</span>
                        <span className="tabular-nums" style={{ color: secondaryText }}>
                          {unit === 'F'
                            ? `${period.tempF}°F`
                            : fmtTempWithUnit(tempC)}
                        </span>
                      </div>
                      <p
                        className="text-[16px] leading-snug line-clamp-2"
                        style={{ color: primaryText }}
                      >
                        {period.detailedForecast}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : weather && page === 'extended' ? (
            <div
              className="w-full h-full grid grid-cols-3 gap-4 items-stretch"
              style={{ textShadow: '2px 2px 0 rgba(0, 0, 0, 0.85)' }}
            >
              {weather.daily.slice(0, 3).map((day) => {
                const localizedDay = translateWeekday(
                  new Date(`${day.dateStr}T12:00:00`),
                  language,
                  'long'
                );
                return (
                  <div
                    key={day.dateStr || day.dayLabel}
                    className="border-2 px-3 py-3.5 flex flex-col items-center justify-between text-center"
                    style={{ background: cardBg, borderColor: cardBorder }}
                  >
                    {/* Day Name */}
                    <div
                      className="text-[25px] leading-none truncate w-full"
                      style={{ color: accentText }}
                    >
                      {localizedDay}
                    </div>

                    {/* Weather Icon below Day */}
                    <WeatherGlyph code={day.code} className="w-[62px] h-[62px] my-1" />

                    {/* Type of Weather below Icon + Chance of Rain below Type */}
                    <div className="space-y-1">
                      <div
                        className="text-[20px] leading-tight"
                        style={{ color: primaryText }}
                      >
                        {translateWeatherCode(day.code, true, language)}
                      </div>
                      <div
                        className="text-[19px] leading-tight tabular-nums"
                        style={{ color: secondaryText }}
                      >
                        {tr('weather.rainProb', { prob: day.precipProb })}
                      </div>
                    </div>

                    {/* High and Low Temperatures */}
                    <div
                      className="w-full pt-2 border-t flex items-center justify-around tabular-nums"
                      style={{ borderColor: rowDivider }}
                    >
                      <span
                        className="text-[24px] leading-none"
                        style={{ color: accentText }}
                      >
                        {tr('weather.hi', { temp: fmtTempDeg(day.maxC) })}
                      </span>
                      <span
                        className="text-[24px] leading-none"
                        style={{ color: '#D8B4FE' }}
                      >
                        {tr('weather.lo', { temp: fmtTempDeg(day.minC) })}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : weather && page === 'almanac' ? (
            <div
              className="w-full h-full border-2 px-6 py-3.5 flex flex-col justify-between"
              style={{
                background: cardBg,
                borderColor: cardBorder,
                textShadow: '2px 2px 0 rgba(0, 0, 0, 0.88)',
              }}
            >
              {/* SUN Section */}
              <div className="grid grid-cols-3 gap-y-2 items-center text-[24px] leading-none">
                <div
                  className="border-b pb-1.5"
                  style={{ color: accentText, borderColor: rowDivider }}
                >
                  {tr('weather.sun')}
                </div>
                <div
                  className="text-center border-b pb-1.5"
                  style={{ color: secondaryText, borderColor: rowDivider }}
                >
                  {tr('weather.rise')}
                </div>
                <div
                  className="text-center border-b pb-1.5"
                  style={{ color: secondaryText, borderColor: rowDivider }}
                >
                  {tr('weather.set')}
                </div>

                <div
                  className="border-b pb-1.5"
                  style={{ color: accentText, borderColor: rowDivider }}
                >
                  {tr('weather.today')}
                </div>
                <div
                  className="text-center tabular-nums border-b pb-1.5"
                  style={{ color: primaryText, borderColor: rowDivider }}
                >
                  {weather.almanac.todayRise}
                </div>
                <div
                  className="text-center tabular-nums border-b pb-1.5"
                  style={{ color: primaryText, borderColor: rowDivider }}
                >
                  {weather.almanac.todaySet}
                </div>

                <div style={{ color: accentText }}>{tr('weather.tomorrow')}</div>
                <div className="text-center tabular-nums" style={{ color: primaryText }}>
                  {weather.almanac.tomorrowRise}
                </div>
                <div className="text-center tabular-nums" style={{ color: primaryText }}>
                  {weather.almanac.tomorrowSet}
                </div>
              </div>

              {/* Divider */}
              <div className="border-t-2 my-2" style={{ borderColor: cardBorder }} />

              {/* MOON Section */}
              <div className="flex-1 flex flex-col justify-between">
                <div className="text-[24px] leading-none" style={{ color: accentText }}>
                  {tr('weather.moon')}
                </div>

                <div className="flex items-center justify-between gap-4 my-auto pt-1">
                  {/* Left: Moon Type Icon + Type of Moon + Illumination % below */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    <MoonPhaseGlyph
                      phaseFraction={moonAlmanac.phaseFraction}
                      className="w-[62px] h-[62px] shrink-0"
                    />
                    <div className="min-w-0 space-y-1">
                      <div
                        className="text-[23px] leading-tight truncate"
                        style={{ color: accentText }}
                      >
                        {translateMoonPhaseName(moonAlmanac.phaseName, language)}
                      </div>
                      <div
                        className="text-[20px] leading-tight tabular-nums"
                        style={{ color: secondaryText }}
                      >
                        {tr('weather.illumination', { pct: moonAlmanac.illuminationPct })}
                      </div>
                    </div>
                  </div>

                  {/* Right: Moonrise & Moonset */}
                  <div
                    className="text-right space-y-1.5 shrink-0 tabular-nums"
                    style={{ color: primaryText }}
                  >
                    <div className="text-[21px] leading-tight">
                      {tr('weather.moonrise', {
                        val: translateMoonNoRiseSet(moonAlmanac.moonrise, language),
                      })}
                    </div>
                    <div className="text-[21px] leading-tight">
                      {tr('weather.moonset', {
                        val: translateMoonNoRiseSet(moonAlmanac.moonset, language),
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </main>

        {/* Adjusted WeatherSTAR Bottom Bar Scrolling Ticker */}
        <footer
          className="h-[34px] border-t-[3px] flex items-center overflow-hidden shrink-0"
          style={{
            backgroundColor: footerBg,
            borderColor: accentBorder,
          }}
        >
          <div className="w-full overflow-hidden whitespace-nowrap flex items-center">
            <div
              className="weather-ticker-track text-[17px] leading-none"
              style={{
                color: primaryText,
                textShadow: '2px 2px 0 rgba(0, 0, 0, 0.9)',
              }}
            >
              <span className="pr-14">{tickerSegment}</span>
              <span className="pr-14" aria-hidden="true">
                {tickerSegment}
              </span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
