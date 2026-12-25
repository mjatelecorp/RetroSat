export interface WeatherLocation {
  name: string;
  region?: string;
  lat: number;
  lon: number;
  isGps?: boolean;
  countryCode?: string;
  detectedAt?: number;
}

export interface MoonAlmanacInfo {
  phaseName: string;
  illuminationPct: number;
  phaseFraction: number; // 0..1 (0 = new, 0.25 = first quarter, 0.5 = full, 0.75 = last quarter)
  moonrise: string;
  moonset: string;
}

export interface SevereWeatherAlert {
  id: string;
  event: string;
  headline: string;
  severity: 'Extreme' | 'Severe' | 'Moderate';
  source: 'NWS' | 'METEO';
}

export const STORAGE_WEATHER_LOC = 'retrosat_weather_loc_v1';
export const WEATHER_LOC_EVENT = 'retrosat-weather-loc-updated';

export const PRESET_CITIES: WeatherLocation[] = [
  { name: 'Manila', region: 'NCR, PH', lat: 14.5995, lon: 120.9842, countryCode: 'PH' },
  { name: 'New York', region: 'NY, USA', lat: 40.7128, lon: -74.006, countryCode: 'US' },
  { name: 'Los Angeles', region: 'CA, USA', lat: 34.0522, lon: -118.2437, countryCode: 'US' },
  { name: 'Chicago', region: 'IL, USA', lat: 41.8781, lon: -87.6298, countryCode: 'US' },
  { name: 'Tokyo', region: 'JP', lat: 35.6762, lon: 139.6503, countryCode: 'JP' },
  { name: 'London', region: 'UK', lat: 51.5072, lon: -0.1276, countryCode: 'GB' },
];

export const US_PRESET_CITIES: WeatherLocation[] = [
  { name: 'New York', region: 'NY, USA', lat: 40.7128, lon: -74.006, countryCode: 'US' },
  { name: 'Los Angeles', region: 'CA, USA', lat: 34.0522, lon: -118.2437, countryCode: 'US' },
  { name: 'Chicago', region: 'IL, USA', lat: 41.8781, lon: -87.6298, countryCode: 'US' },
  { name: 'Miami', region: 'FL, USA', lat: 25.7617, lon: -80.1918, countryCode: 'US' },
  { name: 'Dallas', region: 'TX, USA', lat: 32.7767, lon: -96.797, countryCode: 'US' },
  { name: 'Seattle', region: 'WA, USA', lat: 47.6062, lon: -122.3321, countryCode: 'US' },
];

export function isLikelyUsLocation(loc: WeatherLocation): boolean {
  if (loc.countryCode) {
    return loc.countryCode.toUpperCase() === 'US';
  }
  if (loc.region && /\b(US|USA)\b/i.test(loc.region)) {
    return true;
  }
  // Rough US bounding box fallback (CONUS + Alaska + Hawaii)
  const inConus = loc.lat >= 24.3 && loc.lat <= 49.6 && loc.lon >= -125.0 && loc.lon <= -66.8;
  const inAlaska = loc.lat >= 51.0 && loc.lat <= 71.5 && loc.lon >= -179.5 && loc.lon <= -129.0;
  const inHawaii = loc.lat >= 18.8 && loc.lat <= 22.4 && loc.lon >= -160.5 && loc.lon <= -154.5;
  return inConus || inAlaska || inHawaii;
}

export function loadSavedWeatherLocation(): WeatherLocation {
  try {
    const raw = localStorage.getItem(STORAGE_WEATHER_LOC);
    if (raw) return JSON.parse(raw) as WeatherLocation;
  } catch {
    // ignore storage errors
  }
  return PRESET_CITIES[0];
}

export function saveWeatherLocation(loc: WeatherLocation): void {
  try {
    localStorage.setItem(STORAGE_WEATHER_LOC, JSON.stringify(loc));
    window.dispatchEvent(new CustomEvent(WEATHER_LOC_EVENT, { detail: loc }));
  } catch {
    // ignore storage errors
  }
}

