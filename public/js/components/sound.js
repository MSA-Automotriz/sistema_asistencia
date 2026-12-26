/**
 * Audio corporativo para notificaciones en tiempo real (Web Audio API).
 * Genera un timbre armónico limpio sin depender de archivos externos.
 */

const SOUND_PREF_KEY = 'msa-notification-sound';
let sharedAudioContext = null;
let unlockBound = false;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioContext) {
    sharedAudioContext = new AudioCtx();
  }
  return sharedAudioContext;
}

export function isNotificationSoundEnabled() {
  try {
    return localStorage.getItem(SOUND_PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setNotificationSoundEnabled(enabled) {
  try {
    localStorage.setItem(SOUND_PREF_KEY, enabled ? '1' : '0');
  } catch {
    // Ignorar si el navegador bloquea storage
  }
}

export function toggleNotificationSound() {
  const next = !isNotificationSoundEnabled();
  setNotificationSoundEnabled(next);
  return next;
}

export function initSoundUnlock() {
  if (unlockBound || typeof window === 'undefined') return;
  unlockBound = true;

  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
  };

  window.addEventListener('pointerdown', unlock, { once: true, passive: true });
  window.addEventListener('keydown', unlock, { once: true, passive: true });
}

function scheduleTone(ctx, frequency, startTime, duration, peakGain) {
  const fundamental = ctx.createOscillator();
  const harmonic = ctx.createOscillator();
  const gainNode = ctx.createGain();
  const harmonicGain = ctx.createGain();

  fundamental.type = 'sine';
  fundamental.frequency.setValueAtTime(frequency, startTime);

  harmonic.type = 'triangle';
  harmonic.frequency.setValueAtTime(frequency * 2, startTime);
  harmonicGain.gain.setValueAtTime(0.18, startTime);

  gainNode.gain.setValueAtTime(0.0001, startTime);
  gainNode.gain.linearRampToValueAtTime(peakGain, startTime + 0.014);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  fundamental.connect(gainNode);
  harmonic.connect(harmonicGain);
  harmonicGain.connect(gainNode);
  gainNode.connect(ctx.destination);

  fundamental.start(startTime);
  harmonic.start(startTime);
  fundamental.stop(startTime + duration + 0.02);
  harmonic.stop(startTime + duration + 0.02);
}

/**
 * Reproduce el tono corporativo de notificación.
 * @param {'default' | 'alert'} variant - 'alert' para tardanzas o tickets; 'default' para avisos generales.
 * @param {{ force?: boolean }} options - force: true para el botón "Probar" incluso si estaba silenciado.
 */
export async function playNotificationSound(variant = 'default', options = {}) {
  if (!options.force && !isNotificationSoundEnabled()) return false;

  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state !== 'running') return false;

    const now = ctx.currentTime + 0.01;
    if (variant === 'alert') {
      // Timbre corporativo de alerta (tardanzas, salidas anticipadas, tickets)
      scheduleTone(ctx, 880.0, now, 0.22, 0.16); // A5
      scheduleTone(ctx, 1318.51, now + 0.13, 0.34, 0.17); // E6
      scheduleTone(ctx, 1318.51, now + 0.31, 0.28, 0.1); // eco sutil E6
    } else {
      // Campana corporativa estándar (marcaciones y solicitudes)
      scheduleTone(ctx, 783.99, now, 0.24, 0.15); // G5
      scheduleTone(ctx, 1046.5, now + 0.13, 0.38, 0.17); // C6
    }
    return true;
  } catch {
    return false;
  }
}
