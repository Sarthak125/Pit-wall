import { isLight } from './theme';
/**
 * Team colours. OpenF1 supplies team_colour for live sessions; these are
 * fallbacks for Jolpica data, keyed by constructorId or a name fragment. The 2026 teams' are the ones OpenF1 gives for
 * the 2026 season (checked 22 December 2026), so a team looks the same on every page.
 */
const BY_ID: Record<string, string> = {
  mclaren: '#F47600',
  ferrari: '#ED1131',
  red_bull: '#4781D7',
  mercedes: '#00D7B6',
  aston_martin: '#229971',
  williams: '#1868DB',
  alpine: '#00A1E8',
  haas: '#9C9FA2',
  rb: '#6C98FF',
  racing_bulls: '#6C98FF',
  alphatauri: '#5E8FAA',
  sauber: '#52E252',
  kick_sauber: '#52E252',
  audi: '#F50537',
  cadillac: '#909090',
};

const NAME_HINTS: [RegExp, string][] = [
  [/mclaren/i, BY_ID.mclaren],
  [/ferrari/i, BY_ID.ferrari],
  [/racing bulls|\brb\b|visa/i, BY_ID.rb],
  [/red bull/i, BY_ID.red_bull],
  [/mercedes/i, BY_ID.mercedes],
  [/aston/i, BY_ID.aston_martin],
  [/williams/i, BY_ID.williams],
  [/alpine/i, BY_ID.alpine],
  [/haas/i, BY_ID.haas],
  [/audi/i, BY_ID.audi],
  [/sauber/i, BY_ID.sauber],
  [/cadillac/i, BY_ID.cadillac],
];

export const FALLBACK_COLOUR = '#8B93A1';

export function teamColour(idOrName: string | null | undefined, openf1Hex?: string | null): string {
  if (openf1Hex && /^[0-9a-f]{6}$/i.test(openf1Hex)) return `#${openf1Hex}`;
  if (!idOrName) return FALLBACK_COLOUR;
  if (BY_ID[idOrName]) return BY_ID[idOrName];
  return NAME_HINTS.find(([re]) => re.test(idOrName))?.[1] ?? FALLBACK_COLOUR;
}

export const TYRE: Record<string, { colour: string; letter: string; name: string }> = {
  SOFT: { colour: '#EF4444', letter: 'S', name: 'Soft' },
  MEDIUM: { colour: '#FACC15', letter: 'M', name: 'Medium' },
  // White, except on the light theme, where a silver grey still stands out from the page.
  HARD: { get colour() { return isLight() ? '#B9BEC6' : '#F2F2F2'; }, letter: 'H', name: 'Hard' },
  INTERMEDIATE: { colour: '#22C55E', letter: 'I', name: 'Intermediate' },
  WET: { colour: '#3B82F6', letter: 'W', name: 'Wet' },
};

export function tyre(compound: string | null | undefined) {
  return TYRE[(compound ?? '').toUpperCase()] ?? { colour: '#8B93A1', letter: '?', name: 'Unknown' };
}

/**
 * Shorter team names for Jolpica's long ones ("RB F1 Team", "Alpine F1 Team", "Haas F1 Team", "Cadillac F1 Team"),
 * matching how Formula 1's own timing names most of them. "rb" is only renamed from 2025, when the team became
 * Racing Bulls (in 2024 it was RB).
 */
const SHORT_NAMES: Record<string, { name: string; from?: number }> = {
  rb: { name: 'Racing Bulls', from: 2025 },
  alpine: { name: 'Alpine' },
  haas: { name: 'Haas' },
  cadillac: { name: 'Cadillac' },
};

/** Renames teams in a Jolpica answer, in place. Seasons are read from the nearest `season` field above each team. */
export function tidyTeamNames<T>(data: T): T {
  const walk = (v: unknown, season: number | null) => {
    if (!v || typeof v !== 'object') return;
    if (Array.isArray(v)) {
      for (const x of v) walk(x, season);
      return;
    }
    const o = v as Record<string, unknown>;
    const s = typeof o.season === 'string' && /^\d{4}$/.test(o.season) ? Number(o.season) : season;
    const id = typeof o.constructorId === 'string' ? o.constructorId : null;
    const short = id ? SHORT_NAMES[id] : undefined;
    if (short && typeof o.name === 'string' && (!short.from || s == null || s >= short.from)) o.name = short.name;
    for (const k of Object.keys(o)) if (o[k] && typeof o[k] === 'object') walk(o[k], s);
  };
  walk(data, null);
  return data;
}