async function reverseGeocodeCoords(
  lat: number,
  lon: number
): Promise<{ name: string; region: string; countryCode?: string }> {
  const fallbackName = `Local (${lat.toFixed(2)}, ${lon.toFixed(2)})`;

  // 1. Photon (OpenStreetMap, CORS-enabled, no key required)
  try {
    const resp = await fetch(
      `https://photon.komoot.io/reverse?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}`
    );
    if (resp.ok) {
      const json = (await resp.json()) as {
        features?: Array<{
          properties?: {
            city?: string;
            town?: string;
            village?: string;
            municipality?: string;
            county?: string;
            state?: string;
            countrycode?: string;
            country?: string;
            name?: string;
          };
        }>;
      };
      const props = json.features?.[0]?.properties;
      if (props) {
        const city =
          props.city ||
          props.town ||
          props.village ||
          props.municipality ||
          props.county ||
          props.state;
        const cc = props.countrycode?.toUpperCase();
        if (city) {
          return {
            name: city,
            region: [props.state && props.state !== city ? props.state : '', cc]
              .filter(Boolean)
              .join(', '),
            countryCode: cc,
          };
        }
      }
    }
  } catch {
    // Continue to next geocoder
  }

  // 2. Nominatim fallback
  try {
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(
        5
      )}&lon=${lon.toFixed(5)}&zoom=10`
    );
    if (resp.ok) {
      const json = (await resp.json()) as {
        address?: {
          city?: string;
          town?: string;
          municipality?: string;
          village?: string;
          state_district?: string;
          state?: string;
          country_code?: string;
        };
      };
      const addr = json.address;
      if (addr) {
        const city =
          addr.city ||
          addr.town ||
          addr.municipality ||
          addr.village ||
          addr.state_district ||
          addr.state;
        const cc = addr.country_code?.toUpperCase();
        if (city) {
          return {
            name: city,
            region: [addr.state && addr.state !== city ? addr.state : '', cc]
              .filter(Boolean)
              .join(', '),
            countryCode: cc,
          };
        }
      }
    }
  } catch {
    // Keep coordinate fallback
  }

  return { name: fallbackName, region: 'GPS Coordinates' };
}

async function detectIpWeatherLocationFallback(): Promise<WeatherLocation> {
  // 1. GeoJS client-side IP geolocation (CORS enabled)
  try {
    const resp = await fetch('https://get.geojs.io/v1/ip/geo.json');
    if (resp.ok) {
      const data = (await resp.json()) as {
        city?: string;
        region?: string;
        country_code?: string;
        latitude?: string;
        longitude?: string;
      };
      const lat = Number(data.latitude);
      const lon = Number(data.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        const cc = data.country_code?.toUpperCase();
        const name =
          data.city?.trim() ||
          data.region?.trim() ||
          `Local (${lat.toFixed(2)}, ${lon.toFixed(2)})`;
        return {
          name,
          region: [data.region, cc].filter(Boolean).join(', ') || 'Auto Location',
          lat,
          lon,
          isGps: true,
          countryCode: cc,
          detectedAt: Date.now(),
        };
      }
    }
  } catch {
    // Try secondary IP service
  }

  // 2. ipwho.is fallback
  const resp2 = await fetch('https://ipwho.is/');
  if (resp2.ok) {
    const data2 = (await resp2.json()) as {
      success?: boolean;
      city?: string;
      region?: string;
      country_code?: string;
      latitude?: number;
      longitude?: number;
    };
    if (
      data2.success !== false &&
      typeof data2.latitude === 'number' &&
      typeof data2.longitude === 'number'
    ) {
      const cc = data2.country_code?.toUpperCase();
      return {
        name: data2.city?.trim() || data2.region?.trim() || 'Local Station',
        region: [data2.region, cc].filter(Boolean).join(', ') || 'Auto Location',
        lat: data2.latitude,
        lon: data2.longitude,
        isGps: true,
        countryCode: cc,
        detectedAt: Date.now(),
      };
    }
  }

  throw new Error('Unable to detect device GPS or network location.');
}

function getBrowserPosition(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

const US_STATE_ABBR: Record<string, string> = {
  AL: 'alabama',
  AK: 'alaska',
  AZ: 'arizona',
  AR: 'arkansas',
  CA: 'california',
  CO: 'colorado',
  CT: 'connecticut',
  DE: 'delaware',
  DC: 'district of columbia',
  FL: 'florida',
  GA: 'georgia',
  HI: 'hawaii',
  ID: 'idaho',
  IL: 'illinois',
  IN: 'indiana',
  IA: 'iowa',
  KS: 'kansas',
  KY: 'kentucky',
  LA: 'louisiana',
  ME: 'maine',
  MD: 'maryland',
  MA: 'massachusetts',
  MI: 'michigan',
  MN: 'minnesota',
  MS: 'mississippi',
  MO: 'missouri',
  MT: 'montana',
  NE: 'nebraska',
  NV: 'nevada',
  NH: 'new hampshire',
  NJ: 'new jersey',
  NM: 'new mexico',
  NY: 'new york',
  NC: 'north carolina',
  ND: 'north dakota',
  OH: 'ohio',
  OK: 'oklahoma',
  OR: 'oregon',
  PA: 'pennsylvania',
  RI: 'rhode island',
  SC: 'south carolina',
  SD: 'south dakota',
  TN: 'tennessee',
  TX: 'texas',
  UT: 'utah',
  VT: 'vermont',
  VA: 'virginia',
  WA: 'washington',
  WV: 'west virginia',
  WI: 'wisconsin',
  WY: 'wyoming',
};

export async function searchWeatherLocationByQuery(
  rawQuery: string,
  usOnly = false
): Promise<WeatherLocation> {
  const query = rawQuery.trim();
  if (!query) {
    throw new Error('Enter a city name or zip code.');
  }

  // 1. Direct US 5-digit ZIP code lookup (e.g. "10001")
  const usZipMatch = /^(\d{5})(?:-\d{4})?$/.exec(query);
  if (usZipMatch) {
    const zip5 = usZipMatch[1];
    try {
      const resp = await fetch(`https://api.zippopotam.us/us/${zip5}`);
      if (resp.ok) {
        const data = (await resp.json()) as {
          'country abbreviation'?: string;
          places?: Array<{
            'place name'?: string;
            state?: string;
            'state abbreviation'?: string;
            latitude?: string;
            longitude?: string;
          }>;
        };
        const place = data.places?.[0];
        const lat = Number(place?.latitude);
        const lon = Number(place?.longitude);
        if (place && Number.isFinite(lat) && Number.isFinite(lon)) {
          const stateLabel = place['state abbreviation'] || place.state;
          return {
            name: place['place name'] || `ZIP ${zip5}`,
            region: [stateLabel, 'US'].filter(Boolean).join(', '),
            lat,
            lon,
            isGps: false,
            countryCode: 'US',
          };
        }
      }
    } catch {
      // Fall through to general geocoder
    }
  }

  // 2. Open-Meteo Geocoding API (handles "Manhattan, NY", cities, and international postcodes)
  try {
    const resp = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        query
      )}&count=10&language=en&format=json`
    );
    if (resp.ok) {
      const json = (await resp.json()) as {
        results?: Array<{
          name: string;
          admin1?: string;
          country_code?: string;
          latitude: number;
          longitude: number;
        }>;
      };
      const allResults = json.results || [];
      const filtered = usOnly
        ? allResults.filter((r) => (r.country_code || '').toUpperCase() === 'US')
        : allResults;

      if (filtered.length > 0) {
        const commaParts = query.split(',').map((s) => s.trim()).filter(Boolean);
        const regionHintRaw = commaParts.length > 1 ? commaParts[commaParts.length - 1] : '';
        const regionHintUpper = regionHintRaw.toUpperCase();
        const regionHintExpanded = US_STATE_ABBR[regionHintUpper] || regionHintRaw.toLowerCase();

        const bestHit =
          (regionHintExpanded
            ? filtered.find((r) => {
                const a1 = (r.admin1 || '').toLowerCase();
                const cc = (r.country_code || '').toUpperCase();
                return (
                  a1 === regionHintExpanded ||
                  a1.includes(regionHintExpanded) ||
                  cc === regionHintUpper
                );
              })
            : undefined) ?? filtered[0];

        return {
          name: bestHit.name,
          region: [bestHit.admin1, bestHit.country_code].filter(Boolean).join(', '),
          lat: bestHit.latitude,
          lon: bestHit.longitude,
          isGps: false,
          countryCode: bestHit.country_code,
        };
      }
    }
  } catch {
    // Fall through to Photon geocoder
  }

  // 3. Photon (OpenStreetMap) fallback
  try {
    const resp = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=5`
    );
    if (resp.ok) {
      const json = (await resp.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: {
            name?: string;
            city?: string;
            town?: string;
            village?: string;
            state?: string;
            countrycode?: string;
          };
        }>;
      };
      const features = json.features || [];
      const hit = usOnly
        ? features.find((f) => (f.properties?.countrycode || '').toUpperCase() === 'US')
        : features[0];
      const coords = hit?.geometry?.coordinates;
      if (hit && coords && Number.isFinite(coords[0]) && Number.isFinite(coords[1])) {
        const props = hit.properties || {};
        const name = props.city || props.town || props.village || props.name || query;
        const cc = props.countrycode?.toUpperCase();
        return {
          name,
          region: [props.state && props.state !== name ? props.state : '', cc]
            .filter(Boolean)
            .join(', '),
          lat: coords[1],
          lon: coords[0],
          isGps: false,
          countryCode: cc,
        };
      }
    }
  } catch {
    // Throw unified error below
  }

  throw new Error(
    usOnly
      ? `No US location found for "${query}".`
      : `No location found for "${query}".`
  );
}

