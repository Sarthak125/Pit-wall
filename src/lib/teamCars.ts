/**
 * Each team's car (chassis) name and power unit maker, by season and Jolpica constructorId. No data source Pit Wall
 * uses has these, so they are typed in from formula1.com's team pages (2026: checked 6 December 2026, matching the
 * FIA entry list). A season that is not listed shows nothing rather than a guess.
 */
export interface TeamCar {
  car: string;
  engine: string;
}

export const TEAM_CAR_SOURCE = 'https://www.formula1.com/en/teams';

const CARS: Record<string, Record<string, TeamCar>> = {
  '2026': {
    mclaren: { car: 'MCL40', engine: 'Mercedes' },
    mercedes: { car: 'W17', engine: 'Mercedes' },
    red_bull: { car: 'RB22', engine: 'Red Bull Ford' },
    ferrari: { car: 'SF-26', engine: 'Ferrari' },
    williams: { car: 'FW48', engine: 'Mercedes' },
    rb: { car: 'VCARB 03', engine: 'Red Bull Ford' },
    aston_martin: { car: 'AMR26', engine: 'Honda' },
    haas: { car: 'VF-26', engine: 'Ferrari' },
    audi: { car: 'R26', engine: 'Audi' },
    alpine: { car: 'A526', engine: 'Mercedes' },
    cadillac: { car: 'MAC-26', engine: 'Ferrari' },
  },
};

/** The team's car and engine for a season (a year such as "2026"), or null when Pit Wall has none for it. */
export function teamCar(season: string | undefined, teamId: string): TeamCar | null {
  return (season && CARS[season]?.[teamId]) || null;
}
