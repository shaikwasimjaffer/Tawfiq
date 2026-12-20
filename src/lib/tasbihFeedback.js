/**
 * Tactile Tasbih Audio & Haptic Feedback Utility
 *
 * Uses Web Audio API synthesis for an ultra-soft wooden-bead tick and gentle
 * completion chime (zero network/audio-file dependencies) plus device haptics.
 */

const SOUND_PREF_KEY = "tawfiq_tasbih_sound_enabled";
let sharedAudioCtx = null;

function withAudioContext(fn) {
  if (typeof window === "undefined") return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
      sharedAudioCtx = new AudioCtx();
    }
    const ctx = sharedAudioCtx;
    if (ctx.state === "suspended") {
      ctx
        .resume()
        .then(() => {
          if (ctx.state === "running") fn(ctx);
        })
        .catch(() => {});
    } else if (ctx.state === "running") {
      fn(ctx);
    }
  } catch {}
}

export function getTasbihSoundEnabled() {
  try {
    const val = localStorage.getItem(SOUND_PREF_KEY);
    return val === null ? true : val === "true";
  } catch {
    return true;
  }
}

export function setTasbihSoundEnabled(enabled) {
  try {
    localStorage.setItem(SOUND_PREF_KEY, enabled ? "true" : "false");
  } catch {}
  return Boolean(enabled);
}

/**
 * Plays a soft, warm wooden-bead tactile click.
 */
export function playBeadTick(enabled = getTasbihSoundEnabled()) {
  if (!enabled) return;
  withAudioContext((ctx) => {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.032);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.038);
  });
}

/**
 * Plays a gentle two-note harmonic chime upon completing a dhikr target.
 */
export function playCompletionChime(enabled = getTasbihSoundEnabled()) {
  if (!enabled) return;
  withAudioContext((ctx) => {
    const now = ctx.currentTime;
    const notes = [523.25, 659.25]; // C5 -> E5 warm interval
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.075, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + 0.36);
    });
  });
}

/**
 * Triggers mobile vibration feedback when supported.
 */
export function triggerTasbihHaptic(kind = "tap") {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
    return;
  }
  try {
    if (kind === "complete") {
      navigator.vibrate([18, 40, 26]);
    } else {
      navigator.vibrate(12);
    }
  } catch {}
}
