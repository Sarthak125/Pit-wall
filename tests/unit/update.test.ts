import { afterEach, expect, test, vi } from 'vitest';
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
