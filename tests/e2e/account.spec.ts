import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';

/**
 * Sign-in and settings sync, against a stand-in for Supabase: the test build points at
 * https://pitwall-test.supabase.co (see the e2e job in .github/workflows/deploy.yml), and every request to it is
 * answered here. Each test keeps its own copy of the account's saved row.
 */
const SB = 'https://pitwall-test.supabase.co';
const SESSION_KEY = 'sb-pitwall-test-auth-token';
const USER = { id: '11111111-2222-3333-4444-555555555555', email: 'fan@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
const AT = new Date('2026-11-22T08:00:00Z');

function session() {
  const exp = Math.floor(AT.getTime() / 1000) + 3600;
  return { access_token: 'test-access', refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: exp, user: USER };
}

interface Member {
  user_id: string;
  email: string;
  role: 'user' | 'admin' | 'super_admin';
  created_at: string;
  last_sign_in_at: string | null;
}

interface Server {
  role: Member['role'];
  members: Member[];
  row: { data: unknown; updated_at: string } | null;
  saves: unknown[];
  calls: string[];
  notice: { message: string; tone: string; expires_at: string | null; updated_at: string } | null;
  posts: unknown[];
  flags: { key: string; enabled: boolean; note: string | null; updated_at: string }[];
  feedback: { id: number; created_at: string; kind: string; message: string; contact: string | null; page: string | null; app_version: string | null; account_email: string | null; status: string; handled_at: string | null }[];
  sent: { body: Record<string, unknown>; auth: string }[];
  log: { at: string; actor_email: string | null; action: string; target_email: string | null; detail: string | null }[];
  pushSubs: Record<string, Record<string, unknown>>;
  pushCalls: Record<string, unknown>[];
  broadcasts: Record<string, unknown>[];
}

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });

