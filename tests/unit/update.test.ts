import { afterEach, expect, test, vi } from 'vitest';
import { applyUpdate } from '../../src/lib/update';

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
