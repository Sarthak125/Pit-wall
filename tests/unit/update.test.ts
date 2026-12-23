import { afterEach, expect, test, vi } from 'vitest';
import { RateLimiter } from '../../src/api/http';
import { answerOtherTabs, applyUpdate, loadedFine, mayUpdateItself } from '../../src/lib/update';

afterEach(() => vi.unstubAllGlobals());

/** A browser whose service worker registration is `reg`, and a new version that moves from state to state. */
function browser(reg?: object) {
  const reload = vi.fn();
  vi.stubGlobal('window', { location: { reload } });
  vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => reg } });
  return reload;
}
function version(state: string) {
  const worker = Object.assign(new EventTarget(), { state, postMessage: vi.fn() });
  return { worker, become(next: string) { worker.state = next; worker.dispatchEvent(new Event('statechange')); } };
}

test('Reload waits for a version that is still downloading, then switches to it', async () => {
  const { worker, become } = version('installing');
  const reload = browser({ installing: worker });
  await applyUpdate();
  expect(worker.postMessage).not.toHaveBeenCalled();
  become('installed');
  expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  become('activating');
  expect(reload).not.toHaveBeenCalled();
  become('activated');
  expect(reload).toHaveBeenCalledOnce();
});

test('Reload finds a new version nobody has looked for yet', async () => {
  const { worker } = version('installing');
  const reg = { installing: null as object | null, update: vi.fn(async () => { reg.installing = worker; }) };
  const reload = browser(reg);
  await applyUpdate();
  expect(reg.update).toHaveBeenCalledOnce();
  expect(reload).not.toHaveBeenCalled();
});

test('Reload just loads the page again when there is no new version, no connection or no service worker', async () => {
  for (const reg of [{ update: async () => {} }, { update: async () => { throw new TypeError('offline'); } }, undefined]) {
    const reload = browser(reg);
    await applyUpdate();
    expect(reload).toHaveBeenCalledOnce();
  }
});

test('a download that fails ends the wait', async () => {
  const { worker, become } = version('installing');
  const reload = browser({ installing: worker });
  await applyUpdate();
  become('redundant');
  expect(reload).toHaveBeenCalledOnce();
});

test('nothing is switched or reloaded once the visitor has gone to another page', async () => {
  const { worker, become } = version('installing');
  const reload = browser({ installing: worker });
  let here = true;
  await applyUpdate(() => here);
  here = false;
  become('installed');
  become('redundant');
  expect(worker.postMessage).not.toHaveBeenCalled();
  expect(reload).not.toHaveBeenCalled();
});

test('the files of a version that is still downloading are fetched side by side', async () => {
  const { worker } = version('installing');
  browser({ installing: Object.assign(worker, { scriptURL: 'https://example.test/app/sw.js' }) });
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string | URL) => {
    asked.push(String(url));
    if (asked.length === 2) throw new TypeError('offline'); // one file failing does not stop the others
    return new Response('precache([{url:"index.html",revision:"1"},{url:"assets/a-1.js",revision:null}])');
  });
  await applyUpdate();
  await vi.waitFor(() => expect(asked).toEqual(['https://example.test/app/sw.js', 'https://example.test/app/index.html', 'https://example.test/app/assets/a-1.js']));
});

test('no new data is asked for while the new version takes over, until the visitor goes to another page', async () => {
  vi.useFakeTimers();
  try {
    browser({ installing: version('installing').worker });
    let here = true;
    const asked = vi.fn();
    await applyUpdate(() => here);
    void new RateLimiter(10, 10).acquire().then(asked);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(asked).not.toHaveBeenCalled();
    here = false;
    await vi.advanceTimersByTimeAsync(200);
    expect(asked).toHaveBeenCalledOnce();
    // An update that hangs gives the page its data back.
    here = true;
    await applyUpdate(() => here);
    const later = vi.fn();
    void new RateLimiter(10, 10).acquire().then(later);
    await vi.advanceTimersByTimeAsync(14_000);
    expect(later).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_500);
    expect(later).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

test('the page updates itself once, only when online and the single open tab', async () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v), removeItem: (k: string) => saved.delete(k) });
  vi.stubGlobal('navigator', { onLine: true });
  const open: { hear: (e: { data: string }) => void }[] = [];
  vi.stubGlobal('BroadcastChannel', class {
    heard = new Set<(e: { data: string }) => void>();
    constructor() { open.push(this); }
    hear(e: { data: string }) { this.heard.forEach((l) => l(e)); }
    addEventListener(_: string, l: (e: { data: string }) => void) { this.heard.add(l); }
    removeEventListener(_: string, l: (e: { data: string }) => void) { this.heard.delete(l); }
    postMessage(data: string) { open.filter((c) => c !== this).forEach((c) => c.hear({ data })); }
  });
  answerOtherTabs();
  expect(await mayUpdateItself()).toBe(true);
  expect(await mayUpdateItself()).toBe(false); // it did not help, so not again
  loadedFine();
  expect(await mayUpdateItself()).toBe(true);
  loadedFine();
  vi.stubGlobal('navigator', { onLine: false });
  expect(await mayUpdateItself()).toBe(false);
  vi.stubGlobal('navigator', { onLine: true });
  answerOtherTabs(); // a second tab
  expect(await mayUpdateItself()).toBe(false);
  expect(saved.size).toBe(0); // and that does not use up the one try
});
