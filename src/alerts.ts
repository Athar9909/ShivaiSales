/**
 * Alerts for new requirements: a short chime and, when allowed, a desktop
 * notification. Settings are kept per browser. Browsers only let a page play
 * sound after the person has interacted with it, so the audio is unlocked on
 * the first click or key press.
 */

export type AlertSettings = {sound: boolean; desktop: boolean};
const SETTINGS = 'shivai-alerts';

export function alertSettings(): AlertSettings {
  try { return {sound: true, desktop: false, ...JSON.parse(localStorage.getItem(SETTINGS) || '{}')}; } catch { return {sound: true, desktop: false}; }
}
export function saveAlertSettings(next: AlertSettings) { localStorage.setItem(SETTINGS, JSON.stringify(next)); }

export const desktopSupported = () => typeof window !== 'undefined' && 'Notification' in window;
export const desktopPermission = () => (desktopSupported() ? Notification.permission : 'denied');
export async function askDesktopPermission() { return desktopSupported() ? Notification.requestPermission() : 'denied'; }

let audio: AudioContext | null = null;
function context() {
  const Ctor = window.AudioContext || (window as any).webkitAudioContext;
  if (!Ctor) return null;
  if (!audio) audio = new Ctor();
  return audio;
}
/** Call once at start-up: unlocks audio on the person's first interaction. */
export function unlockAudioOnInteraction() {
  const unlock = () => { context()?.resume().catch(() => {}); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock);
}

/** A soft two-note chime (no audio file needed). */
export function chime() {
  const ctx = context();
  if (!ctx || ctx.state !== 'running') return false;
  const start = ctx.currentTime + 0.02;
  [[880, 0], [1318.5, 0.16]].forEach(([freq, offset]) => {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine'; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, start + offset);
    gain.gain.exponentialRampToValueAtTime(0.25, start + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.55);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start + offset); osc.stop(start + offset + 0.6);
  });
  return true;
}

export function desktopNotice(title: string, body: string, tag: string, onClick: () => void) {
  if (desktopPermission() !== 'granted') return;
  try {
    const notice = new Notification(title, {body, tag});
    notice.onclick = () => { window.focus(); onClick(); notice.close(); };
  } catch { /* some browsers only allow notifications from a service worker */ }
}

/**
 * Which requirements are new to this browser. The first time a workspace is
 * seen, everything already there counts as seen, so nobody gets a burst of
 * alerts for old mail. Shared by all tabs, so only one tab announces each one.
 */
export function takeNewRequirements<T extends {id: string; received_at: string}>(workspace: string, items: T[]): T[] {
  const key = 'shivai-seen-requirements:' + workspace;
  const stored = localStorage.getItem(key);
  const seen = new Set<string>(stored ? JSON.parse(stored) : []);
  const recent = Date.now() - 24 * 60 * 60 * 1000;
  const fresh = stored ? items.filter(i => !seen.has(i.id) && new Date(i.received_at).getTime() >= recent) : [];
  items.forEach(i => seen.add(i.id));
  localStorage.setItem(key, JSON.stringify([...seen].slice(-300)));
  return fresh;
}
