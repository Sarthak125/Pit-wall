import { describe, expect, it } from 'vitest';
import { ago, freshness, noticeEnd, readNotice } from '../../src/lib/adminTools';

const NOW = Date.parse('2026-11-29T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

describe('freshness of the data copies', () => {
  it('is up to date within 4 hours, behind up to 12, then out of date', () => {
    expect(freshness(hoursAgo(1), NOW)).toBe('fresh');
    expect(freshness(hoursAgo(4), NOW)).toBe('fresh');
    expect(freshness(hoursAgo(5), NOW)).toBe('late');
    expect(freshness(hoursAgo(12), NOW)).toBe('late');
    expect(freshness(hoursAgo(13), NOW)).toBe('stale');
  });
  it('treats a missing or unreadable time as missing', () => {
    expect(freshness(null, NOW)).toBe('missing');
    expect(freshness('not a date', NOW)).toBe('missing');
  });
});

describe('ago', () => {
  it('reads naturally', () => {
    expect(ago(hoursAgo(0), NOW)).toBe('just now');
    expect(ago(new Date(NOW - 60_000).toISOString(), NOW)).toBe('1 minute ago');
    expect(ago(new Date(NOW - 25 * 60_000).toISOString(), NOW)).toBe('25 minutes ago');
    expect(ago(hoursAgo(1), NOW)).toBe('1 hour ago');
    expect(ago(hoursAgo(30), NOW)).toBe('30 hours ago');
    expect(ago(hoursAgo(72), NOW)).toBe('3 days ago');
  });
});

describe('site notice', () => {
  it('sets the end time from the chosen length, or none', () => {
    expect(noticeEnd('6h', NOW)).toBe('2026-11-29T18:00:00.000Z');
    expect(noticeEnd('7d', NOW)).toBe('2026-12-06T12:00:00.000Z');
    expect(noticeEnd('', NOW)).toBeNull();
  });
  it('reads a server row defensively', () => {
    const row = { message: '  Delayed today  ', tone: 'warning', expires_at: null, updated_at: '2026-11-29T10:00:00Z' };
    expect(readNotice([row], NOW)).toEqual({ message: 'Delayed today', tone: 'warning', expires_at: null, updated_at: '2026-11-29T10:00:00Z' });
    expect(readNotice([{ ...row, tone: 'loud' }], NOW)?.tone).toBe('info');
    expect(readNotice([], NOW)).toBeNull();
    expect(readNotice(null, NOW)).toBeNull();
    expect(readNotice({ message: 'x' }, NOW)).toBeNull();
    expect(readNotice([{ ...row, message: '   ' }], NOW)).toBeNull();
    expect(readNotice([{ ...row, expires_at: hoursAgo(1) }], NOW)).toBeNull();
    expect(readNotice([{ ...row, message: 'a'.repeat(400) }], NOW)?.message).toHaveLength(280);
  });
});

import { readSwitches } from '../../src/api/switches';

describe('feature switches from the server', () => {
  it('keeps known switches and ignores anything else', () => {
    const rows = [
      { key: 'f1_feed', enabled: false, note: 'Feed drops', updated_at: '2026-11-29T10:00:00Z' },
      { key: 'jolpica_copy', enabled: true, note: null, updated_at: '2026-11-29T10:00:00Z' },
      { key: 'made_up', enabled: false },
      { key: 'openf1_backup', enabled: 'no' },
      null,
    ];
    const out = readSwitches(rows);
    expect(Object.keys(out).sort()).toEqual(['f1_feed', 'jolpica_copy']);
    expect(out.f1_feed).toEqual({ key: 'f1_feed', enabled: false, note: 'Feed drops', updated_at: '2026-11-29T10:00:00Z' });
    expect(readSwitches({ nope: true })).toEqual({});
  });
});