async function fakeSupabase(page: Page, row: Server['row'] = null, role: Member['role'] = 'user', members: Member[] = []): Promise<Server> {
  const s: Server = {
    row, saves: [], calls: [], role, members, notice: null, posts: [], sent: [], log: [], feedback: [], pushSubs: {}, pushCalls: [], broadcasts: [],
    flags: ['f1_feed', 'jolpica_copy', 'openf1_backup'].map((key) => ({ key, enabled: true, note: null, updated_at: '2026-11-20T10:00:00Z' })),
  };
  const ok = (route: Route) => route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
  let n = 0;
  await page.route(`${SB}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    s.calls.push(`${req.method()} ${url.pathname}`);
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (url.pathname === '/rest/v1/profiles' && req.method() === 'GET') {
      const one = (req.headers()['accept'] ?? '').includes('object');
      return json(route, one ? s.row : s.row ? [s.row] : []);
    }
    if (url.pathname === '/rest/v1/profiles' && req.method() === 'POST') {
      const body = req.postDataJSON() as { user_id: string; data: unknown };
      s.saves.push(body.data);
      s.row = { data: body.data, updated_at: `2026-11-22T08:00:${String(++n).padStart(2, '0')}Z` };
      return json(route, { updated_at: s.row.updated_at }, 201);
    }
    if (url.pathname === '/rest/v1/rpc/delete_my_account') {
      s.row = null;
      return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
    }
    if (url.pathname === '/rest/v1/rpc/my_role') return json(route, s.role);
    if (url.pathname === '/rest/v1/rpc/admin_list_users') {
      if (s.role === 'user') return json(route, { message: 'admins only', code: 'P0001' }, 400);
      return json(route, s.members);
    }
    if (url.pathname === '/rest/v1/rpc/set_admin') {
      const { target, make_admin } = req.postDataJSON() as { target: string; make_admin: boolean };
      if (s.role !== 'super_admin') return json(route, { message: 'only the super admin can change admins', code: 'P0001' }, 400);
      if (make_admin && s.members.filter((m) => m.role === 'admin').length >= 5) return json(route, { message: 'Pit Wall allows at most 5 admins', code: 'P0001' }, 400);
      const m = s.members.find((x) => x.user_id === target)!;
      m.role = make_admin ? 'admin' : 'user';
      return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
    }
    if (url.pathname === '/rest/v1/feature_flags' && req.method() === 'GET') return json(route, s.flags);
    if (url.pathname === '/functions/v1/push') {
      const body = req.postDataJSON() as Record<string, unknown>;
      s.pushCalls.push(body);
      if (body.action === 'key') return json(route, { publicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U' });
      if (body.action === 'test') return json(route, { ok: true });
      return json(route, { ok: true, broadcasts: 1 });
    }
    if (url.pathname === '/rest/v1/rpc/push_subscribe') {
      const b = req.postDataJSON() as Record<string, unknown>;
      s.pushSubs[String(b.endpoint)] = b;
      return ok(route);
    }
    if (url.pathname === '/rest/v1/rpc/push_unsubscribe') {
      delete s.pushSubs[String((req.postDataJSON() as { endpoint: string }).endpoint)];
      return ok(route);
    }
    if (url.pathname === '/rest/v1/rpc/push_broadcast') {
      if (s.role === 'user') return json(route, { message: 'admins only', code: 'P0001' }, 400);
      s.broadcasts.push(req.postDataJSON() as Record<string, unknown>);
      return ok(route);
    }
    if (url.pathname === '/rest/v1/rpc/admin_push_stats') {
      return json(route, { devices: 12, reminders: 10, results: 9, news: 11, ready: true, last_run_at: '2026-11-22T07:59:00Z', recent: s.broadcasts.map((b) => ({ title: b.title, body: b.body, created_at: '2026-11-22T08:00:00Z', created_by: 'fan@example.com', sent_at: '2026-11-22T08:00:05Z', devices: 11, failed: 0 })), automatic: [{ key: 'rem:2026:23:Qualifying:15', at: '2026-11-21T13:45:00Z', devices: 8 }] });
    }
    if (url.pathname === '/rest/v1/rpc/set_feature') {
      if (s.role === 'user') return json(route, { message: 'admins only', code: 'P0001' }, 400);
      const { feature, enabled, note } = req.postDataJSON() as { feature: string; enabled: boolean; note: string | null };
      const f = s.flags.find((x) => x.key === feature)!;
      Object.assign(f, { enabled, note, updated_at: '2026-11-22T08:00:00Z' });
      s.log.unshift({ at: '2026-11-22T08:00:00Z', actor_email: 'fan@example.com', action: enabled ? 'switched on' : 'switched off', target_email: null, detail: note ? `${feature}: ${note}` : feature });
      return ok(route);
    }
    if (url.pathname === '/rest/v1/rpc/send_feedback') {
      s.sent.push({ body: req.postDataJSON() as Record<string, unknown>, auth: req.headers()['authorization'] ?? '' });
      return ok(route);
    }
    if (url.pathname === '/rest/v1/rpc/admin_feedback') {
      if (s.role === 'user') return json(route, { message: 'admins only', code: 'P0001' }, 400);
      const { include_done } = req.postDataJSON() as { include_done: boolean };
      return json(route, s.feedback.filter((f) => include_done || f.status === 'new'));
    }
    if (url.pathname === '/rest/v1/rpc/set_feedback_done') {
      const { feedback_id, done } = req.postDataJSON() as { feedback_id: number; done: boolean };
      const f = s.feedback.find((x) => x.id === feedback_id)!;
      f.status = done ? 'done' : 'new';
      s.log.unshift({ at: '2026-11-22T08:00:00Z', actor_email: 'fan@example.com', action: done ? 'marked feedback done' : 'reopened feedback', target_email: null, detail: `#${feedback_id}` });
      return ok(route);
    }
    if (url.pathname === '/rest/v1/rpc/delete_feedback') {
      if (s.role !== 'super_admin') return json(route, { message: 'only the super admin can delete feedback', code: 'P0001' }, 400);
      const { feedback_id } = req.postDataJSON() as { feedback_id: number };
      s.feedback = s.feedback.filter((x) => x.id !== feedback_id);
      return ok(route);
    }
    if (url.pathname === '/rest/v1/rpc/admin_activity') {
      if (s.role === 'user') return json(route, { message: 'admins only', code: 'P0001' }, 400);
      return json(route, s.log);
    }
    if (url.pathname === '/rest/v1/site_notice' && req.method() === 'GET') return json(route, s.notice ? [s.notice] : []);
    if (url.pathname === '/rest/v1/rpc/set_site_notice') {
      if (s.role === 'user') return json(route, { message: 'admins only', code: 'P0001' }, 400);
      const body = req.postDataJSON() as { message: string; tone: string; expires_at: string | null };
      s.posts.push(body);
      s.notice = body.message ? { ...body, updated_at: new Date(Date.parse('2026-11-22T08:00:00Z') + s.posts.length * 1000).toISOString() } : null;
      return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
    }
    if (url.pathname === '/rest/v1/rpc/admin_stats') {
      if (s.role === 'user') return json(route, { message: 'admins only', code: 'P0001' }, 400);
      return json(route, { accounts: s.members.length, new_7d: 2, active_7d: 3, synced: 4, drivers: [{ name: 'Max Verstappen', count: 3 }, { name: 'Lando Norris', count: 1 }], teams: [{ name: 'Ferrari', count: 2 }] });
    }
    if (url.pathname === '/rest/v1/rpc/admin_delete_user') {
      const { target } = req.postDataJSON() as { target: string };
      if (s.role !== 'super_admin') return json(route, { message: 'only the super admin can remove accounts', code: 'P0001' }, 400);
      const m = s.members.find((x) => x.user_id === target);
      if (!m || m.role !== 'user') return json(route, { message: 'make this person a normal user before removing the account', code: 'P0001' }, 400);
      s.members = s.members.filter((x) => x !== m);
      return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
    }
    if (url.pathname === '/auth/v1/otp') return json(route, {});
    if (url.pathname === '/auth/v1/token') return json(route, session());
    if (url.pathname === '/auth/v1/user') return json(route, USER);
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
    return json(route, { message: 'not in test' }, 404);
  });
  return s;
}