let inFlightGpsPromise: Promise<WeatherLocation> | null = null;

export async function detectGpsWeatherLocation(
  options?: { forceFresh?: boolean }
): Promise<WeatherLocation> {
  if (!options?.forceFresh) {
    const saved = loadSavedWeatherLocation();
    if (
      saved.isGps &&
      typeof saved.detectedAt === 'number' &&
      Date.now() - saved.detectedAt < 5 * 60 * 1000
    ) {
      return saved;
    }
    if (inFlightGpsPromise) {
      return inFlightGpsPromise;
    }
  }

  const run = async (): Promise<WeatherLocation> => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      try {
        let pos: GeolocationPosition;
        try {
          pos = await getBrowserPosition({
            enableHighAccuracy: true,
            timeout: 8000,
            maximumAge: options?.forceFresh ? 0 : 120000,
          });
        } catch (err) {
          const code = (err as GeolocationPositionError | undefined)?.code;
          // Retry with network/coarse accuracy if high-accuracy timed out or failed
          if (code === 2 || code === 3) {
            pos = await getBrowserPosition({
              enableHighAccuracy: false,
              timeout: 8000,
              maximumAge: 300000,
            });
          } else {
            throw err;
          }
        }

        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const resolved = await reverseGeocodeCoords(lat, lon);
        return {
          name: resolved.name,
          region: resolved.region,
          lat,
          lon,
          isGps: true,
          countryCode: resolved.countryCode,
          detectedAt: Date.now(),
        };
      } catch {
        // Fallback to IP-based location when browser GPS is unavailable or blocked by iframe policy
        return detectIpWeatherLocationFallback();
      }
    }

    return detectIpWeatherLocationFallback();
  };

  const promise = run().finally(() => {
    if (inFlightGpsPromise === promise) {
      inFlightGpsPromise = null;
    }
  });
  inFlightGpsPromise = promise;
  return promise;
}

