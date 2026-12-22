/** Bridges the service worker's "new version waiting" signal to the update banner. */
type Listener = () => void;
const listeners = new Set<Listener>();
let waiting = false;

export function announceUpdate() {
  waiting = true;
  listeners.forEach((l) => l());
}

export function onUpdate(l: Listener): () => void {
  listeners.add(l);
  if (waiting) l();
  return () => listeners.delete(l);
}

/** Loads the page again in the newest version, first waiting for it to download if it has to. */
export async function applyUpdate() {
  const reload = () => window.location.reload();
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg?.waiting && !reg?.installing) await reg?.update().catch(() => {}); // offline: nothing new to find
  const next = reg?.waiting ?? reg?.installing;
  if (!next) return reload();
  const follow = () => {
    if (next.state === 'installed') next.postMessage({ type: 'SKIP_WAITING' });
    // Redundant: the download failed, so the page is no better off waiting.
    else if (next.state === 'activated' || next.state === 'redundant') reload();
  };
  next.addEventListener('statechange', follow);
  follow();
}
