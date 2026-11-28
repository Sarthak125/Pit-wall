/**
 * Feature switches set by Pit Wall's admins (Admin page), for when a data source misbehaves: they apply to everyone
 * within about ten minutes. Read with the public key, like the site notice. Every switch is on unless the server says
 * otherwise, so a visitor who cannot reach it (offline, no sign-in service) gets the app exactly as built. The last
 * answer is kept on the device, so the next visit starts with it straight away.
 */
import { useSyncExternalStore } from 'react';
import { cloudConfig, cloudEnabled } from '../lib/cloudConfig';

export const SWITCHES = [
  {
    key: 'f1_feed',
    name: 'Formula 1 live feed',
    what: 'Live Timing reads Formula 1’s own timing feed during sessions. Off: it uses OpenF1 only (which can be paused for free users during sessions).',
  },
  {
    key: 'jolpica_copy',
    name: 'Jolpica copy',
    what: 'Results, standings and the calendar come from Pit Wall’s own copy first. Off: they come straight from Jolpica (slower, and limited to a few requests a second).',
  },
  {
    key: 'openf1_backup',
    name: 'OpenF1 backup',
    what: 'Pit Wall’s backup of finished sessions fills gaps when OpenF1 cannot serve them. Off: only OpenF1 itself is asked.',
  },
] as const;

export type SwitchKey = (typeof SWITCHES)[number]['key'];

export interface SwitchState {
  key: SwitchKey;
  enabled: boolean;
  note: string | null;
  updated_at: string | null;
}

const SAVED = 'pitwall:switches';
const CHECK_EVERY_MS = 10 * 60_000;

function readSaved(): Record<string, SwitchState> {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED) ?? '{}') as Record<string, SwitchState>;
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

let current: Record<string, SwitchState> = readSaved();
let lastCheck = 0;
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** Reads one server row defensively; unknown keys are ignored. */
export function readSwitches(rows: unknown): Record<string, SwitchState> {
  const out: Record<string, SwitchState> = {};
  if (!Array.isArray(rows)) return out;
  for (const r of rows as Record<string, unknown>[]) {
    if (!r || typeof r.key !== 'string' || !SWITCHES.some((s) => s.key === r.key) || typeof r.enabled !== 'boolean') continue;
    out[r.key] = { key: r.key as SwitchKey, enabled: r.enabled, note: typeof r.note === 'string' ? r.note : null, updated_at: typeof r.updated_at === 'string' ? r.updated_at : null };
  }
  return out;
}

/** True unless an admin has switched this off. */
export function featureOn(key: SwitchKey): boolean {
  return current[key]?.enabled !== false;
}

export function getSwitches(): Record<string, SwitchState> {
  return current;
}

export function onSwitchesChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

export function useFeature(key: SwitchKey): boolean {
  return useSyncExternalStore(onSwitchesChange, () => featureOn(key));
}

function publish(next: Record<string, SwitchState>) {
  if (JSON.stringify(next) === JSON.stringify(current)) return;
  current = next;
  try {
    localStorage.setItem(SAVED, JSON.stringify(next));
  } catch {
    // Storage blocked: kept for this visit only.
  }
  listeners.forEach((f) => f());
}

/** Fetches the switches now (force) or when the last check is older than ten minutes. Failures keep what is known. */
export function checkSwitches(force = false): Promise<void> {
  if (!cloudEnabled()) return Promise.resolve();
  if (inFlight) return inFlight;
  if (!force && Date.now() - lastCheck < CHECK_EVERY_MS) return Promise.resolve();
  lastCheck = Date.now();
  const { url, key } = cloudConfig();
  inFlight = fetch(`${url.replace(/\/$/, '')}/rest/v1/feature_flags?select=key,enabled,note,updated_at`, {
    headers: { apikey: key, Accept: 'application/json' },
    signal: AbortSignal.timeout(8_000),
  })
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
    .then((rows) => publish(readSwitches(rows)))
    .catch(() => undefined)
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}
