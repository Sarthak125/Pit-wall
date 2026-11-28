import { describe, expect, it } from 'vitest';
import { tidyTeamNames } from '../../src/lib/teams';

describe('team names', () => {
  it("shortens Jolpica's long names wherever a team appears", () => {
    const data = { MRData: { StandingsTable: { season: '2026', StandingsLists: [{ season: '2026', ConstructorStandings: [
      { Constructor: { constructorId: 'rb', name: 'RB F1 Team' } },
      { Constructor: { constructorId: 'haas', name: 'Haas F1 Team' } },
      { Constructor: { constructorId: 'alpine', name: 'Alpine F1 Team' } },
      { Constructor: { constructorId: 'cadillac', name: 'Cadillac F1 Team' } },
      { Constructor: { constructorId: 'red_bull', name: 'Red Bull' } },
    ] }] } } };
    const names = tidyTeamNames(data).MRData.StandingsTable.StandingsLists[0].ConstructorStandings.map((c) => c.Constructor.name);
    expect(names).toEqual(['Racing Bulls', 'Haas', 'Alpine', 'Cadillac', 'Red Bull']);
  });
  it('keeps RB as it was named before 2025', () => {
    const race = { season: '2024', Results: [{ Constructor: { constructorId: 'rb', name: 'RB F1 Team' } }, { Constructor: { constructorId: 'haas', name: 'Haas F1 Team' } }] };
    tidyTeamNames(race);
    expect(race.Results.map((r) => r.Constructor.name)).toEqual(['RB F1 Team', 'Haas']);
  });
});
