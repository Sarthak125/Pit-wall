/**
 * Phone notifications (web push) on this device: turning them on and off, the device's choices, and a test. The
 * sending happens in Supabase (supabase/functions/push); this file only registers the device with it. No account is
 * needed: the browser's push address identifies the device. See docs/NOTIFICATIONS.md.
 */
import { useSyncExternalStore } from 'react';
import { cloudConfig, cloudEnabled } from './cloudConfig';
import { getSettings, subscribe as subscribeSettings } from './settings';

export type ReminderChoice = 'off' | 'race' | 'quali_race' | 'all';

export interface PushPrefs {
  reminders: ReminderChoice;
  lead: 15 | 30 | 60;
  results: boolean;
  news: boolean;
}

export const DEFAULT_PREFS: PushPrefs = { reminders: 'quali_race', lead: 15, results: true, news: true };

type Status = 'unavailable' | 'needs-install' | 'blocked' | 'off' | 'on';

interface State {
  status: Status;
  prefs: PushPrefs;
}

const SAVED = 'pitwall:push';

function readSaved(): { on: boolean; prefs: PushPrefs; spoiler?: boolean } {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED) ?? 'null') as { on?: boolean; prefs?: Partial<PushPrefs>; spoiler?: boolean } | null;
    return { on: !!raw?.on, prefs: { ...DEFAULT_PREFS, ...(raw?.prefs ?? {}) }, spoiler: raw?.spoiler };
  } catch {
    return { on: false, prefs: DEFAULT_PREFS };
  }
}

function writeSaved(v: { on: boolean; prefs: PushPrefs; spoiler?: boolean }) {
  try {
    localStorage.setItem(SAVED, JSON.stringify(v));
  } catch {
    // Storage blocked: the server still has the choices.
  }
}

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/** What this device can do, before asking the browser anything. */
export function pushStatus(): Status {
  if (!cloudEnabled()) return 'unavailable';
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && typeof Notification !== 'undefined';
  if (!supported) return isIos() && !standalone() ? 'needs-install' : 'unavailable';
  if (Notification.permission === 'denied') return 'blocked';
  return readSaved().on && Notification.permission === 'granted' ? 'on' : 'off';
}

let state: State = { status: 'off', prefs: readSaved().prefs };
const listeners = new Set<() => void>();
function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((f) => f());
}

export function usePush(): State {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => state,
  );
}

const functionUrl = () => `${cloudConfig().url.replace(/\/$/, '')}/functions/v1/push`;

async function callFunction(body: object): Promise<Record<string, unknown>> {
  const res = await fetch(functionUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: cloudConfig().key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : `the notification service answered ${res.status}`);
  return data;
}

async function rpc(name: string, args: object): Promise<void> {
  const { url, key } = cloudConfig();
  const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new Error(err?.message || `the server answered ${res.status}`);
  }
}

/** The browser's base64url key as the bytes PushManager wants. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function currentSub(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

async function register(sub: PushSubscription, prefs: PushPrefs) {
  const json = sub.toJSON() as { endpoint: string; keys?: { p256dh?: string; auth?: string } };
  const spoiler = getSettings().spoilerFree;
  await rpc('push_subscribe', {
    endpoint: json.endpoint,
    p256dh: json.keys?.p256dh ?? '',
    auth: json.keys?.auth ?? '',
    reminders: prefs.reminders,
    lead_minutes: prefs.lead,
    results: prefs.results,
    news: prefs.news,
    spoiler_free: spoiler,
  });
  writeSaved({ on: true, prefs, spoiler });
}

/** Asks for permission, subscribes this device and registers it with Pit Wall. */
export async function turnOn(prefs: PushPrefs): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    set({ status: permission === 'denied' ? 'blocked' : 'off' });
    throw new Error(permission === 'denied' ? 'notifications are blocked for this site' : 'permission was not given');
  }
  const { publicKey } = (await callFunction({ action: 'key' })) as { publicKey?: string };
  if (!publicKey) throw new Error('the notification service is not set up yet');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  await register(sub, prefs);
  set({ status: 'on', prefs });
}

/** Saves new choices for a device that already has notifications on. */
export async function savePrefs(prefs: PushPrefs): Promise<void> {
  set({ prefs });
  const sub = await currentSub();
  if (!sub) {
    writeSaved({ on: false, prefs });
    set({ status: 'off' });
    return;
  }
  await register(sub, prefs);
}

export async function turnOff(): Promise<void> {
  const sub = await currentSub();
  if (sub) {
    await rpc('push_unsubscribe', { endpoint: sub.endpoint }).catch(() => undefined);
    await sub.unsubscribe().catch(() => false);
  }
  writeSaved({ on: false, prefs: state.prefs });
  set({ status: 'off' });
}

export async function sendTest(): Promise<void> {
  const sub = await currentSub();
  if (!sub) throw new Error('notifications are not on for this device');
  await callFunction({ action: 'test', endpoint: sub.endpoint });
}

/**
 * At start: reads this device's status, and keeps the server in step with spoiler-free mode (results leave names
 * out while it is on), and with a push address the browser has renewed.
 */
export function startPush() {
  set({ status: pushStatus() });
  if (state.status === 'unavailable' || state.status === 'needs-install') return;
  const check = async () => {
    const saved = readSaved();
    if (!saved.on) return;
    try {
      const sub = await currentSub();
      if (!sub) {
        writeSaved({ on: false, prefs: saved.prefs });
        set({ status: 'off' });
        return;
      }
      if (saved.spoiler !== getSettings().spoilerFree) await register(sub, saved.prefs);
    } catch {
      // Offline or the server is unreachable: try again next time.
    }
  };
  void check();
  subscribeSettings(() => void check());
}
