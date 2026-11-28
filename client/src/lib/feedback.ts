let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx?.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationMs: number,
  type: OscillatorType = 'sine',
  gainVal = 0.2
): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  gain.gain.setValueAtTime(gainVal, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(
    0.001,
    ctx.currentTime + durationMs / 1000
  );
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + durationMs / 1000);
}

export function vibrate(pattern: number | number[]): void {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported environments
    }
  }
}

export function triggerPingFeedback(muted: boolean): void {
  vibrate([60, 40, 100]);
  if (!muted) {
    playTone(880, 140, 'sine', 0.22);
    setTimeout(() => playTone(1320, 220, 'sine', 0.16), 90);
  }
}

export function triggerRevealedFeedback(muted: boolean): void {
  vibrate([200, 100, 200]);
  if (!muted) {
    playTone(520, 160, 'triangle', 0.25);
    setTimeout(() => playTone(440, 220, 'triangle', 0.2), 140);
  }
}

export function triggerTagFeedback(muted: boolean): void {
  vibrate([120, 60, 120, 60, 200]);
  if (!muted) {
    playTone(660, 120, 'square', 0.15);
    setTimeout(() => playTone(990, 220, 'square', 0.15), 110);
  }
}

export function triggerCaughtFeedback(muted: boolean): void {
  vibrate([300, 100, 300]);
  if (!muted) {
    playTone(300, 250, 'sawtooth', 0.18);
    setTimeout(() => playTone(200, 350, 'sawtooth', 0.18), 220);
  }
}
