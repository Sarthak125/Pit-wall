import { describe, expect, it } from 'vitest';
import webpush from 'web-push';
import {
  dueSessions, handle, podium, reminderMessage, resultMessage, resultSessions, sessionsOf, wants,
  type Config, type Deps, type JolpicaRace, type Payload, type Queued, type Store, type Sub,
} from '../../supabase/functions/push/index';

const RACES: JolpicaRace[] = [
  {
    season: '2026', round: '23', raceName: 'Abu Dhabi Grand Prix', date: '2026-12-06', time: '13:00:00Z',
    FirstPractice: { date: '2026-12-04', time: '09:30:00Z' },
    Qualifying: { date: '2026-12-05', time: '14:00:00Z' },
    Sprint: { date: '2026-12-05', time: '10:00:00Z' },
  },
];
const at = (iso: string) => Date.parse(iso);

describe('push: sessions and reminders', () => {
  const sessions = sessionsOf(RACES);
  it('lists the weekend sessions with their kinds', () => {
    expect(sessions.map((s) => [s.name, s.kind])).toEqual([['Practice 1', 'practice'], ['Sprint', 'sprint'], ['Qualifying', 'quali'], ['Race', 'race']]);
  });
  it('matches each reminder choice', () => {
    expect(wants('race', 'race') && wants('race', 'sprint') && !wants('race', 'quali')).toBe(true);
    expect(wants('quali_race', 'quali') && !wants('quali_race', 'practice')).toBe(true);
    expect(wants('all', 'practice') && !wants('off', 'race')).toBe(true);
  });
  it('finds sessions starting after the chosen lead time, with a few minutes of grace', () => {
    expect(dueSessions(sessions, at('2026-12-06T12:45:00Z'), 15).map((s) => s.name)).toEqual(['Race']);
    expect(dueSessions(sessions, at('2026-12-06T12:48:00Z'), 15).map((s) => s.name)).toEqual(['Race']);
    expect(dueSessions(sessions, at('2026-12-06T12:51:00Z'), 15)).toEqual([]);
    expect(dueSessions(sessions, at('2026-12-06T12:44:00Z'), 15)).toEqual([]);
    expect(reminderMessage(sessions[3], 60).title).toBe('Race starts in an hour');
  });
  it('words results, and leaves names out in spoiler-free mode', () => {
    const race = sessions[3];
    expect(resultSessions(sessions, at('2026-12-06T15:00:00Z')).map((s) => s.name)).toEqual(['Race']);
    expect(resultMessage(race, ['Norris', 'Verstappen', 'Piastri'], false)).toMatchObject({ title: 'Race: Norris wins', body: 'Abu Dhabi Grand Prix. Verstappen and Piastri complete the podium.', url: '#/race/2026/23' });
    expect(resultMessage(sessions[2], ['Norris', 'Leclerc'], false).title).toBe('Qualifying: Norris on pole');
    const quiet = resultMessage(race, ['Norris'], true);
    expect(quiet.title).toBe('Race results are in');
    expect(JSON.stringify(quiet)).not.toContain('Norris');
    expect(podium({ MRData: { RaceTable: { Races: [] } } }, 'race')).toBeNull();
    expect(podium({ MRData: { RaceTable: { Races: [{ QualifyingResults: [{ Driver: { familyName: 'Norris' } }] }] } } }, 'quali')).toEqual(['Norris']);
  });
});

/* A fake database and push service for the request handler. */
function fake(now: number, subs: Sub[], queue: Queued[] = []) {
  const cfg: Config = { vapid_public: null, vapid_private: null, function_url: null, schedule: null, schedule_at: null, last_run_at: null };
  const sent = new Map<string, number>();
  const done: Record<number, [number, number]> = {};
  const deliveries: { to: string; payload: Payload }[] = [];
  const gone = new Set<string>();
  const fetched: string[] = [];
  let results: unknown = { MRData: { RaceTable: { Races: [] } } };
  const store: Store = {
    config: async () => ({ ...cfg }),
    setConfig: async (p) => void Object.assign(cfg, p),
    subs: async () => subs.filter((s) => !gone.has(s.endpoint)),
    sub: async (e) => subs.find((s) => s.endpoint === e && !gone.has(e)) ?? null,
    dropSub: async (e) => void gone.add(e),
    tested: async (e, t) => void (subs.find((s) => s.endpoint === e)!.last_test_at = t),
    claim: async (k) => (sent.has(k) ? false : (sent.set(k, 0), true)),
    wasSent: async (k) => sent.has(k),
    sentTo: async (k, n) => void sent.set(k, n),
    prune: async () => undefined,
    queued: async () => queue.filter((q) => !(q.id in done)),
    done: async (id, d, f) => void (done[id] = [d, f]),
  };
  const deps: Deps & { clock: number } = {
    clock: now,
    store,
    functionUrl: 'https://example.supabase.co/functions/v1/push',
    now: () => deps.clock,
    makeKeys: () => ({ publicKey: 'PUB', privateKey: 'PRIV' }),
    fetchJson: async (u) => {
      fetched.push(u);
      return u.includes('/current/races/') ? { MRData: { RaceTable: { Races: RACES } } } : results;
    },
    send: async (s, payload) => {
      deliveries.push({ to: s.endpoint, payload });
      return s.endpoint.endsWith('/gone') ? 410 : 201;
    },
  };
  return { deps, cfg, sent, done, deliveries, gone, fetched, setResults: (r: unknown) => (results = r) };
}

