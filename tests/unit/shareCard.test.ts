import { describe, expect, it } from 'vitest';
import { fontUrls } from '../../src/lib/shareCard';

describe('share card fonts', () => {
  it('finds each font file once and resolves it against the stylesheet', () => {
    const css = `@font-face { font-family: "Inter"; src: url("/Pit-wall/fonts/inter-latin.woff2") format("woff2"); }
@font-face { font-family: "Inter"; font-weight: 600; src: url("/Pit-wall/fonts/inter-latin.woff2") format("woff2"); }
@font-face { font-family: 'JetBrains Mono'; src: url(fonts/jetbrains-mono-latin.woff2) format('woff2'); }`;
    expect(fontUrls(css, 'https://sarthak125.github.io/Pit-wall/assets/index.css')).toEqual([
      ['/Pit-wall/fonts/inter-latin.woff2', 'https://sarthak125.github.io/Pit-wall/fonts/inter-latin.woff2'],
      ['fonts/jetbrains-mono-latin.woff2', 'https://sarthak125.github.io/Pit-wall/assets/fonts/jetbrains-mono-latin.woff2'],
    ]);
  });

  it('finds nothing when there are no font files', () => {
    expect(fontUrls('.a { color: red; }', 'https://example.test/')).toEqual([]);
  });
});