async function setUp(page: Page, opts: { signedIn?: boolean; settings?: object; reminders?: object[] } = {}) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Keeps the rest of the app off the network; the account card does not need its data.
  await page.route(/api\.openf1\.org|api\.jolpi\.ca|multiviewer\.app|open-meteo\.com/, (r) => r.abort());
  await page.clock.install({ time: AT });
  await page.addInitScript(
    ({ key, sess, settings, reminders }) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      if (sess) localStorage.setItem(key, JSON.stringify(sess));
      if (settings) localStorage.setItem('pitwall:settings', JSON.stringify(settings));
      if (reminders) localStorage.setItem('pitwall:reminders', JSON.stringify(reminders));
    },
    { key: SESSION_KEY, sess: opts.signedIn ? session() : null, settings: opts.settings ?? null, reminders: opts.reminders ?? null },
  );
  return errors;
}

const card = (page: Page) => page.locator('section[aria-labelledby="account-h"]');
const future = AT.getTime() + 6 * 24 * 3600_000;

test('signed out: nothing is sent to the account service until you ask for a link (apart from reading the notice and switches)', async ({ page }) => {
  const errors = await setUp(page);
  const server = await fakeSupabase(page);
  await page.goto('#/settings');
  await expect(card(page)).toContainText('Optional. Sign in');
  await expect.poll(() => [...server.calls].sort()).toEqual(['GET /rest/v1/feature_flags', 'GET /rest/v1/site_notice']);
  await card(page).getByLabel('Email').fill('fan@example.com');
  await card(page).getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(card(page)).toContainText('Check fan@example.com for a sign-in link');
  expect(server.calls).toContain('POST /auth/v1/otp');
  expect(errors).toEqual([]);
});

test('signed in on a new device: the account settings arrive and reminders from both are kept', async ({ page }) => {
  const errors = await setUp(page, {
    signedIn: true,
    settings: { favoriteDriver: 'VER', favoriteName: 'Max Verstappen', theme: 'dark', liveDelay: 30 },
    reminders: [{ id: '2026-23-Race', at: future, session: 'Race', race: 'Abu Dhabi Grand Prix' }],
  });
  const server = await fakeSupabase(page, {
    updated_at: '2026-11-21T10:00:00Z',
    data: { v: 1, settings: { favoriteDriver: 'NOR', favoriteName: 'Lando Norris', theme: 'light' }, reminders: [{ id: '2026-23-Qualifying', at: future - 86_400_000, session: 'Qualifying', race: 'Abu Dhabi Grand Prix' }] },
  });
  await page.goto('#/settings');
  await expect(card(page)).toContainText('Signed in as fan@example.com');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(card(page)).toContainText('In sync');
  const saved = server.saves.at(-1) as { settings: Record<string, unknown>; reminders: { id: string }[] };
  expect(saved.settings.favoriteDriver).toBe('NOR');
  expect(saved.settings.liveDelay).toBeUndefined();
  expect(saved.reminders.map((r) => r.id)).toEqual(['2026-23-Qualifying', '2026-23-Race']);
  const local = await page.evaluate(() => JSON.parse(localStorage.getItem('pitwall:settings') ?? '{}'));
  expect(local.favoriteDriver).toBe('NOR');
  expect(local.liveDelay).toBe(30);
  expect(errors).toEqual([]);
});

test('signed in: a change is saved to the account, and sign out keeps settings on the device', async ({ page }) => {
  const errors = await setUp(page, { signedIn: true });
  const server = await fakeSupabase(page);
  await page.goto('#/settings');
  await expect(card(page)).toContainText('In sync');
  const before = server.saves.length;
  await page.getByRole('radio', { name: 'Light' }).click();
  await page.clock.runFor(2_000);
  await expect.poll(() => server.saves.length).toBeGreaterThan(before);
  expect((server.saves.at(-1) as { settings: { theme: string } }).settings.theme).toBe('light');
  await card(page).getByRole('button', { name: 'Sign out' }).click();
  await expect(card(page)).toContainText('Signed out. Your settings stay on this device.');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  expect(errors).toEqual([]);
});

