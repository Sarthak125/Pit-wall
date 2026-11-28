/**
 * Pit Wall's "push" Edge Function: sends phone notifications (web push) for session reminders, results and messages
 * from the admins. Supabase runs it every minute (supabase/migrations/0006_push_schedule.sql), and browsers call it to
 * get the public signing key and to send themselves a test. Setup: docs/NOTIFICATIONS.md.
 *
 * It keeps everything in the database: its signing keys (made on the first run; they never leave Supabase), the
 * devices that turned notifications on, what has been sent (so nothing goes out twice) and a cached calendar.
 * Deploy with "Verify JWT" off: it checks what it needs itself, and nothing it does needs an account.
 */
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

/* ---------- Pure logic (tested in tests/unit/push.test.ts) ---------- */

export type Kind = 'practice' | 'sprint_quali' | 'sprint' | 'quali' | 'race';
export type ReminderChoice = 'off' | 'race' | 'quali_race' | 'all';

export interface Session {
  key: string;
  season: string;
  round: string;
  race: string;
  name: string;
  kind: Kind;
  start: number;
}

interface JolpicaSession {
  date?: string;
  time?: string;
}
export interface JolpicaRace extends JolpicaSession {
  season: string;
  round: string;
  raceName: string;
  FirstPractice?: JolpicaSession;
  SecondPractice?: JolpicaSession;
  ThirdPractice?: JolpicaSession;
  SprintQualifying?: JolpicaSession;
  SprintShootout?: JolpicaSession;
  Sprint?: JolpicaSession;
  Qualifying?: JolpicaSession;
}

const PARTS: [keyof JolpicaRace | 'Race', string, Kind][] = [
  ['FirstPractice', 'Practice 1', 'practice'],
  ['SecondPractice', 'Practice 2', 'practice'],
  ['ThirdPractice', 'Practice 3', 'practice'],
  ['SprintQualifying', 'Sprint Qualifying', 'sprint_quali'],
  ['SprintShootout', 'Sprint Shootout', 'sprint_quali'],
  ['Sprint', 'Sprint', 'sprint'],
  ['Qualifying', 'Qualifying', 'quali'],
  ['Race', 'Race', 'race'],
];

/** Every session of the season with a start time, from Jolpica's calendar. */
export function sessionsOf(races: JolpicaRace[]): Session[] {
  const out: Session[] = [];
  for (const r of races) {
    for (const [field, name, kind] of PARTS) {
      const s = field === 'Race' ? r : (r[field] as JolpicaSession | undefined);
      if (!s?.date || !s.time) continue;
      const start = Date.parse(`${s.date}T${s.time}`);
      if (Number.isFinite(start)) out.push({ key: `${r.season}:${r.round}:${field}`, season: r.season, round: r.round, race: r.raceName, name, kind, start });
    }
  }
  return out;
}

/** Whether a device's reminder choice includes this kind of session. */
export function wants(choice: ReminderChoice, kind: Kind): boolean {
  if (choice === 'all') return true;
  if (choice === 'quali_race') return kind !== 'practice';
  if (choice === 'race') return kind === 'race' || kind === 'sprint';
  return false;
}

/** Up to five minutes of grace, so a run that is a little late (or skipped) still sends the reminder once. */
export const REMINDER_WINDOW_MS = 5 * 60_000;

/** Sessions starting `lead` minutes from now (within the grace window). */
export function dueSessions(sessions: Session[], now: number, lead: number): Session[] {
  const at = now + lead * 60_000;
  return sessions.filter((s) => s.start <= at && s.start > at - REMINDER_WINDOW_MS);
}

export function reminderMessage(s: Session, lead: number) {
  const when = lead === 60 ? 'in an hour' : `in ${lead} minutes`;
  return { title: `${s.name} starts ${when}`, body: `${s.race}. Tap for live timing.`, url: '#/live', tag: `rem-${s.key}` };
}

/** Sessions whose results could have just been published: from 50 minutes to 12 hours after the start. */
export function resultSessions(sessions: Session[], now: number): Session[] {
  return sessions.filter((s) => (s.kind === 'race' || s.kind === 'sprint' || s.kind === 'quali') && now - s.start > 50 * 60_000 && now - s.start < 12 * 3_600_000);
}

