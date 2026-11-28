/**
 * The site notice: one short message from Pit Wall's admins, shown to everyone. Read straight from the database's
 * REST interface with the public key, so visitors who are not signed in never download the sign-in code. Any failure
 * (no sign-in service, offline, table not set up yet) simply means no notice.
 */
import { cloudConfig, cloudEnabled } from '../lib/cloudConfig';
import { readNotice, type SiteNotice } from '../lib/adminTools';

const CHECK_EVERY_MS = 10 * 60_000;

let current: SiteNotice | null = null;
let lastCheck = 0;
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function getNotice(): SiteNotice | null {
  return current;
}

export function onNoticeChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

function publish(next: SiteNotice | null) {
  const same = JSON.stringify(next) === JSON.stringify(current);
  current = next;
  if (!same) listeners.forEach((f) => f());
}

/** Fetches the notice now (force) or when the last check is older than ten minutes. */
export function checkNotice(force = false): Promise<void> {
  if (!cloudEnabled()) return Promise.resolve();
  if (inFlight) return inFlight;
  if (!force && Date.now() - lastCheck < CHECK_EVERY_MS) {
    // An expired notice disappears on time even between checks.
    if (current?.expires_at && Date.parse(current.expires_at) <= Date.now()) publish(null);
    return Promise.resolve();
  }
  lastCheck = Date.now();
  const { url, key } = cloudConfig();
  inFlight = fetch(`${url.replace(/\/$/, '')}/rest/v1/site_notice?select=message,tone,expires_at,updated_at&id=eq.1`, {
    headers: { apikey: key, Accept: 'application/json' },
    signal: AbortSignal.timeout(8_000),
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((rows) => publish(readNotice(rows, Date.now())))
    .catch(() => undefined)
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/** Called after an admin posts or removes the notice, so their own screen updates at once. */
export function refreshNotice(): Promise<void> {
  return checkNotice(true);
}