test('delete account asks first, then removes the saved row', async ({ page }) => {
  const errors = await setUp(page, { signedIn: true });
  const server = await fakeSupabase(page, { updated_at: '2026-11-21T10:00:00Z', data: { v: 1, settings: { theme: 'dark' }, reminders: [] } });
  await page.goto('#/settings');
  await expect(card(page)).toContainText('In sync');
  await card(page).getByRole('button', { name: 'Delete account' }).click();
  await expect(card(page)).toContainText('It cannot be undone.');
  await card(page).getByRole('button', { name: 'Delete my account' }).click();
  await expect(card(page)).toContainText('Account deleted');
  expect(server.calls).toContain('POST /rest/v1/rpc/delete_my_account');
  expect(server.row).toBeNull();
  expect(errors).toEqual([]);
});

test('coming back from a sign-in link finishes signing in and tidies the address', async ({ page }) => {
  const errors = await setUp(page);
  await page.addInitScript((key) => {
    localStorage.setItem(`${key}-code-verifier`, JSON.stringify('test-verifier'));
    sessionStorage.setItem('pitwall:return', '#/settings');
  }, SESSION_KEY);
  const server = await fakeSupabase(page);
  await page.goto('?code=abc123#/');
  await expect(card(page)).toContainText('Signed in as fan@example.com', { timeout: 20_000 });
  expect(server.calls).toContain('POST /auth/v1/token');
  expect(new URL(page.url()).search).toBe('');
  expect(new URL(page.url()).hash).toBe('#/settings');
  expect(errors).toEqual([]);
});