const RESULT_PATH = { race: 'results', sprint: 'sprint', quali: 'qualifying' } as const;
export const resultUrl = (s: Session) => `https://api.jolpi.ca/ergast/f1/${s.season}/${s.round}/${RESULT_PATH[s.kind as 'race' | 'sprint' | 'quali']}/`;

/** The first three names from a Jolpica results answer, or null while there are none yet. */
export function podium(data: unknown, kind: Kind): string[] | null {
  const race = (data as { MRData?: { RaceTable?: { Races?: Record<string, unknown>[] } } })?.MRData?.RaceTable?.Races?.[0];
  const list = (race?.[kind === 'quali' ? 'QualifyingResults' : kind === 'sprint' ? 'SprintResults' : 'Results'] ?? []) as { Driver?: { familyName?: string } }[];
  const names = list.slice(0, 3).map((r) => r.Driver?.familyName ?? '').filter(Boolean);
  return names.length ? names : null;
}

export function resultMessage(s: Session, names: string[], spoilerFree: boolean) {
  const url = `#/race/${s.season}/${s.round}`;
  const tag = `res-${s.key}`;
  if (spoilerFree) {
    return { title: `${s.name} results are in`, body: `${s.race}. Spoiler-free mode is on, so no names here.`, url, tag };
  }
  const [p1, p2, p3] = names;
  const rest = [p2, p3].filter(Boolean).join(' and ');
  if (s.kind === 'quali') return { title: `Qualifying: ${p1} on pole`, body: `${s.race}.${rest ? ` Then ${rest}.` : ''}`, url, tag };
  return { title: `${s.name}: ${p1} wins`, body: `${s.race}.${rest ? ` ${rest} complete the podium.` : ''}`, url, tag };
}

/* ---------- Storage and sending (swapped for fakes in tests) ---------- */

export interface Sub {
  endpoint: string;
  p256dh: string;
  auth: string;
  reminders: ReminderChoice;
  lead_minutes: number;
  results: boolean;
  news: boolean;
  spoiler_free: boolean;
  last_test_at: string | null;
}

export interface Config {
  vapid_public: string | null;
  vapid_private: string | null;
  function_url: string | null;
  schedule: JolpicaRace[] | null;
  schedule_at: string | null;
  last_run_at: string | null;
}

export interface Queued {
  id: number;
  title: string;
  body: string;
  url: string;
}

export interface Store {
  config(): Promise<Config>;
  setConfig(patch: Partial<Config>): Promise<void>;
  subs(): Promise<Sub[]>;
  sub(endpoint: string): Promise<Sub | null>;
  dropSub(endpoint: string): Promise<void>;
  tested(endpoint: string, at: string): Promise<void>;
  /** True if this key was not sent before (and is now marked as sent). */
  claim(key: string): Promise<boolean>;
  wasSent(key: string): Promise<boolean>;
  sentTo(key: string, devices: number): Promise<void>;
  prune(before: string): Promise<void>;
  queued(): Promise<Queued[]>;
  done(id: number, devices: number, failed: number): Promise<void>;
}

export interface Payload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

export interface Deps {
  store: Store;
  /** Sends one notification; resolves to the push service's status code (404 or 410: the device is gone). */
  send(sub: Sub, payload: Payload, keys: { publicKey: string; privateKey: string }): Promise<number>;
  makeKeys(): { publicKey: string; privateKey: string };
  fetchJson(url: string): Promise<unknown>;
  now(): number;
  functionUrl: string;
}

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, apikey, authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function keys(deps: Deps): Promise<{ publicKey: string; privateKey: string }> {
  const c = await deps.store.config();
  if (c.vapid_public && c.vapid_private) {
    if (c.function_url !== deps.functionUrl) await deps.store.setConfig({ function_url: deps.functionUrl });
    return { publicKey: c.vapid_public, privateKey: c.vapid_private };
  }
  const k = deps.makeKeys();
  await deps.store.setConfig({ vapid_public: k.publicKey, vapid_private: k.privateKey, function_url: deps.functionUrl });
  return k;
}

