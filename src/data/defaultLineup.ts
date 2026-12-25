import type { Channel, EpgProgram, PlaylistSource } from '../types/iptv';

export const BARKER_BG_IMAGE = '/src/assets/images/satellite_barker_bg_1796567290981.jpg';
export const TEST_CARD_IMAGE = '/src/assets/images/retro_test_pattern_1796567291268.jpg';

export const BUILTIN_SOURCE: PlaylistSource = {
  id: 'builtin-sat',
  name: 'RetroSat Showcase Lineup (HLS + Weather3 + Guide + Barker)',
  type: 'builtin',
  channelCount: 10,
  updatedAt: Date.now(),
};

export const DEFAULT_CHANNELS: Channel[] = [
  {
    id: 'ch-100',
    number: 1,
    name: 'RetroSat Barker Preview',
    callsign: 'SAT001',
    url: 'internal://barker',
    format: 'barker',
    group: 'Satellite Info',
    tvgId: 'sat-barker-100',
    isFavorite: true,
    sourceId: 'builtin-sat',
  },
  {
    id: 'ch-002',
    number: 2,
    name: 'ON DEMAND',
    callsign: 'ONDMD',
    url: 'internal://ondemand',
    format: 'ondemand',
    group: 'Satellite Info',
    tvgId: 'on-demand-02',
    isFavorite: true,
    sourceId: 'builtin-sat',
  },
  {
    id: 'ch-003',
    number: 3,
    name: 'IPTV Greeting',
    callsign: 'HELLO',
    url: 'internal://greeting',
    format: 'greeting',
    group: 'Satellite Info',
    tvgId: 'iptv-greeting-03',
    isFavorite: true,
    sourceId: 'builtin-sat',
  },
  {
    id: 'ch-099',
    number: 12,
    name: 'Prevue Guide Channel',
    callsign: 'PREVUE',
    url: 'internal://prevue',
    format: 'prevue',
    group: 'Weather & Guide',
    tvgId: 'prevue-guide-99',
    isFavorite: true,
    sourceId: 'builtin-sat',
  },
  {
    id: 'ch-098',
    number: 16,
    name: 'EPG Jr. Guide Channel',
    callsign: 'EPGJR',
    url: 'internal://epgjr',
    format: 'epgjr',
    group: 'Weather & Guide',
    tvgId: 'epg-jr-98',
    isFavorite: true,
    sourceId: 'builtin-sat',
  },
  {
    id: 'ch-999',
    number: 18,
    name: 'SMPTE Broadcast Calibration',
    callsign: 'SMPTE',
    url: 'internal://testcard',
    format: 'testcard',
    group: 'Engineering',
    tvgId: 'smpte-999',
    sourceId: 'builtin-sat',
  },
  {
    id: 'ch-036',
    number: 44,
    name: 'Retro Weather 44cast',
    callsign: 'RW44',
    url: 'internal://weather',
    format: 'weather',
    group: 'Weather & Guide',
    tvgId: 'weather3-36',
    isFavorite: true,
    sourceId: 'builtin-sat',
  },
  {
    id: 'ch-073',
    number: 73,
    name: 'Color Bars Test Signal',
    callsign: 'TEST73',
    url: 'internal://testbars',
    format: 'testbars',
    group: 'Demo',
    tvgId: 'TESTBARS.demo',
    sourceId: 'builtin-sat',
  },
  {
    id: 'ch-074',
    number: 74,
    name: 'EBU Color Bars Test Signal',
    callsign: 'EBU74',
    url: 'internal://ebutest',
    format: 'ebutest',
    group: 'Demo',
    tvgId: 'EBUTEST.demo',
    sourceId: 'builtin-sat',
  },
  {
    id: 'ch-075',
    number: 75,
    name: 'Geometry Test Signal',
    callsign: 'GRID75',
    url: 'internal://gridtest',
    format: 'gridtest',
    group: 'Demo',
    tvgId: 'GRIDTEST.demo',
    sourceId: 'builtin-sat',
  },
];