export function formatHourMinuteBySetting(
  hour24: number,
  minute: number,
  timeFormat: '12h' | '24h'
): string {
  const hNorm = ((Math.floor(hour24) % 24) + 24) % 24;
  const mNorm = ((Math.floor(minute) % 60) + 60) % 60;
  const mm = String(mNorm).padStart(2, '0');
  if (timeFormat === '24h') {
    return `${String(hNorm).padStart(2, '0')}:${mm}`;
  }
  const ampm = hNorm >= 12 ? 'PM' : 'AM';
  const h12 = hNorm % 12 === 0 ? 12 : hNorm % 12;
  return `${h12}:${mm} ${ampm}`;
}

export function formatIsoLocalTime(
  iso: string | undefined,
  timeFormat: '12h' | '24h'
): string {
  if (!iso) return timeFormat === '24h' ? '--:--' : '--:-- --';
  const match = iso.match(/T(\d{2}):(\d{2})/);
  if (!match) return timeFormat === '24h' ? '--:--' : '--:-- --';
  return formatHourMinuteBySetting(
    parseInt(match[1], 10),
    parseInt(match[2], 10),
    timeFormat
  );
}

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

function norm360(angle: number): number {
  const a = angle % 360;
  return a < 0 ? a + 360 : a;
}

function getLunarState(utcMs: number, latDeg: number, lonDeg: number) {
  const jd = utcMs / 86400000 + 2440587.5;
  const d = jd - 2451545.0;

  // Sun ecliptic longitude
  const lSun = norm360(280.46 + 0.9856474 * d);
  const gSun = norm360(357.528 + 0.9856003 * d) * RAD;
  const lambdaSun = norm360(
    lSun + 1.915 * Math.sin(gSun) + 0.02 * Math.sin(2 * gSun)
  );

  // Moon ecliptic coordinates (Meeus simplified)
  const lMoon = norm360(218.316 + 13.176396 * d);
  const mMoon = norm360(134.963 + 13.064993 * d) * RAD;
  const fMoon = norm360(93.272 + 13.22935 * d) * RAD;

  const lambdaMoon = norm360(lMoon + 6.289 * Math.sin(mMoon));
  const betaMoon = 5.128 * Math.sin(fMoon);

  const eps = (23.4397 - 0.0000004 * d) * RAD;
  const lm = lambdaMoon * RAD;
  const bm = betaMoon * RAD;

  const sinDec =
    Math.sin(bm) * Math.cos(eps) + Math.cos(bm) * Math.sin(eps) * Math.sin(lm);
  const dec = Math.asin(Math.max(-1, Math.min(1, sinDec)));

  const y = Math.sin(lm) * Math.cos(eps) - Math.tan(bm) * Math.sin(eps);
  const x = Math.cos(lm);
  const raDeg = norm360(Math.atan2(y, x) * DEG);

  const gmstDeg = norm360(280.46061837 + 360.98564736629 * d);
  const hourAngleRad = norm360(gmstDeg + lonDeg - raDeg) * RAD;
  const latRad = latDeg * RAD;

  const sinAlt =
    Math.sin(latRad) * Math.sin(dec) +
    Math.cos(latRad) * Math.cos(dec) * Math.cos(hourAngleRad);
  const altDeg = Math.asin(Math.max(-1, Math.min(1, sinAlt))) * DEG;

  const phaseAngle = norm360(lambdaMoon - lambdaSun);
  const illumination = Math.round(((1 - Math.cos(phaseAngle * RAD)) / 2) * 100);

  return {
    altDeg,
    phaseAngle,
    illumination,
  };
}

