import type { Pattern } from './carPatterns';

/**
 * Paint for the 3D car, by season and Jolpica constructorId. The 2026 shades and layouts are picked by eye from photos of
 * the cars (checked 23 December 2026), because teams publish no colour codes. A season not listed gets the team's usual
 * colour on black.
 */
export interface CarPaint {
  /** Top of the car. */
  main: string;
  /** Lower half. */
  body: string;
  stripe: string;
  accent: string;
  /** One more colour for the patterns that need it. */
  extra: string;
  wing: string;
  /** Rear wing. */
  tail: string;
  halo: string;
  /** Wheel rims and floor edges. */
  trim: string;
  /** The driver's number. Without it, black or white, whichever is easier to read on `main`. */
  number?: string;
  /** The number on the engine cover, where the paint there needs another colour than the nose. */
  coverNumber?: string;
  pattern: Pattern;
}

const BLACK = '#101215';
const base = { extra: '#FFFFFF', wing: BLACK, tail: BLACK, halo: BLACK, trim: '#1A1D21' };

const PAINT: Record<string, Record<string, CarPaint>> = {
  '2026': {
    mclaren: { ...base, main: '#FF6A00', body: BLACK, stripe: '#FF6A00', accent: '#FF6A00', tail: '#FF6A00', coverNumber: '#FFFFFF', pattern: 'segments' },
    ferrari: { ...base, main: '#D90A17', body: '#C00814', stripe: '#F4F5F6', accent: '#D90A17', coverNumber: '#D90A17', pattern: 'cap' },
    red_bull: { ...base, main: '#101F5C', body: '#0A1338', stripe: '#1B3BB8', accent: '#E3202E', extra: '#FFB612', wing: '#0B1230', tail: '#0B1230', pattern: 'blaze' },
    mercedes: { ...base, main: '#9FA6AC', body: BLACK, stripe: '#00D7B6', accent: '#00D7B6', coverNumber: '#FFFFFF', pattern: 'slats' },
    aston_martin: { ...base, main: '#007A66', body: BLACK, stripe: '#CEDC00', accent: '#CEDC00', extra: '#03342E', tail: '#04453C', halo: '#007A66', number: '#DDEB1E', pattern: 'dots' },
    williams: { ...base, main: '#1470E0', body: BLACK, stripe: '#F4F6F9', accent: '#1470E0', extra: '#55B4EE', wing: '#F4F6F9', tail: '#0B1A44', pattern: 'waterline' },
    alpine: { ...base, main: '#0A5BC8', body: '#0A1330', stripe: '#FF87BC', accent: '#FF6FB0', extra: '#0A2F86', wing: '#FF6FB0', tail: '#FF6FB0', halo: '#FF6FB0', pattern: 'flash' },
    haas: { ...base, main: '#F1F2F3', body: BLACK, stripe: '#DA1A24', accent: '#DA1A24', wing: '#F1F2F3', tail: '#F1F2F3', halo: '#F1F2F3', pattern: 'swoops' },
    rb: { ...base, main: '#F3F5F9', body: '#17338F', stripe: '#17338F', accent: '#E8301F', extra: '#FFB81C', wing: '#F3F5F9', tail: '#0E1B4D', number: '#D8182B', coverNumber: '#FFFFFF', pattern: 'cross' },
    audi: { ...base, main: '#A39D95', body: BLACK, stripe: '#A39D95', accent: '#F0102E', halo: '#A39D95', coverNumber: '#FFFFFF', pattern: 'blocks' },
    cadillac: { ...base, main: '#ECEDEF', body: BLACK, stripe: '#8F9296', accent: '#ECEDEF', wing: '#ECEDEF', tail: '#ECEDEF', halo: '#ECEDEF', pattern: 'split' },
  },
};

export function carPaint(season: string | undefined, teamId: string | undefined, teamColour: string): CarPaint {
  return (
    (season && teamId && PAINT[season]?.[teamId]) ||
    { ...base, main: teamColour, body: '#1B1F26', stripe: '#E8EBEF', accent: teamColour, wing: teamColour, tail: teamColour, trim: teamColour, pattern: 'plain' }
  );
}