const SHOW_TEMPLATES: Record<
  string,
  Array<{
    title: string;
    episodeInfo?: string;
    desc: string;
    cat: string;
    rating: string;
    quality?: 'SD' | 'HD' | '4K';
    mins: number;
  }>
> = {
  'weather3-36': [
    {
      title: 'Retro Weather 44cast Local On The 8s',
      episodeInfo: 'Regional Radar, Doppler Sweep & 5-Day Outlook',
      desc: 'Continuous Retro Weather 44cast local conditions, Doppler radar sweep, and 5-day regional outlook powered by your device location.',
      cat: 'Weather',
      rating: 'TV-G',
      quality: 'SD',
      mins: 60,
    },
    {
      title: 'Regional Forecast & Coastal Advisory',
      episodeInfo: 'Live Barometric Telemetry & Hourly Timeline',
      desc: 'Live barometric telemetry, wind vectors, and hourly precipitation timeline.',
      cat: 'Weather',
      rating: 'TV-G',
      quality: 'SD',
      mins: 60,
    },
  ],
  'epg-jr-98': [
    {
      title: 'EPG Jr. Continuous Program Grid',
      episodeInfo: 'Classic Scrolling Satellite & Cable Directory',
      desc: 'Full-screen scrolling electronic program directory displaying upcoming broadcasts across all active channels.',
      cat: 'Guide',
      rating: 'TV-G',
      quality: 'SD',
      mins: 60,
    },
    {
      title: 'EPG Jr. Primetime Channel Lineup',
      episodeInfo: 'Quick-Tune Directory & Program Highlights',
      desc: 'Continuous 90-minute program grid with live spotlight tuning and channel status.',
      cat: 'Guide',
      rating: 'TV-G',
      quality: 'SD',
      mins: 60,
    },
  ],
  'prevue-guide-99': [
    {
      title: 'Prevue Guide Channel',
      episodeInfo: 'Interactive Satellite Listings & Preview Window',
      desc: 'Half-screen satellite video preview paired with the classic scrolling TV listings grid for all active channels.',
      cat: 'Guide',
      rating: 'TV-G',
      quality: 'SD',
      mins: 60,
    },
    {
      title: 'Primetime Cable & Satellite Highlights',
      episodeInfo: 'Evening Lineup & Quick Channel Tuning',
      desc: 'Continuous program preview barker with upcoming listings and quick channel tuning.',
      cat: 'Guide',
      rating: 'TV-G',
      quality: 'SD',
      mins: 60,
    },
  ],
  'sat-barker-100': [
    {
      title: 'RetroSat Barker Preview',
      episodeInfo: 'S01E01 · Receiver Tour & XMLTV Setup',
      desc: 'Interactive guide tour for RetroSat IPTV. Supports M3U/M3U8 playlists, MPEG-DASH (.mpd) manifests, and XMLTV guides.',
      cat: 'Information',
      rating: 'TV-G',
      quality: 'HD',
      mins: 30,
    },
    {
      title: 'Weekend Showcase Preview Loop',
      episodeInfo: 'S01E02 · News, Sports & Demo Highlights',
      desc: 'Continuous broadcast highlights across Demo streams, Live News, and Sports feeds.',
      cat: 'Preview',
      rating: 'TV-G',
      quality: 'HD',
      mins: 60,
    },
    {
      title: 'Late Night Receiver Calibration',
      episodeInfo: 'S01E03 · Transponder Signal Check',
      desc: 'Automated transponder signal check and electronic program guide synchronization window.',
      cat: 'Information',
      rating: 'TV-G',
      quality: 'SD',
      mins: 30,
    },
  ],
  'on-demand-02': [
    {
      title: 'ON DEMAND Portal',
      episodeInfo: 'Press MENU to watch now',
      desc: 'Interactive RetroSat Video-on-Demand portal slate. Press MENU on the RS-8550 remote or M on your keyboard to open the Settings menu.',
      cat: 'Information',
      rating: 'TV-G',
      quality: 'SD',
      mins: 60,
    },
    {
      title: 'ON DEMAND Interactive Showcase',
      episodeInfo: 'Browse Options & Channels',
      desc: 'Press MENU to browse and adjust receiver, display, playlist, and theme settings.',
      cat: 'Information',
      rating: 'TV-G',
      quality: 'SD',
      mins: 60,
    },
  ],
  'iptv-greeting-03': [
    {
      title: 'IPTV Greeting',
      episodeInfo: 'Welcome to RetroSat IPTV Player',
      desc: 'Retro teletext CRT welcome slate greeting viewers with the cascading HELLO sequence. Press DISPLAY to view the on-screen info panel.',
      cat: 'Information',
      rating: 'TV-G',
      quality: 'SD',
      mins: 60,
    },
    {
      title: 'RetroSat Teletext Welcome Loop',
      episodeInfo: 'Classic SD Broadcast Slate',
      desc: 'Continuous 4:3 royal-blue CRT greeting channel honoring classic broadcast welcome slates.',
      cat: 'Information',
      rating: 'TV-G',
      quality: 'SD',
      mins: 60,
    },
  ],
  'smpte-999': [
    {
      title: 'SMPTE Broadcast Calibration',
      episodeInfo: 'NTSC/ATSC Color Bars & 1kHz Reference',
      desc: 'NTSC/ATSC monitor alignment card for calibrating broadcast contrast, chroma, and audio tone.',
      cat: 'Engineering',
      rating: 'TV-G',
      quality: 'SD',
      mins: 120,
    },
  ],
  'TESTBARS.demo': [
    {
      title: 'RetroSat Test Signal',
      episodeInfo: 'SMPTE EG 1 Color Bars & PLUGE Reference',
      desc: 'Centered 4:3 SMPTE broadcast calibration slate with 7 primary bars, reverse-phase band, and PLUGE black-level steps. Press DISPLAY for info or toggle optional 1 kHz tone.',
      cat: 'Engineering',
      rating: 'TV-G',
      quality: 'SD',
      mins: 120,
    },
  ],
  'EBUTEST.demo': [
    {
      title: 'EBU Color Bars',
      episodeInfo: 'Full-Height 8-Bar Transmitter Alignment Feed',
      desc: 'Edge-to-edge 8-bar EBU broadcast alignment signal inside a 4:3 frame with razor-sharp transitions and optional 1 kHz audio reference tone.',
      cat: 'Engineering',
      rating: 'TV-G',
      quality: 'SD',
      mins: 120,
    },
  ],
  'GRIDTEST.demo': [
    {
      title: 'Geometry Test Signal',
      episodeInfo: '16×12 CRT Convergence & Overscan Matrix',
      desc: 'Pixel-aligned 4:3 convergence matrix with 1-cell red overscan border and registration dots for geometry, linearity, and aspect ratio checks.',
      cat: 'Engineering',
      rating: 'TV-G',
      quality: 'SD',
      mins: 120,
    },
  ],
};

export function generateDefaultEpg(referenceNow = Date.now()): EpgProgram[] {
  const halfHour = 30 * 60 * 1000;
  const anchorStart = Math.floor(referenceNow / halfHour) * halfHour - halfHour;
  const horizonEnd = anchorStart + 6 * 60 * 60 * 1000;
  const programs: EpgProgram[] = [];

  for (const [channelId, templates] of Object.entries(SHOW_TEMPLATES)) {
    let cursor = anchorStart;
    let idx = 0;
    while (cursor < horizonEnd) {
      const tpl = templates[idx % templates.length];
      const durationMs = tpl.mins * 60 * 1000;
      programs.push({
        id: `def-${channelId}-${cursor}`,
        channelId,
        title: tpl.title,
        start: cursor,
        stop: cursor + durationMs,
        description: tpl.desc,
        category: tpl.cat,
        rating: tpl.rating,
        episodeInfo: tpl.episodeInfo,
        quality: tpl.quality,
        isNew: idx === 1,
      });
      cursor += durationMs;
      idx += 1;
    }
  }

  return programs;
}