function getMoonPhaseLabel(phaseFraction: number): string {
  if (phaseFraction < 0.03 || phaseFraction >= 0.97) return 'NEW MOON';
  if (phaseFraction < 0.22) return 'WAXING CRESCENT';
  if (phaseFraction < 0.28) return 'FIRST QUARTER';
  if (phaseFraction < 0.47) return 'WAXING GIBBOUS';
  if (phaseFraction < 0.53) return 'FULL MOON';
  if (phaseFraction < 0.72) return 'WANING GIBBOUS';
  if (phaseFraction < 0.78) return 'LAST QUARTER';
  return 'WANING CRESCENT';
}

export function getMoonAlmanac(
  nowMs: number,
  lat: number,
  lon: number,
  utcOffsetSeconds: number,
  timeFormat: '12h' | '24h'
): MoonAlmanacInfo {
  const offsetMs = utcOffsetSeconds * 1000;
  const localWall = new Date(nowMs + offsetMs);
  const localMidnightUtcMs =
    Date.UTC(
      localWall.getUTCFullYear(),
      localWall.getUTCMonth(),
      localWall.getUTCDate(),
      0,
      0,
      0
    ) - offsetMs;

  const current = getLunarState(nowMs, lat, lon);
  const phaseFraction = current.phaseAngle / 360;

  let riseLabel = 'No Rise';
  let setLabel = 'No Set';
  const targetAltDeg = 0.13; // Refraction + lunar parallax/semidiameter horizon offset
  const stepMin = 5;
  let prevAlt = getLunarState(localMidnightUtcMs, lat, lon).altDeg - targetAltDeg;

  for (let m = stepMin; m <= 24 * 60; m += stepMin) {
    const sampleUtc = localMidnightUtcMs + m * 60000;
    const curAlt = getLunarState(sampleUtc, lat, lon).altDeg - targetAltDeg;

    if (prevAlt <= 0 && curAlt > 0 && riseLabel === 'No Rise') {
      const denom = curAlt - prevAlt;
      const frac = denom !== 0 ? -prevAlt / denom : 0.5;
      const exactMin = Math.round(m - stepMin + frac * stepMin);
      riseLabel = formatHourMinuteBySetting(
        Math.floor(exactMin / 60),
        exactMin % 60,
        timeFormat
      );
    } else if (prevAlt >= 0 && curAlt < 0 && setLabel === 'No Set') {
      const denom = prevAlt - curAlt;
      const frac = denom !== 0 ? prevAlt / denom : 0.5;
      const exactMin = Math.round(m - stepMin + frac * stepMin);
      setLabel = formatHourMinuteBySetting(
        Math.floor(exactMin / 60),
        exactMin % 60,
        timeFormat
      );
    }

    prevAlt = curAlt;
  }

  return {
    phaseName: getMoonPhaseLabel(phaseFraction),
    illuminationPct: current.illumination,
    phaseFraction,
    moonrise: riseLabel,
    moonset: setLabel,
  };
}

