import { holdRequests } from '../api/http';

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

/** One per tab, for asking and answering: a channel never hears its own messages. */
let tabs: BroadcastChannel | undefined;

/** Lets the other tabs know this one is open, when they ask. */
export function answerOtherTabs() {
  if (!('BroadcastChannel' in globalThis)) return;
  const channel = tabs = new BroadcastChannel('pitwall-tabs');
  channel.addEventListener('message', (e) => { if (e.data === 'who') channel.postMessage('here'); });
}

function otherTabOpen(): Promise<boolean> {
  return new Promise((resolve) => {
    if (!tabs) return resolve(true); // cannot tell, so assume there is one
    const heard = (e: MessageEvent) => { if (e.data === 'here') resolve(true); };
    tabs.addEventListener('message', heard);
    tabs.postMessage('who');
    setTimeout(() => { tabs!.removeEventListener('message', heard); resolve(false); }, 400);
  });
}

const TRIED = 'pitwall:reloaded';

/**
 * Whether the page may load the newest version without asking. Only once until `loadedFine`, so it can never go round in
 * circles, and only as the single open tab: a new version reloads the others too, and one may hold a half-written message.
 */
export async function mayUpdateItself(): Promise<boolean> {
  if (!navigator.onLine || (await otherTabOpen())) return false;
  try {
    if (sessionStorage.getItem(TRIED)) return false;
    sessionStorage.setItem(TRIED, '1');
    return true;
  } catch {
    return false; // storage is blocked, so a second try could not be told from the first
  }
}

export function loadedFine() {
  try { sessionStorage.removeItem(TRIED); } catch { /* storage is blocked: nothing was saved */ }
}

/**
 * Downloads the files of a new version side by side. The service worker takes them one after another, which was 10 seconds on
 * the live site just after a deploy; it now finds them in the browser's cache. Only a help: without it the update still works.
 */
async function fetchAhead(script: string) {
  try {
    const list = await (await fetch(script, { cache: 'no-cache' })).text();
    for (const [, file] of list.matchAll(/url:"([^"]+)"/g)) fetch(new URL(file, script)).catch(() => {});
  } catch { /* the service worker reports what is wrong */ }
}

/**
 * Loads the page again in the newest version, first waiting for it to download if it has to. Nothing happens once `wanted`
 * says no, for example because the visitor has gone to another page meanwhile.
 */
export async function applyUpdate(wanted = () => true) {
  // The browser switches versions only once the old one has answered every request, and a season's results are many.
  holdRequests(wanted);
  const reload = () => { if (wanted()) window.location.reload(); };
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg?.waiting && !reg?.installing) await reg?.update().catch(() => {}); // offline: nothing new to find
  const next = reg?.waiting ?? reg?.installing;
  if (!next) return reload();
  if (next.state === 'installing') void fetchAhead(next.scriptURL);
  const follow = () => {
    if (next.state === 'installed' && wanted()) next.postMessage({ type: 'SKIP_WAITING' });
    // Redundant: the download failed, so the page is no better off waiting.
    else if (next.state === 'activated' || next.state === 'redundant') reload();
  };
  next.addEventListener('statechange', follow);
  follow();
}
