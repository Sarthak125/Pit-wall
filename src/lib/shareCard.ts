/**
 * Share a driver or team card as an image: the front of the card, drawn at twice its size, with a strip underneath
 * that says it is a Pit Wall rating (not an official one) and where it comes from. Uses the phone's share menu where
 * the browser can share files, and saves a PNG otherwise. The drawing library loads only when someone shares.
 */

let fontCss: Promise<string> | null = null;

/** The font files named in @font-face rules, as [as written, full address] (relative ones resolved against `base`). */
export function fontUrls(css: string, base: string): [string, string][] {
  const written = [...new Set([...css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((m) => m[1]))];
  return written.map((u) => [u, new URL(u, base).href]);
}

/** The page's fonts (src/fonts.css), with each font file inlined, so the image uses the same lettering as the app. */
function embeddedFonts(): Promise<string> {
  if (fontCss) return fontCss;
  fontCss = (async () => {
    const css: string[] = [];
    let base = location.href;
    for (const sheet of [...document.styleSheets]) {
      let rules: CSSRuleList;
      try {
        rules = sheet.cssRules;
      } catch {
        continue; // another site's stylesheet: not readable, and not where the fonts are
      }
      for (const rule of [...rules]) if (rule instanceof CSSFontFaceRule) {
        css.push(rule.cssText);
        base = sheet.href ?? base;
      }
    }
    if (!css.length) return '';
    const text = css.join('\n');
    const urls = fontUrls(text, base);
    const data = await Promise.all(
      urls.map(async ([u, href]) => {
        const blob = await (await fetch(href)).blob();
        return new Promise<[string, string]>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve([u, String(r.result)]);
          r.onerror = () => reject(r.error);
          r.readAsDataURL(blob);
        });
      }),
    );
    return data.reduce((out, [u, d]) => out.split(u).join(d), text);
  })().catch(() => '');
  return fontCss;
}

const WIDTH = 360;

/** Draws the front of the card inside `flip` (a .dc-flip element) as a PNG, with the Pit Wall strip. */
export async function cardImage(flip: HTMLElement): Promise<Blob> {
  const { toBlob } = await import('html-to-image');
  const host = document.createElement('div');
  host.className = 'dc-share-host';
  const card = document.createElement('div');
  card.className = 'dc dc-share';
  card.style.width = `${WIDTH}px`;
  card.style.maxWidth = 'none';
  const clone = flip.cloneNode(true) as HTMLElement;
  clone.classList.remove('dc-is-flipped');
  clone.removeAttribute('style');
  clone.querySelector('.dc-back')?.remove();
  clone.querySelectorAll('.dc-sweep, .dc-glare, .dc-turn').forEach((e) => e.remove());
  const strip = document.createElement('div');
  strip.className = 'dc-share-strip';
  strip.innerHTML = '<b>PIT WALL</b><span>Pit Wall rating from race results. Unofficial, not a Formula 1 or FIA rating.</span><span>sarthak125.github.io/Pit-wall</span>';
  card.append(clone, strip);
  host.append(card);
  document.body.append(host);
  try {
    // Photos are on Pit Wall's own site; wait for them so the image is complete.
    await Promise.all([...card.querySelectorAll('img')].map((img) => (img.complete ? Promise.resolve() : new Promise((r) => { img.onload = img.onerror = () => r(null); }))));
    const blob = await toBlob(card, { pixelRatio: 2, fontEmbedCSS: await embeddedFonts(), backgroundColor: '#0B0D10', cacheBust: false });
    if (!blob) throw new Error('the image could not be made');
    return blob;
  } finally {
    host.remove();
  }
}

/** Shares the image with the phone's share menu, or saves it. Resolves to what happened. */
export async function shareCard(flip: HTMLElement, name: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const blob = await cardImage(flip);
  const file = new File([blob], `pit-wall-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] }) && navigator.share) {
    try {
      await navigator.share({ files: [file], title: `${name} · Pit Wall card` });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
      // Some browsers refuse files after all: fall back to saving.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}
