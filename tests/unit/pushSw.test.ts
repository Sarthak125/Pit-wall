import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Loads public/push-sw.js against a stand-in for the service worker's `self`. */
function load() {
  const handlers: Record<string, (e: unknown) => void> = {};
  const shown: { title: string; opts: { body: string; tag?: string; data: { url: string } } }[] = [];
  const opened: string[] = [];
  const self = {
    registration: { scope: 'https://sarthak125.github.io/Pit-wall/', showNotification: async (title: string, opts: never) => void shown.push({ title, opts }) },
    clients: { matchAll: async () => [], openWindow: async (u: string) => void opened.push(u) },
    addEventListener: (name: string, f: (e: unknown) => void) => (handlers[name] = f),
  };
  new Function('self', readFileSync('public/push-sw.js', 'utf8'))(self);
  return { handlers, shown, opened };
}

describe('the service worker push handler', () => {
  it('shows the notification and opens its page when tapped', async () => {
    const sw = load();
    let wait: Promise<unknown> = Promise.resolve();
    sw.handlers.push({ data: { json: () => ({ title: 'Race starts in 15 minutes', body: 'Abu Dhabi Grand Prix.', url: '#/live', tag: 'rem-x' }) }, waitUntil: (p: Promise<unknown>) => (wait = p) });
    await wait;
    expect(sw.shown[0].title).toBe('Race starts in 15 minutes');
    expect(sw.shown[0].opts).toMatchObject({ body: 'Abu Dhabi Grand Prix.', tag: 'rem-x', data: { url: 'https://sarthak125.github.io/Pit-wall/#/live' } });
    sw.handlers.notificationclick({ notification: { close: () => undefined, data: sw.shown[0].opts.data }, waitUntil: (p: Promise<unknown>) => (wait = p) });
    await wait;
    expect(sw.opened).toEqual(['https://sarthak125.github.io/Pit-wall/#/live']);
  });
  it('never opens a link outside Pit Wall', async () => {
    const sw = load();
    let wait: Promise<unknown> = Promise.resolve();
    sw.handlers.push({ data: { json: () => ({ title: 'x', url: 'https://evil.example.com' }) }, waitUntil: (p: Promise<unknown>) => (wait = p) });
    await wait;
    expect(sw.shown[0].opts.data.url).toBe('https://sarthak125.github.io/Pit-wall/');
  });
});