export async function fetchActiveSevereWeatherAlerts(
  loc: WeatherLocation
): Promise<SevereWeatherAlert[]> {
  const alerts: SevereWeatherAlert[] = [];

  if (isLikelyUsLocation(loc)) {
    try {
      const resp = await fetch(
        `https://api.weather.gov/alerts/active?point=${loc.lat.toFixed(4)},${loc.lon.toFixed(4)}`,
        {
          headers: {
            Accept: 'application/geo+json',
          },
        }
      );
      if (resp.ok) {
        const json = (await resp.json()) as {
          features?: Array<{
            id?: string;
            properties?: {
              event?: string;
              headline?: string;
              severity?: string;
            };
          }>;
        };
        for (const f of json.features || []) {
          const event = f.properties?.event?.trim();
          if (!event) continue;
          const sevRaw = f.properties?.severity || 'Moderate';
          const severity: SevereWeatherAlert['severity'] =
            sevRaw === 'Extreme'
              ? 'Extreme'
              : sevRaw === 'Severe'
                ? 'Severe'
                : 'Moderate';
          alerts.push({
            id: f.id || `${event}-${alerts.length}`,
            event,
            headline:
              f.properties?.headline?.trim() ||
              `${event} active for ${loc.name}`,
            severity,
            source: 'NWS',
          });
        }
      }
    } catch {
      // Fall back to Open-Meteo telemetry check below
    }
  }

  if (alerts.length > 0) return alerts;

  try {
    const resp = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat.toFixed(
        4
      )}&longitude=${loc.lon.toFixed(
        4
      )}&current=weather_code,wind_speed_10m,wind_gusts_10m,precipitation&timezone=auto`
    );
    if (resp.ok) {
      const json = (await resp.json()) as {
        current?: {
          weather_code?: number;
          wind_speed_10m?: number;
          wind_gusts_10m?: number;
          precipitation?: number;
        };
      };
      const cur = json.current;
      if (cur) {
        const code = cur.weather_code ?? 0;
        const wind = cur.wind_speed_10m ?? 0;
        const gusts = cur.wind_gusts_10m ?? 0;
        const precip = cur.precipitation ?? 0;

        if (code >= 95) {
          alerts.push({
            id: `meteo-tstorm-${loc.name}`,
            event: code >= 96 ? 'SEVERE THUNDERSTORM WARNING' : 'THUNDERSTORM ADVISORY',
            headline: `Thunderstorm activity detected over ${loc.name}${
              gusts > 0 ? ` with wind gusts near ${Math.round(gusts)} km/h` : ''
            }.`,
            severity: code >= 96 ? 'Severe' : 'Moderate',
            source: 'METEO',
          });
        } else if (code === 65 || code === 67 || code === 82 || precip >= 10) {
          alerts.push({
            id: `meteo-rain-${loc.name}`,
            event: 'HEAVY RAIN / FLOOD ADVISORY',
            headline: `Heavy precipitation (${precip.toFixed(1)} mm) reported in ${loc.name}.`,
            severity: 'Moderate',
            source: 'METEO',
          });
        } else if (code === 75 || code === 86) {
          alerts.push({
            id: `meteo-snow-${loc.name}`,
            event: 'WINTER STORM WARNING',
            headline: `Heavy snow conditions detected in ${loc.name}.`,
            severity: 'Severe',
            source: 'METEO',
          });
        } else if (gusts >= 65 || wind >= 50) {
          alerts.push({
            id: `meteo-wind-${loc.name}`,
            event: 'HIGH WIND WARNING',
            headline: `Strong winds (${Math.round(wind)} km/h, gusts ${Math.round(
              gusts
            )} km/h) reported in ${loc.name}.`,
            severity: 'Severe',
            source: 'METEO',
          });
        }
      }
    }
  } catch {
    // Ignore transient network errors
  }

  return alerts;
}