const sub = (name: string, extra: Partial<Sub> = {}): Sub => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, p256dh: 'k', auth: 'a', reminders: 'quali_race', lead_minutes: 15,
  results: true, news: true, spoiler_free: false, last_test_at: null, ...extra,
});
const post = (body: object) => new Request('https://x/push', { method: 'POST', body: JSON.stringify(body) });

describe('push: the Edge Function', () => {
  it('makes its signing keys once, keeps them, and records its own address', async () => {
    const f = fake(at('2026-12-01T10:00:00Z'), []);
    const a = await (await handle(new Request('https://x/push?action=key'), f.deps)).json();
    expect(a).toEqual({ publicKey: 'PUB' });
    f.deps.makeKeys = () => ({ publicKey: 'OTHER', privateKey: 'X' });
    expect(await (await handle(post({ action: 'key' }), f.deps)).json()).toEqual({ publicKey: 'PUB' });
    expect(f.cfg.function_url).toBe('https://example.supabase.co/functions/v1/push');
  });

  it('sends admin messages to devices that allow them, and forgets devices that are gone', async () => {
    const f = fake(at('2026-12-01T10:00:00Z'), [sub('a'), sub('b', { news: false }), sub('gone')], [{ id: 1, title: 'Start delayed', body: 'By 30 minutes', url: '#/live' }]);
    const r = await (await handle(post({ action: 'run' }), f.deps)).json();
    expect(r.broadcasts).toBe(1);
    expect(f.deliveries.map((d) => d.to.split('/').pop())).toEqual(['a', 'gone']);
    expect(f.done[1]).toEqual([1, 1]);
    expect(f.gone.has(sub('gone').endpoint)).toBe(true);
  });

  it('sends a reminder once, to the devices whose choices match', async () => {
    const f = fake(at('2026-12-06T12:45:30Z'), [sub('quali'), sub('race', { reminders: 'race' }), sub('late', { lead_minutes: 60 }), sub('off', { reminders: 'off' })]);
    await handle(post({ action: 'run' }), f.deps);
    expect(f.deliveries.map((d) => [d.to.split('/').pop(), d.payload.title])).toEqual([['quali', 'Race starts in 15 minutes'], ['race', 'Race starts in 15 minutes']]);
    f.deps.clock += 60_000;
    await handle(post({ action: 'run' }), f.deps);
    expect(f.deliveries).toHaveLength(2);
    expect(f.sent.get('rem:2026:23:Race:15')).toBe(2);
  });

  it('runs the calendar and results work at most once every 50 seconds', async () => {
    const f = fake(at('2026-12-06T12:45:30Z'), [sub('a')]);
    await handle(post({ action: 'run' }), f.deps);
    f.deps.clock += 20_000;
    await handle(post({ action: 'run' }), f.deps);
    expect(f.fetched.filter((u) => u.includes('/current/races/'))).toHaveLength(1);
  });

  it('sends results once they are published, without names in spoiler-free mode', async () => {
    const f = fake(at('2026-12-06T15:00:00Z'), [sub('fan'), sub('later', { spoiler_free: true }), sub('no', { results: false })]);
    await handle(post({ action: 'run' }), f.deps);
    expect(f.deliveries).toEqual([]);
    f.setResults({ MRData: { RaceTable: { Races: [{ Results: [{ Driver: { familyName: 'Norris' } }, { Driver: { familyName: 'Verstappen' } }, { Driver: { familyName: 'Piastri' } }] }] } } });
    f.deps.clock += 5 * 60_000;
    await handle(post({ action: 'run' }), f.deps);
    expect(f.deliveries.map((d) => [d.to.split('/').pop(), d.payload.title])).toEqual([['fan', 'Race: Norris wins'], ['later', 'Race results are in']]);
    f.deps.clock += 5 * 60_000;
    await handle(post({ action: 'run' }), f.deps);
    expect(f.deliveries).toHaveLength(2);
  });

  it('sends a test to one device, at most once a minute', async () => {
    const f = fake(at('2026-12-01T10:00:00Z'), [sub('me')]);
    expect((await handle(post({ action: 'test', endpoint: sub('me').endpoint }), f.deps)).status).toBe(200);
    expect((await handle(post({ action: 'test', endpoint: sub('me').endpoint }), f.deps)).status).toBe(429);
    expect((await handle(post({ action: 'test', endpoint: sub('nobody').endpoint }), f.deps)).status).toBe(404);
    expect(f.deliveries).toHaveLength(1);
    expect((await handle(post({ action: 'nope' }), f.deps)).status).toBe(400);
  });
});

describe('push: the web-push library the function uses', () => {
  it('makes keys and an encrypted, signed request a push service accepts in form', () => {
    const keys = webpush.generateVAPIDKeys();
    const browser = webpush.generateVAPIDKeys(); // stands in for a browser's P-256 key
    const req = webpush.generateRequestDetails(
      { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: browser.publicKey, auth: 'AAAAAAAAAAAAAAAAAAAAAA' } },
      JSON.stringify({ title: 't', body: 'b' }),
      { vapidDetails: { subject: 'https://sarthak125.github.io/Pit-wall/', publicKey: keys.publicKey, privateKey: keys.privateKey }, TTL: 3600 },
    );
    expect(req.method).toBe('POST');
    expect(req.headers['Content-Encoding']).toBe('aes128gcm');
    expect(String(req.headers.Authorization)).toMatch(/^vapid t=.+, k=/);
    expect((req.body as Buffer).length).toBeGreaterThan(80);
  });
});
