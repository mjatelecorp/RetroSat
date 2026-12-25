import { useEffect, useRef } from 'react';

/**
 * Manages a continuous 1 kHz sine-wave broadcast reference tone via WebAudio.
 * Automatically silences when `enabled` is false or `isMuted` is true, and
 * scales output smoothly with receiver `volume` (0..1).
 */
export function useBroadcastTestTone(
  enabled: boolean,
  isMuted: boolean,
  volume: number,
  frequencyHz = 1000
): void {
  const ctxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);

  useEffect(() => {
    const shouldSound = enabled && !isMuted && volume > 0;

    if (!shouldSound) {
      if (gainRef.current && ctxRef.current) {
        try {
          gainRef.current.gain.setTargetAtTime(0, ctxRef.current.currentTime, 0.015);
        } catch {
          // ignore scheduling errors
        }
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!ctxRef.current || ctxRef.current.state === 'closed') {
      try {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = frequencyHz;
        gain.gain.value = 0;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        ctxRef.current = ctx;
        oscRef.current = osc;
        gainRef.current = gain;
      } catch {
        return;
      }
    }

    const ctx = ctxRef.current;
    const gain = gainRef.current;
    if (!ctx || !gain) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    // Keep broadcast reference tone comfortable (~ -18 dBFS scaled by receiver volume)
    const targetGain = Math.max(0, Math.min(1, volume)) * 0.14;
    try {
      gain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.015);
    } catch {
      gain.gain.value = targetGain;
    }
  }, [enabled, isMuted, volume, frequencyHz]);

  useEffect(() => {
    return () => {
      if (oscRef.current) {
        try {
          oscRef.current.stop();
          oscRef.current.disconnect();
        } catch {
          // ignore teardown errors
        }
        oscRef.current = null;
      }
      if (gainRef.current) {
        try {
          gainRef.current.disconnect();
        } catch {
          // ignore teardown errors
        }
        gainRef.current = null;
      }
      if (ctxRef.current) {
        try {
          ctxRef.current.close().catch(() => {});
        } catch {
          // ignore teardown errors
        }
        ctxRef.current = null;
      }
    };
  }, []);
}