/** Sends to many devices, 20 at a time; forgets devices the push service says are gone. */
async function sendAll(deps: Deps, list: Sub[], payload: (s: Sub) => Payload, k: { publicKey: string; privateKey: string }) {
  let sent = 0;
  let failed = 0;
  for (let i = 0; i < list.length; i += 20) {
    await Promise.all(
      list.slice(i, i + 20).map(async (s) => {
        try {
          const status = await deps.send(s, payload(s), k);
          if (status === 404 || status === 410) {
            failed++;
            await deps.store.dropSub(s.endpoint);
          } else if (status >= 200 && status < 300) sent++;
          else failed++;
        } catch {
          failed++;
        }
      }),
    );
  }
  return { sent, failed };
}

async function run(deps: Deps): Promise<Record<string, number>> {
  const k = await keys(deps);
  const now = deps.now();
  const out: Record<string, number> = { broadcasts: 0, reminders: 0, results: 0 };
  const all = await deps.store.subs();

  // Messages from the admins go out on every run.
  for (const q of await deps.store.queued()) {
    const r = await sendAll(deps, all.filter((s) => s.news), () => ({ title: q.title, body: q.body, url: q.url, tag: `news-${q.id}` }), k);
    await deps.store.done(q.id, r.sent, r.failed);
    out.broadcasts++;
  }

  // The rest at most once every 50 seconds, however often the function is called.
  const c = await deps.store.config();
  if (c.last_run_at && now - Date.parse(c.last_run_at) < 50_000) return out;
  await deps.store.setConfig({ last_run_at: new Date(now).toISOString() });

  // The calendar, refreshed hourly.
  let races = c.schedule ?? [];
  if (!c.schedule_at || now - Date.parse(c.schedule_at) > 3_600_000) {
    try {
      const data = (await deps.fetchJson('https://api.jolpi.ca/ergast/f1/current/races/?limit=100')) as { MRData?: { RaceTable?: { Races?: JolpicaRace[] } } };
      const fresh = data?.MRData?.RaceTable?.Races;
      if (Array.isArray(fresh) && fresh.length) {
        races = fresh;
        await deps.store.setConfig({ schedule: fresh, schedule_at: new Date(now).toISOString() });
      }
    } catch {
      // Keep the cached calendar.
    }
  }
  const sessions = sessionsOf(races);

  // Session reminders, for each lead time devices chose.
  for (const lead of [15, 30, 60]) {
    for (const s of dueSessions(sessions, now, lead)) {
      const to = all.filter((d) => d.lead_minutes === lead && wants(d.reminders, s.kind));
      const key = `rem:${s.key}:${lead}`;
      if (!to.length || !(await deps.store.claim(key))) continue;
      const r = await sendAll(deps, to, () => reminderMessage(s, lead), k);
      await deps.store.sentTo(key, r.sent);
      out.reminders++;
    }
  }

  // Results, checked every 5 minutes after a qualifying, sprint or race.
  if (Math.floor(now / 60_000) % 5 === 0) {
    for (const s of resultSessions(sessions, now)) {
      const key = `res:${s.key}`;
      if (await deps.store.wasSent(key)) continue;
      let names: string[] | null = null;
      try {
        names = podium(await deps.fetchJson(resultUrl(s)), s.kind);
      } catch {
        continue;
      }
      if (!names || !(await deps.store.claim(key))) continue;
      const r = await sendAll(deps, all.filter((d) => d.results), (d) => resultMessage(s, names!, d.spoiler_free), k);
      await deps.store.sentTo(key, r.sent);
      out.results++;
    }
  }

  await deps.store.prune(new Date(now - 60 * 86_400_000).toISOString());
  return out;
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  let body: { action?: string; endpoint?: string } = {};
  if (req.method === 'POST') {
    try {
      body = await req.json();
    } catch {
      return reply({ error: 'expected JSON' }, 400);
    }
  } else {
    body = { action: new URL(req.url).searchParams.get('action') ?? '' };
  }
  try {
    if (body.action === 'key') return reply({ publicKey: (await keys(deps)).publicKey });
    if (body.action === 'test') {
      const s = body.endpoint ? await deps.store.sub(body.endpoint) : null;
      if (!s) return reply({ error: 'this device does not have notifications turned on' }, 404);
      if (s.last_test_at && deps.now() - Date.parse(s.last_test_at) < 60_000) return reply({ error: 'please wait a minute between tests' }, 429);
      await deps.store.tested(s.endpoint, new Date(deps.now()).toISOString());
      const r = await sendAll(deps, [s], () => ({ title: 'Notifications are on', body: 'This is how Pit Wall will reach you.', url: '#/settings', tag: 'test' }), await keys(deps));
      return reply(r.sent ? { ok: true } : { error: 'the push service did not accept it' }, r.sent ? 200 : 502);
    }
    if (body.action === 'run') return reply({ ok: true, ...(await run(deps)) });
    return reply({ error: 'unknown action' }, 400);
  } catch (e) {
    return reply({ error: (e as Error).message }, 500);
  }
}

