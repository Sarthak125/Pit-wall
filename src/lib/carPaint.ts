/**
 * Paint for the 3D car, by season and Jolpica constructorId. The 2026 shades are picked by eye from photos of the cars
 * (checked 22 December 2026), because teams publish no colour codes. Only the colours follow the team: where they go is
 * the same on every car, so no team's livery is copied. A season not listed gets the team's usual colour on black.
 */
export interface CarPaint {
  /** Top of the car. */
  main: string;
  /** Lower half. */
  body: string;
  stripe: string;
  /** Wings, floor edges and wheel rims. */
  accent: string;
}

const PAINT: Record<string, Record<string, CarPaint>> = {
  '2026': {
    mclaren: { main: '#FF7300', body: '#17191D', stripe: '#17191D', accent: '#FF7300' },
    ferrari: { main: '#D90A17', body: '#C00814', stripe: '#FFFFFF', accent: '#D90A17' },
    red_bull: { main: '#14286E', body: '#0C1640', stripe: '#FFC20E', accent: '#D8102F' },
    mercedes: { main: '#A7AEB3', body: '#101215', stripe: '#00D7B6', accent: '#00D7B6' },
    aston_martin: { main: '#00715F', body: '#04352F', stripe: '#CEDC00', accent: '#00715F' },
    williams: { main: '#1470E0', body: '#0B2A78', stripe: '#FFFFFF', accent: '#1470E0' },
    alpine: { main: '#0A62C4', body: '#0A2560', stripe: '#FF87BC', accent: '#FF87BC' },
    haas: { main: '#F1F2F3', body: '#17191D', stripe: '#DA1A24', accent: '#DA1A24' },
    rb: { main: '#F3F5F9', body: '#1D3FA6', stripe: '#E0122E', accent: '#1D3FA6' },
    audi: { main: '#9B958D', body: '#131417', stripe: '#F50537', accent: '#F50537' },
    cadillac: { main: '#ECEDEF', body: '#101114', stripe: '#8F9296', accent: '#ECEDEF' },
  },
};

export function carPaint(season: string | undefined, teamId: string | undefined, teamColour: string): CarPaint {
  return (season && teamId && PAINT[season]?.[teamId]) || { main: teamColour, body: '#1B1F26', stripe: '#E8EBEF', accent: teamColour };
}
