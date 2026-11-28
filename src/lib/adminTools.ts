/** Pure helpers for the site notice and the Admin page's data health list, kept separate so they are easy to test. */

export const NOTICE_MAX = 280;

export type NoticeTone = 'info' | 'warning';

export interface SiteNotice {
  message: string;
  tone: NoticeTone;
  expires_at: string | null;
  updated_at: string;
}

/** How long a new notice stays up. '' keeps it until an admin removes it. */
export const NOTICE_LENGTHS = [
  { id: '', label: 'Until removed' },
  { id: '6h', label: '6 hours', ms: 6 * 3_600_000 },
  { id: '1d', label: '1 day', ms: 24 * 3_600_000 },
  { id: '3d', label: '3 days', ms: 3 * 24 * 3_600_000 },
  { id: '7d', label: '1 week', ms: 7 * 24 * 3_600_000 },
] as const;

export type NoticeLength = (typeof NOTICE_LENGTHS)[number]['id'];

export function noticeEnd(length: NoticeLength, now: number): string | null {
  const choice = NOTICE_LENGTHS.find((l) => l.id === length);
  return choice && 'ms' in choice ? new Date(now + choice.ms).toISOString() : null;
}

/** A notice as read from the server, checked so a malformed row is ignored rather than shown. */
export function readNotice(rows: unknown, now: number): SiteNotice | null {
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  if (typeof r.message !== 'string' || !r.message.trim() || typeof r.updated_at !== 'string') return null;
  const expires = typeof r.expires_at === 'string' ? r.expires_at : null;
  if (expires && Date.parse(expires) <= now) return null;
  return { message: r.message.trim().slice(0, NOTICE_MAX), tone: r.tone === 'warning' ? 'warning' : 'info', expires_at: expires, updated_at: r.updated_at };
}

/* ---------- Data health ---------- */

/**
 * Pit Wall's own data copies are refreshed by the deploy job every 3 hours. Up to 4 hours old is on time; up to 12
 * hours means a refresh or two was missed; after 12 hours the job raises an issue on GitHub by itself.
 */
export type Freshness = 'fresh' | 'late' | 'stale' | 'missing';

export const FRESH_HOURS = 4;
export const STALE_HOURS = 12;

export function freshness(iso: string | null | undefined, now: number): Freshness {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return 'missing';
  const hours = (now - t) / 3_600_000;
  if (hours <= FRESH_HOURS) return 'fresh';
  if (hours <= STALE_HOURS) return 'late';
  return 'stale';
}

/** "12 minutes ago", "3 hours ago", "2 days ago". */
export function ago(iso: string, now: number): string {
  const mins = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  return `${days} days ago`;
}