/* ---------- The real thing (Supabase Edge Runtime) ---------- */

interface DenoLike {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Promise<Response>): void;
}
const deno = (globalThis as { Deno?: DenoLike }).Deno;

function realDeps(d: DenoLike): Deps {
  const url = d.env.get('SUPABASE_URL')!;
  const db = createClient(url, d.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const check = <T>(r: { data: T; error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };
  const store: Store = {
    config: async () => check(await db.from('push_config').select('*').eq('id', 1).single()) as Config,
    setConfig: async (patch) => void check(await db.from('push_config').update(patch).eq('id', 1)),
    subs: async () => (check(await db.from('push_subscriptions').select('*')) ?? []) as Sub[],
    sub: async (endpoint) => check(await db.from('push_subscriptions').select('*').eq('endpoint', endpoint).maybeSingle()) as Sub | null,
    dropSub: async (endpoint) => void check(await db.from('push_subscriptions').delete().eq('endpoint', endpoint)),
    tested: async (endpoint, at) => void check(await db.from('push_subscriptions').update({ last_test_at: at }).eq('endpoint', endpoint)),
    claim: async (key) => {
      const r = await db.from('push_sent').insert({ key });
      if (r.error && r.error.code === '23505') return false;
      check(r);
      return true;
    },
    wasSent: async (key) => !!check(await db.from('push_sent').select('key').eq('key', key).maybeSingle()),
    sentTo: async (key, devices) => void check(await db.from('push_sent').update({ devices }).eq('key', key)),
    prune: async (before) => void check(await db.from('push_sent').delete().lt('at', before)),
    queued: async () => (check(await db.from('push_queue').select('id,title,body,url').is('sent_at', null).order('id')) ?? []) as Queued[],
    done: async (id, devices, failed) => void check(await db.from('push_queue').update({ sent_at: new Date().toISOString(), devices, failed }).eq('id', id)),
  };
  return {
    store,
    functionUrl: `${url.replace(/\/$/, '')}/functions/v1/push`,
    now: () => Date.now(),
    makeKeys: () => webpush.generateVAPIDKeys(),
    fetchJson: async (u) => {
      const res = await fetch(u, { headers: { Accept: 'application/json', 'User-Agent': 'PitWall-push (https://sarthak125.github.io/Pit-wall/)' }, signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
    send: async (s, payload, k) => {
      try {
        const r = await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), {
          vapidDetails: { subject: 'https://sarthak125.github.io/Pit-wall/', publicKey: k.publicKey, privateKey: k.privateKey },
          TTL: 3600,
          urgency: 'high',
        });
        return r.statusCode;
      } catch (e) {
        return (e as { statusCode?: number }).statusCode ?? 500;
      }
    },
  };
}

// PITWALL_PUSH_NO_SERVE lets a local check import this file without starting the server.
if (deno && !deno.env.get('PITWALL_PUSH_NO_SERVE')) {
  const deps = realDeps(deno);
  deno.serve((req) => handle(req, deps));
}
