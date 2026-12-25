import type { Channel, EpgProgram } from '../types/iptv';

function normalizeId(value?: string): string {
  return (value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function getProgramsForChannel(
  channel: Channel,
  allPrograms: EpgProgram[],
  xmltvChannelNames: Record<string, string> = {}
): EpgProgram[] {
  const targetTvg = normalizeId(channel.tvgId);
  const targetName = normalizeId(channel.name);
  const targetCall = normalizeId(channel.callsign);

  return allPrograms.filter((prog) => {
    const progId = normalizeId(prog.channelId);
    const progMappedName = normalizeId(xmltvChannelNames[prog.channelId]);

    if (targetTvg && (progId === targetTvg || progMappedName === targetTvg)) {
      return true;
    }
    if (targetName && (progId === targetName || progMappedName === targetName)) {
      return true;
    }
    if (targetCall && progId === targetCall) {
      return true;
    }
    return false;
  });
}

export function getCurrentAndNextProgram(
  channel: Channel,
  allPrograms: EpgProgram[],
  nowMs: number,
  xmltvChannelNames: Record<string, string> = {}
): { current?: EpgProgram; next?: EpgProgram } {
  const progs = getProgramsForChannel(channel, allPrograms, xmltvChannelNames);
  if (progs.length === 0) return {};

  const current = progs.find((p) => p.start <= nowMs && p.stop > nowMs);
  const next = progs.find((p) => p.start >= (current ? current.stop : nowMs));
  return { current, next };
}

export function formatBroadcastTime(epochMs: number): string {
  const d = new Date(epochMs);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatClockSeconds(epochMs: number): string {
  const d = new Date(epochMs);
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}