for (const theme of ['dark', 'light']) {
  test(`the signed-in Account card and delete question (${theme}) have no WCAG A or AA problems axe can find`, async ({ page }) => {
    await setUp(page, { signedIn: true, settings: { theme } });
    await fakeSupabase(page, { updated_at: '2026-11-21T10:00:00Z', data: { v: 1, settings: { theme }, reminders: [] } });
    await page.goto('#/settings');
    await expect(card(page)).toContainText('In sync');
    await card(page).getByRole('button', { name: 'Delete account' }).click();
    const res = await new AxeBuilder({ page }).include('section[aria-labelledby="account-h"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
}

const member = (i: number, role: Member['role'] = 'user'): Member => ({ user_id: `00000000-0000-0000-0000-00000000000${i}`, email: `person${i}@example.com`, role, created_at: '2026-11-01T10:00:00Z', last_sign_in_at: '2026-11-20T10:00:00Z' });

test('the super admin sees every account and can make and remove admins, up to 5', async ({ page }) => {
  const errors = await setUp(page, { signedIn: true });
  const members = [{ ...member(0, 'super_admin'), email: 'fan@example.com' }, member(1, 'admin'), member(2, 'admin'), member(3, 'admin'), member(4, 'admin'), member(5), member(6)];
  const server = await fakeSupabase(page, null, 'super_admin', members);
  await page.goto('#/settings');
  await expect(card(page)).toContainText('Super admin');
  await expect(card(page).getByRole('button', { name: 'Delete account' })).toHaveCount(0);
  await card(page).getByRole('link', { name: 'Open the Admin page' }).click();
  await expect(page.locator('main')).toContainText('7 accounts · 4 of 5 admins');
  await page.getByRole('button', { name: 'Make admin: person5@example.com' }).click();
  await expect(page.locator('main')).toContainText('person5@example.com is now an admin.');
  await expect(page.locator('main')).toContainText('5 of 5 admins');
  await expect(page.getByRole('button', { name: 'Make admin: person6@example.com' })).toBeDisabled();
  await expect(page.locator('main')).toContainText('All 5 admin places are taken');
  await page.getByRole('button', { name: 'Remove admin: person1@example.com' }).click();
  await expect(page.locator('main')).toContainText('4 of 5 admins');
  expect(server.calls.filter((c) => c === 'POST /rest/v1/rpc/set_admin')).toHaveLength(2);
  const res = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  expect(errors).toEqual([]);
});

test('an admin sees the accounts but cannot change roles', async ({ page }) => {
  const errors = await setUp(page, { signedIn: true });
  await fakeSupabase(page, null, 'admin', [member(0, 'super_admin'), { ...member(1, 'admin'), email: 'fan@example.com' }, member(2)]);
  await page.goto('#/admin');
  await expect(page.locator('main')).toContainText('3 accounts · 1 of 5 admins');
  await expect(page.locator('main')).toContainText('only the super admin can change admins or remove accounts');
  await expect(page.getByRole('button', { name: /Make admin|Remove admin|Remove account/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a normal user, or someone signed out, gets no Admin page', async ({ page }) => {
  const errors = await setUp(page, { signedIn: true });
  const server = await fakeSupabase(page);
  await page.goto('#/settings');
  await expect(card(page)).toContainText('In sync');
  await expect(card(page).getByRole('link', { name: 'Open the Admin page' })).toHaveCount(0);
  await page.goto('#/admin');
  await expect(page.locator('main')).toContainText('This page is for Pit Wall admins.');
  expect(server.calls).not.toContain('POST /rest/v1/rpc/admin_list_users');
  expect(errors).toEqual([]);
});

const AN_HOUR_AGO = new Date(AT.getTime() - 3600_000).toISOString();

/** The data copies' manifests, as the live site would serve them (the test build has none). */
async function fakeCopies(page: Page) {
  await page.route(/\/data\/(jolpica|openf1|photos)\/manifest\.json/, (route) => {
    const which = /\/data\/(\w+)\//.exec(route.request().url())![1];
    const at = which === 'photos' ? new Date(AT.getTime() - 20 * 3600_000).toISOString() : AN_HOUR_AGO;
    return json(route, which === 'jolpica' ? { generatedAt: AN_HOUR_AGO, dataFrom: AN_HOUR_AGO } : { generatedAt: at });
  });
}

const notice = (page: Page) => page.locator('.site-notice').first();

test('everyone sees the site notice, and hiding it lasts until a new one is posted', async ({ page }) => {
  const errors = await setUp(page);
  const server = await fakeSupabase(page);
  server.notice = { message: 'Live timing may be delayed today.', tone: 'warning', expires_at: null, updated_at: '2026-11-22T07:00:00Z' };
  await page.goto('#/');
  await expect(notice(page)).toContainText('Live timing may be delayed today.');
  await expect(notice(page)).toHaveAttribute('role', 'alert');
  await notice(page).getByRole('button', { name: 'Hide this notice' }).click();
  await expect(page.locator('.site-notice')).toHaveCount(0);
  await page.reload();
  await expect.poll(() => server.calls.filter((c) => c === 'GET /rest/v1/site_notice').length).toBeGreaterThan(1);
  await expect(page.locator('.site-notice')).toHaveCount(0);
  server.notice = { message: 'Live timing is back to normal.', tone: 'info', expires_at: null, updated_at: '2026-11-22T07:30:00Z' };
  await page.reload();
  await expect(notice(page)).toContainText('Live timing is back to normal.');
  expect(errors).toEqual([]);
});

test('an admin posts and removes the site notice, and sees usage and data health', async ({ page }) => {
  const errors = await setUp(page, { signedIn: true });
  const server = await fakeSupabase(page, null, 'admin', [member(0, 'super_admin'), { ...member(1, 'admin'), email: 'fan@example.com' }, member(2)]);
  await fakeCopies(page);
  await page.goto('#/admin');
  const usage = page.locator('section[aria-labelledby="usage-h"]');
  await expect(usage).toContainText('Accounts3');
  await expect(usage).toContainText('Max Verstappen3 accounts');
  const health = page.locator('section[aria-labelledby="health-h"]');
  await expect(health.getByRole('row', { name: /Jolpica copy/ })).toContainText('Up to date');
  await expect(health.getByRole('row', { name: /Jolpica copy/ })).toContainText('1 hour ago');
  await expect(health.getByRole('row', { name: /Driver photos/ })).toContainText('Out of date');
  const card = page.locator('section[aria-labelledby="notice-h"]');
  await expect(card).toContainText('No notice is showing.');
  await card.getByLabel('New notice').fill('Live timing may be delayed today.');
  await card.getByLabel('Type').selectOption('warning');
  await card.getByLabel('Show for').selectOption('6h');
  await card.getByRole('button', { name: 'Post notice' }).click();
  await expect(card).toContainText('Posted.');
  const post = server.posts.at(-1) as { message: string; tone: string; expires_at: string };
  expect([post.message, post.tone]).toEqual(['Live timing may be delayed today.', 'warning']);
  // Six hours from the (test) clock, give or take the second the clicks took.
  expect(Math.abs(Date.parse(post.expires_at) - (AT.getTime() + 6 * 3600_000))).toBeLessThan(5_000);
  await expect(notice(page)).toContainText('Live timing may be delayed today.');
  await expect(card).toContainText('Showing now (warning');
  const res = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  await card.getByRole('button', { name: 'Remove notice' }).click();
  await expect(card).toContainText('Notice removed.');
  await expect(page.locator('.site-notice:not(.notice-preview)')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the super admin removes a normal user only after confirming', async ({ page }) => {
  const errors = await setUp(page, { signedIn: true });
  const server = await fakeSupabase(page, null, 'super_admin', [{ ...member(0, 'super_admin'), email: 'fan@example.com' }, member(1, 'admin'), member(2)]);
  await fakeCopies(page);
  await page.goto('#/admin');
  await expect(page.locator('main')).toContainText('3 accounts · 1 of 5 admins');
  await expect(page.getByRole('button', { name: 'Remove account: person1@example.com' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove account: person2@example.com' }).click();
  await expect(page.locator('main')).toContainText('Remove person2@example.com and their saved settings? This cannot be undone.');
  expect(server.calls).not.toContain('POST /rest/v1/rpc/admin_delete_user');
  await page.getByRole('group', { name: 'Remove account: person2@example.com' }).getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.locator('main')).toContainText('person2@example.com was removed.');
  await expect(page.locator('main')).toContainText('2 accounts · 1 of 5 admins');
  const res = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  expect(errors).toEqual([]);
});

/** On a laptop this wide the top bar does not wrap to a second row. */
async function oneRow(page: Page, width: number) {
  const was = page.viewportSize()!;
  await page.setViewportSize({ width, height: was.height });
  expect((await page.locator('.topbar').boundingBox())!.height).toBeLessThan(80);
  await page.setViewportSize(was);
}

test('the top bar shows Sign in, then your account badge with a menu; admins also get an Admin tab', async ({ page }, info) => {
  const errors = await setUp(page, { signedIn: true });
  await fakeSupabase(page, null, 'admin', [member(0, 'super_admin'), { ...member(1, 'admin'), email: 'fan@example.com' }]);
  await page.goto('#/');
  const badge = page.getByRole('button', { name: 'Account: signed in as fan@example.com, Admin' });
  await expect(badge).toBeVisible();
  await expect(badge).toHaveText('F');
  if (info.project.name === 'laptop') {
    await expect(page.locator('.topnav').getByRole('link', { name: 'Admin' })).toBeVisible();
    await expect(page.locator('.topbar').getByRole('link', { name: 'Settings', exact: true })).toBeVisible();
    await oneRow(page, 1280);
  } else {
    // On a phone the badge takes the Settings button's place; Settings is in its panel.
    await expect(page.locator('.topbar').getByRole('link', { name: 'Settings', exact: true })).toBeHidden();
  }
  await badge.click();
  await expect(badge).toHaveAttribute('aria-expanded', 'true');
  const panel = page.locator('.account-panel');
  await expect(panel).toContainText('Signed in as');
  await expect(panel).toContainText('fan@example.com');
  await expect(panel).toContainText('Admin');
  const res = await new AxeBuilder({ page }).include('.topbar').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(badge).toBeFocused();
  await badge.click();
  await panel.getByRole('link', { name: 'Admin page' }).click();
  await expect(page).toHaveURL(/#\/admin$/);
  await expect(panel).toHaveCount(0);
  await badge.click();
  await panel.getByRole('button', { name: 'Sign out' }).click();
  await expect(badge).toHaveCount(0);
  if (info.project.name === 'laptop') {
    await expect(page.locator('.topbar').getByRole('link', { name: 'Sign in' })).toBeVisible();
    await expect(page.locator('.topnav').getByRole('link', { name: 'Admin' })).toHaveCount(0);
    await oneRow(page, 1180);
  }
  expect(errors).toEqual([]);
});

test('a normal user gets the badge but no Admin tab', async ({ page }) => {
  const errors = await setUp(page, { signedIn: true });
  await fakeSupabase(page);
  await page.goto('#/');
  await expect(page.getByRole('button', { name: 'Account: signed in as fan@example.com' })).toBeVisible();
  await expect(page.locator('.topnav').getByRole('link', { name: 'Admin' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Account: signed in as fan@example.com' }).click();
  await expect(page.locator('.account-panel').getByRole('link', { name: 'Admin page' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('anyone can send feedback from How to use, without an account', async ({ page }) => {
  const errors = await setUp(page);
  const server = await fakeSupabase(page);
  await page.goto('#/help');
  const form = page.locator('section#feedback');
  await expect(form).toContainText('You do not need an account.');
  await form.getByLabel('What is it about?').selectOption('idea');
  await form.getByLabel('Your message').fill('Please add a pit window chart.');
  await form.getByLabel('Email for a reply (optional)').fill('reply@example.com');
  await form.getByRole('button', { name: 'Send feedback' }).click();
  await expect(form).toContainText('Thank you. Your message has been sent');
  expect(server.sent).toHaveLength(1);
  expect(server.sent[0].body).toMatchObject({ kind: 'idea', message: 'Please add a pit window chart.', contact: 'reply@example.com', page: '#/help' });
  expect(server.sent[0].auth).toBe('');
  await expect(form.getByLabel('Your message')).toHaveValue('');
  const res = await new AxeBuilder({ page }).include('section#feedback').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  expect(errors).toEqual([]);
});

test('admins switch a feature off with a reason, handle feedback and see it all in the activity log', async ({ page }) => {
  const errors = await setUp(page, { signedIn: true });
  const server = await fakeSupabase(page, null, 'super_admin', [{ ...member(0, 'super_admin'), email: 'fan@example.com' }, member(1)]);
  server.feedback = [
    { id: 7, created_at: '2026-11-22T07:00:00Z', kind: 'bug', message: 'The map froze on lap 12.', contact: 'reply@example.com', page: '#/live', app_version: '1.0.1 (abc1234)', account_email: null, status: 'new', handled_at: null },
    { id: 8, created_at: '2026-11-22T07:30:00Z', kind: 'other', message: 'Buy cheap watches', contact: null, page: '#/', app_version: '1.0.1 (abc1234)', account_email: null, status: 'new', handled_at: null },
  ];
  await fakeCopies(page);
  await page.goto('#/admin');
  const sw = page.locator('section[aria-labelledby="switches-h"]');
  await expect(sw.locator('.sw-item').first()).toContainText('Formula 1 live feed');
  await sw.locator('.sw-item').first().getByLabel('Reason (optional, shown to admins)').fill('Feed drops every few laps');
  await sw.getByRole('button', { name: 'Switch off: Formula 1 live feed' }).click();
  await expect(sw).toContainText('Formula 1 live feed is now off for everyone.');
  await expect(sw.locator('.sw-item').first()).toContainText('Reason: Feed drops every few laps');
  await expect(sw.getByRole('button', { name: 'Switch on: Formula 1 live feed' })).toBeVisible();

  const fb = page.locator('section[aria-labelledby="feedback-h"]');
  await expect(fb).toContainText('2 messages waiting');
  await expect(fb).toContainText('Reply to: reply@example.com');
  await fb.locator('.fb-item', { hasText: 'The map froze' }).getByRole('button', { name: 'Mark handled' }).click();
  await expect(fb).toContainText('1 message waiting');
  await fb.locator('.fb-item', { hasText: 'Buy cheap watches' }).getByRole('button', { name: 'Delete' }).click();
  await fb.getByRole('group', { name: 'Delete this message' }).getByRole('button', { name: 'Delete' }).click();
  await expect(fb).toContainText('Nothing waiting.');
  await fb.getByLabel('Show handled messages too').check();
  await expect(fb.locator('.fb-item')).toHaveCount(1);
  await expect(fb).toContainText('Handled');

  const log = page.locator('section[aria-labelledby="log-h"]');
  // Far down a long page on the phone layout (which is zoomed), a mouse click lands off target in the test browser; press it with the keyboard.
  await log.getByRole('button', { name: 'Refresh' }).focus();
  await page.keyboard.press('Enter');
  await expect(log).toContainText('Switched off (Formula 1 live feed: Feed drops every few laps)');
  await expect(log).toContainText('Marked feedback done (#7)');
  const res = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  expect(errors).toEqual([]);
});

test('an admin cannot delete feedback (only the super admin can)', async ({ page }) => {
  const errors = await setUp(page, { signedIn: true });
  const server = await fakeSupabase(page, null, 'admin', [member(0, 'super_admin'), { ...member(1, 'admin'), email: 'fan@example.com' }]);
  server.feedback = [{ id: 1, created_at: '2026-11-22T07:00:00Z', kind: 'idea', message: 'More charts', contact: null, page: '#/', app_version: null, account_email: null, status: 'new', handled_at: null }];
  await fakeCopies(page);
  await page.goto('#/admin');
  const fb = page.locator('section[aria-labelledby="feedback-h"]');
  await expect(fb).toContainText('More charts');
  await expect(fb.getByRole('button', { name: 'Mark handled' })).toBeVisible();
  await expect(fb.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

/** Stands in for the browser's push service (Chromium in tests cannot reach a real one). */
async function fakePushManager(page: Page) {
  await page.context().grantPermissions(['notifications']);
  await page.addInitScript(() => {
    let sub: { endpoint: string; toJSON: () => object; unsubscribe: () => Promise<boolean> } | null = null;
    const make = () => ({
      endpoint: 'https://fcm.googleapis.com/fcm/send/test-device',
      toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/test-device', keys: { p256dh: 'BPUB', auth: 'AUTH' } }),
      unsubscribe: async () => ((sub = null), true),
    });
    const pushManager = { getSubscription: async () => sub, subscribe: async () => (sub = make()) };
    Object.defineProperty(navigator.serviceWorker, 'ready', { value: Promise.resolve({ pushManager }) });
    // Headless Chromium reports notifications as denied whatever the test grants.
    Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
    Notification.requestPermission = async () => 'granted';
  });
}

test('phone notifications: turn on with choices, follow spoiler-free mode, send a test and turn off', async ({ page }) => {
  const errors = await setUp(page);
  const server = await fakeSupabase(page);
  await fakePushManager(page);
  await page.goto('#/settings');
  const card = page.locator('section[aria-labelledby="push-h"]');
  await expect(card).toContainText('even when Pit Wall is closed');
  await card.getByLabel('Session reminders').selectOption('race');
  await card.getByLabel('How early').selectOption('30');
  await card.getByRole('button', { name: 'Turn on phone notifications' }).click();
  await expect(card).toContainText('Notifications are on for this device.');
  await expect(card).toContainText('On for this device');
  const ep = 'https://fcm.googleapis.com/fcm/send/test-device';
  expect(server.pushSubs[ep]).toMatchObject({ p256dh: 'BPUB', auth: 'AUTH', reminders: 'race', lead_minutes: 30, results: true, news: true, spoiler_free: false });
  expect(server.pushCalls[0]).toEqual({ action: 'key' });

  await card.getByLabel('Messages from Pit Wall').uncheck();
  await expect.poll(() => server.pushSubs[ep]?.news).toBe(false);
  await page.getByRole('checkbox', { name: /^Spoiler-free mode/ }).check();
  await expect.poll(() => server.pushSubs[ep]?.spoiler_free).toBe(true);

  await card.getByRole('button', { name: 'Send a test' }).click();
  await expect(card).toContainText('Test sent.');
  expect(server.pushCalls.at(-1)).toEqual({ action: 'test', endpoint: ep });
  const res = await new AxeBuilder({ page }).include('section[aria-labelledby="push-h"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);

  await card.getByRole('button', { name: 'Turn off' }).click();
  await expect(card).toContainText('Notifications are off for this device.');
  expect(server.pushSubs[ep]).toBeUndefined();
  expect(errors).toEqual([]);
});

test('an admin sends a phone notification and sees the numbers', async ({ page }) => {
  const errors = await setUp(page, { signedIn: true });
  const server = await fakeSupabase(page, null, 'admin', [member(0, 'super_admin'), { ...member(1, 'admin'), email: 'fan@example.com' }]);
  await fakeCopies(page);
  await page.goto('#/admin');
  const card = page.locator('section[aria-labelledby="push-admin-h"]');
  await expect(card).toContainText('Devices12');
  await expect(card).toContainText('Reminder: Qualifying, 15 min before');
  await card.getByLabel('Title').fill('Race start delayed');
  await card.getByLabel('Message').fill('The start is delayed by 30 minutes.');
  await card.getByLabel('Opens').selectOption('#/live');
  await card.getByRole('button', { name: 'Send to 11 devices' }).click();
  await expect(card).toContainText('Sent. Devices that allow messages');
  expect(server.broadcasts).toEqual([{ title: 'Race start delayed', body: 'The start is delayed by 30 minutes.', url: '#/live' }]);
  expect(server.pushCalls.at(-1)).toEqual({ action: 'run' });
  await expect(card).toContainText('11 sent');
  expect(errors).toEqual([]);
});

test('signed out on a phone, the top bar fits the screen (Sign in lives in Settings there)', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'phone layout only');
  const errors = await setUp(page);
  await fakeSupabase(page);
  for (const width of [360, 390, 412]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('#/settings');
    await expect(page.locator('section[aria-labelledby="account-h"]')).toBeVisible();
    await expect(page.locator('.topbar').getByRole('link', { name: 'Sign in' })).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  expect(errors).toEqual([]);
});

for (const theme of ['dark', 'light']) {
  test(`the Admin page, phone notifications card and feedback form (${theme}) have no WCAG A or AA problems axe can find`, async ({ page }) => {
    const errors = await setUp(page, { signedIn: true, settings: { theme } });
    await fakeSupabase(page, { updated_at: '2026-11-21T10:00:00Z', data: { v: 1, settings: { theme }, reminders: [] } }, 'super_admin', [{ ...member(0, 'super_admin'), email: 'fan@example.com' }, member(1, 'admin'), member(2)]);
    await fakeCopies(page);
    await fakePushManager(page);
    const axe = async (where: string) => {
      const res = await new AxeBuilder({ page }).include(where).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      return res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    };
    await page.goto('#/admin');
    await expect(page.locator('section[aria-labelledby="push-admin-h"]')).toContainText('Devices');
    await expect(page.locator('section[aria-labelledby="health-h"]')).toContainText('Up to date');
    expect(await axe('main')).toEqual([]);
    if (process.env.PITWALL_SHOTS) await page.screenshot({ path: `${process.env.PITWALL_SHOTS}/admin-${theme}.png`, fullPage: true });
    await page.goto('#/settings');
    const push = page.locator('section[aria-labelledby="push-h"]');
    await expect(push).toContainText('even when Pit Wall is closed');
    expect(await axe('section[aria-labelledby="push-h"]')).toEqual([]);
    if (process.env.PITWALL_SHOTS) await push.screenshot({ path: `${process.env.PITWALL_SHOTS}/push-${theme}.png` });
    await page.goto('#/help');
    const form = page.locator('form').filter({ hasText: /feedback/i }).first();
    await expect(form).toBeVisible();
    expect(await axe('main')).toEqual([]);
    if (process.env.PITWALL_SHOTS) await form.screenshot({ path: `${process.env.PITWALL_SHOTS}/feedback-${theme}.png` });
    expect(errors).toEqual([]);
  });
}
