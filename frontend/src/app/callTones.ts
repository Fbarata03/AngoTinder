// Call sounds synthesised with Web Audio (no audio files to ship or cache).
// Ringback follows the European/Angolan cadence: 425 Hz, 1 s on, 4 s off.

type Stop = () => void;

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const Ctor = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctor) return null;
    if (!ctx) ctx = new Ctor();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

function beep(ac: AudioContext, freqs: number[], start: number, duration: number, volume = 0.12) {
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.02);
  gain.gain.setValueAtTime(volume, start + duration - 0.03);
  gain.gain.linearRampToValueAtTime(0, start + duration);
  gain.connect(ac.destination);
  for (const f of freqs) {
    const osc = ac.createOscillator();
    osc.frequency.value = f;
    osc.connect(gain);
    osc.start(start);
    osc.stop(start + duration);
  }
}

function loop(pattern: (ac: AudioContext, t: number) => void, periodMs: number): Stop {
  const ac = audio();
  if (!ac) return () => {};
  pattern(ac, ac.currentTime + 0.05);
  const id = setInterval(() => pattern(ac, ac.currentTime + 0.05), periodMs);
  return () => clearInterval(id);
}

/** What the caller hears while the other phone rings. */
export function playRingback(): Stop {
  return loop((ac, t) => beep(ac, [425], t, 1), 5000);
}

/** Incoming call ring (two short double-tones) plus vibration where supported. */
export function playRingtone(): Stop {
  const stopSound = loop((ac, t) => {
    beep(ac, [880, 1320], t, 0.35, 0.1);
    beep(ac, [880, 1320], t + 0.5, 0.35, 0.1);
  }, 2600);
  const vibrate = () => { try { navigator.vibrate?.([400, 200, 400]); } catch { /* unsupported */ } };
  vibrate();
  const vib = setInterval(vibrate, 2600);
  return () => {
    stopSound();
    clearInterval(vib);
    try { navigator.vibrate?.(0); } catch { /* unsupported */ }
  };
}

/** Short tone when a call ends. */
export function playHangupTone() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.02;
  beep(ac, [425], t, 0.18, 0.1);
  beep(ac, [425], t + 0.3, 0.18, 0.1);
  beep(ac, [425], t + 0.6, 0.18, 0.1);
}
